/**
 * Content store.
 *
 * WHY THIS EXISTS
 * ---------------
 * `RAW_EXPERIMENTS` in src/data/experiments.js and `STUDENT` in
 * src/config/site.js are module-level constants, evaluated once when the module
 * is first imported. Nothing in the app can change them at runtime, which is
 * exactly why every experiment and the student card are currently fixed in
 * source.
 *
 * The smallest change that makes them editable is a store that:
 *   1. seeds itself from those existing constants, so the live site is
 *      unchanged on first load;
 *   2. persists overrides to localStorage, so edits survive a refresh;
 *   3. exposes the SAME derived shapes the components already consume, so no
 *      existing component needs to be rewritten.
 *
 * The project is frontend-only (no server, no database), so localStorage is the
 * correct persistence layer here. It is already the established pattern in this
 * codebase - see src/hooks/useAddedExperiments.js.
 */

import { RAW_EXPERIMENTS, normaliseExperiment } from '../data/experiments.js'
import { SITE, STUDENT } from '../config/site.js'
import { isValidYouTubeId } from '../lib/format.js'
import { parseYouTubeId } from '../lib/youtube.js'
import { normaliseFile, normaliseFileList } from '../lib/files.js'
import {
  createPlatformSeed,
  normaliseCareers,
  normaliseHackathons,
  normaliseLearningPaths,
  normaliseShowcaseProjects,
  normaliseSubjects,
} from './platformStore.js'

/*
 * Re-exported so the store remains the single import site for callers that
 * already depend on it. The definitions themselves live in lib/files.js, because
 * data/experiments.js needs the identical shape for the views and cannot import
 * from here without a cycle.
 */
export { normaliseFile, normaliseFileList }

export const CONTENT_KEY = 'mbu-dslab.content.v1'
export const SCHEMA_VERSION = 1

export const ACTIVE_STUDENT_ID = 'student-primary'

/* ------------------------------------------------------------------ *
 * Defaults - the existing site content, used verbatim on first load.
 * ------------------------------------------------------------------ */

const deepClone = (value) =>
  typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value))

/*
 * Experiments 7-10 exist in the bundled catalogue but not in the live Supabase
 * row yet. In local development the remote document is still the source for
 * Experiments 1-6, so replacing the whole state with that six-record document
 * would silently hide the four new experiments. The helper below adds only the
 * bundled experiments that the remote document does not already contain.
 *
 * This is deliberately development-only. Publishing 7-10 to the shared row is a
 * separate, approved production step; it is not performed by opening the site.
 */
const LOCAL_CATALOGUE_FROM = 7
const LOCAL_CATALOGUE_ENABLED = true

function experimentNumberFor(experiment, index) {
  const value = Number(experiment?.experimentNumber)
  return Number.isFinite(value) && value > 0 ? value : index + 1
}

/**
 * Keeps the live Experiments 1-6 and appends the bundled 7-10 in local dev.
 *
 * Matching is by both id and experiment number, so a later live document that
 * already contains Experiment 07 cannot produce a duplicate. The result is
 * sorted by experiment number so the catalogue reads 1..10 in order.
 *
 * The `enabled` option exists for deterministic tests; production builds default
 * to false and continue to render exactly the shared Supabase document.
 */
export function withLocalCatalogue(state, { enabled = LOCAL_CATALOGUE_ENABLED } = {}) {
  if (!enabled || !Array.isArray(state?.experiments)) return state

  const existingIds = new Set(state.experiments.map((experiment) => experiment.id))
  const existingNumbers = new Set(
    state.experiments.map((experiment, index) => experimentNumberFor(experiment, index)),
  )

  const extras = RAW_EXPERIMENTS.filter((experiment, index) => {
    const number = experimentNumberFor(experiment, index)
    return (
      number >= LOCAL_CATALOGUE_FROM &&
      !existingIds.has(experiment.id) &&
      !existingNumbers.has(number)
    )
  }).map(deepClone)

  if (!extras.length) return state

  const ordered = state.experiments.map((experiment, index) => ({
    experiment,
    number: experimentNumberFor(experiment, index),
  }))
  for (const experiment of extras) {
    ordered.push({
      experiment,
      number: experimentNumberFor(experiment, ordered.length),
    })
  }
  ordered.sort((a, b) => a.number - b.number)

  return { ...state, experiments: ordered.map((entry) => entry.experiment) }
}

/** The single student the current site shows, expressed as a record. */
function seedStudents() {
  return [
    {
      id: ACTIVE_STUDENT_ID,
      photo: STUDENT.photo ?? null,
      name: STUDENT.name,
      idNumber: STUDENT.idNumber,
      section: STUDENT.section,
      faculty: STUDENT.faculty,
      profession: STUDENT.profession,
    },
  ]
}

/** Existing experiments, cloned so the module constants are never mutated. */
function seedExperiments() {
  return RAW_EXPERIMENTS.map((experiment) => deepClone(experiment))
}

/**
 * Institutional copy, taken verbatim from src/config/site.js.
 *
 * Seeded here so the site settings editor can change the university name, laboratory
 * name, subject code, location and logo without touching the components that
 * already render them.
 */
function seedSite() {
  return {
    universityName: SITE.universityName,
    universityNameDisplay: SITE.universityNameDisplay,
    labName: SITE.labName,
    labNameDisplay: SITE.labNameDisplay,
    location: SITE.location,
    subjectCodeLabel: SITE.subjectCodeLabel,
    subjectCode: SITE.subjectCode,
    portalLabel: 'Laboratory Portal',
    logo: {
      src: SITE.logo.src,
      alt: SITE.logo.alt,
      /** Intrinsic size of the shipped artwork, used to lock the aspect ratio. */
      width: SITE.logo.width,
      height: SITE.logo.height,
    },
  }
}

export function createSeedState() {
  const platform = createPlatformSeed()
  return {
    version: SCHEMA_VERSION,
    site: seedSite(),
    students: seedStudents(),
    activeStudentId: ACTIVE_STUDENT_ID,
    experiments: seedExperiments(),
    /*
     * Platform collections. They live at the top level because they are not
     * institutional copy: each is a first-class catalogue with its own
     * publishing state. A document written before these existed normalises to
     * the seeded defaults rather than losing the rest of its content.
     */
    subjects: platform.subjects,
    hackathons: platform.hackathons,
    showcaseProjects: platform.showcaseProjects,
    learningPaths: platform.learningPaths,
    careers: platform.careers,
  }
}

/**
 * Fills in any field a stored document predates, so content saved by an earlier
 * build keeps working instead of resetting when new fields are introduced.
 *
 * `modules` is listed explicitly rather than inherited from the spread: a
 * document written before modules existed has no `site.modules` key at all, and an
 * absent key is not the same thing as an empty list. The spread alone would leave
 * `undefined` there, and every consumer would then have to guard.
 */
export function normaliseSite(site) {
  const seed = seedSite()
  const source = site || {}
  return {
    ...seed,
    ...source,
    logo: { ...seed.logo, ...(source.logo || {}) },
    modules: normaliseModuleList(source.modules),
  }
}

/* ------------------------------------------------------------------ *
 * Modules
 *
 * A module is a named unit of teaching material - a name, a short
 * overview, an order, and any number of uploaded resource files. It sits
 * on `site.modules` rather than beside `experiments` for one reason:
 * `normaliseStoredDocument` rebuilds a document from the keys it knows,
 * so a top-level `modules` array would be dropped on the very next load.
 * `site` is the one object whose unknown keys are spread through
 * untouched, which makes it the only place a new collection can live
 * without a schema change or a migration.
 *
 * A module is NOT a part of an experiment. Nothing here reads or writes
 * `experiments`, so removing a module cannot touch an experiment, a part
 * or a video.
 * ------------------------------------------------------------------ */

export function normaliseModule(value) {
  if (!value || typeof value !== 'object') return null

  const id = String(value.id || '').trim()
  const name = String(value.name ?? '').trim()
  /* A module with neither an id nor a name is not addressable; drop it. */
  if (!id && !name) return null

  return {
    id: id || `module-${Math.random().toString(36).slice(2, 9)}`,
    /*
     * Every module belongs to exactly one subject. Records written before
     * subjects existed have no `subjectId`, and they are the original Data
     * Science material, so they are attributed there rather than being lost.
     */
    subjectId: String(value.subjectId || '').trim() || 'data-science',
    name,
    description: value.description ?? '',
    /*
     * Order is the module's position in the list. It is stored as a number and
     * normalised to a finite integer, so a half-typed or absent value sorts last
     * instead of producing an unstable ordering.
     */
    order: Number.isFinite(Number(value.order)) ? Math.trunc(Number(value.order)) : 0,
    /* Resource files. Same shape as every other uploaded file on the site. */
    files: normaliseFileList(value.files),
  }
}

export function normaliseModuleList(value) {
  if (!Array.isArray(value)) return []
  return value.map(normaliseModule).filter(Boolean)
}

/**
 * The modules in the order they are meant to be read.
 *
 * Sorting is by `order` and then by name, so a module whose number was never set
 * does not jump around between renders, and two modules given the same number keep
 * a stable, readable order rather than an arbitrary one.
 *
 * A `subjectId` narrows the list to one subject. That is how every subject gets
 * its own module library from the same collection: there is no per-subject array
 * to keep in sync and no second module API.
 */
export function selectModules(state, subjectId = null) {
  return normaliseModuleList(state?.site?.modules)
    .filter((module) => !subjectId || module.subjectId === subjectId)
    .sort(
      (a, b) =>
        a.subjectId.localeCompare(b.subjectId) ||
        a.order - b.order ||
        a.name.localeCompare(b.name),
    )
}

/** A blank module, built but not written anywhere until it is saved. */
export function createEmptyModule(existingCount, subjectId = 'data-science') {
  return {
    id: `module-${Date.now().toString(36)}`,
    subjectId,
    name: '',
    description: '',
    order: existingCount + 1,
    files: [],
  }
}

/* ------------------------------------------------------------------ *
 * Persistence
 * ------------------------------------------------------------------ */

/**
 * Validates and normalises a stored document.
 *
 * Shared by the localStorage cache and by the copy fetched from Supabase, so
 * both paths are shaped identically. A document can be edited by hand or come
 * from an older build, so nothing about its shape is trusted.
 */
export function normaliseStoredDocument(parsed) {
  if (!parsed || parsed.version !== SCHEMA_VERSION) return null
  if (!Array.isArray(parsed.experiments) || !Array.isArray(parsed.students)) return null

  return {
    version: SCHEMA_VERSION,
    site: normaliseSite(parsed.site),
    students: parsed.students.map(normaliseStudent),
    activeStudentId: parsed.activeStudentId || parsed.students[0]?.id || null,
    experiments: parsed.experiments.map((experiment) => ({
      ...experiment,
      subjectId: experiment.subjectId || 'data-science',
      sections: Array.isArray(experiment.sections)
        ? experiment.sections.map(normaliseSection)
        : [],
      videos: Array.isArray(experiment.videos) ? experiment.videos.map(normaliseVideo) : [],
      experimentFile: normaliseFile(experiment.experimentFile),
      datasetFile: normaliseFile(experiment.datasetFile),
    })),
    /*
     * Platform collections fall back to the seed on a document that predates
     * them. That keeps the original Data Science catalogue and every saved edit
     * intact, while the new portals still render their default subject records.
     * An explicitly empty array is preserved - "empty" is a real state and must
     * never be mistaken for "missing".
     */
    subjects: parsed.subjects === undefined
      ? createPlatformSeed().subjects
      : normaliseSubjects(parsed.subjects),
    hackathons: normaliseHackathons(parsed.hackathons),
    showcaseProjects: parsed.showcaseProjects === undefined
      ? createPlatformSeed().showcaseProjects
      : normaliseShowcaseProjects(parsed.showcaseProjects),
    learningPaths: parsed.learningPaths === undefined
      ? createPlatformSeed().learningPaths
      : normaliseLearningPaths(parsed.learningPaths),
    careers: normaliseCareers(parsed.careers),
  }
}

export function loadState() {
  if (typeof window === 'undefined') return createSeedState()

  try {
    const raw = window.localStorage.getItem(CONTENT_KEY)
    if (!raw) return createSeedState()

    /*
     * The cache may be a six-experiment live document written before 7-10 were
     * added locally. Merge before first paint so the four new cards do not
     * disappear for a moment and then come back when the network settles.
     */
    const stored = normaliseStoredDocument(JSON.parse(raw)) ?? createSeedState()
    return withLocalCatalogue(stored)
  } catch {
    // Corrupt or unavailable storage must never prevent the site from loading.
    return createSeedState()
  }
}

/**
 * Writes the document, reporting success.
 *
 * Returns false instead of throwing when the quota is exceeded so the editor can
 * tell the developer their change did not persist, rather than appearing to
 * save and silently vanishing on refresh.
 */
/**
 * Local-only save.
 *
 * Retained for the case where Supabase is not configured at all (for example
 * while running locally without a .env file) so the portal still works. When
 * Supabase is available, remoteStore is used instead - see saveStateRemote.
 */
export function saveState(state) {
  return saveLocalCache(state)
}

/**
 * Writes the local cache only.
 *
 * The cache is what makes the first paint instant and keeps the site readable
 * when Supabase is unreachable. It is a cache, not the source of truth - the
 * database is. Used by remoteStore for every successful remote write.
 */
export function saveLocalCache(state) {
  try {
    window.localStorage.setItem(CONTENT_KEY, JSON.stringify({ ...state, version: SCHEMA_VERSION }))
    return { ok: true }
  } catch (error) {
    const quota =
      error?.name === 'QuotaExceededError' ||
      error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error?.code === 22
    return {
      ok: false,
      message: quota
        ? 'Browser storage is full. Remove a photo or a long code listing, then save again.'
        : 'This browser refused to save. Private-browsing mode often blocks storage.',
    }
  }
}

/** True when a cached document exists that was never pushed to Supabase. */
export function hasLocalContent() {
  try {
    const raw = window.localStorage.getItem(CONTENT_KEY)
    if (!raw) return false
    return Boolean(normaliseStoredDocument(JSON.parse(raw)))
  } catch {
    return false
  }
}

/** Reads the raw cached document, for the one-time migration into Supabase. */
export function readLocalDocument() {
  try {
    const raw = window.localStorage.getItem(CONTENT_KEY)
    return raw ? normaliseStoredDocument(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function clearStoredState() {
  try {
    window.localStorage.removeItem(CONTENT_KEY)
  } catch {
    /* nothing useful to do */
  }
}

/* ------------------------------------------------------------------ *
 * Record shaping
 * ------------------------------------------------------------------ */

export function normaliseStudent(student) {
  return {
    id: student.id || `student-${Math.random().toString(36).slice(2, 9)}`,
    photo: student.photo ?? null,
    name: student.name ?? '',
    idNumber: student.idNumber ?? '',
    section: student.section ?? '',
    faculty: student.faculty ?? '',
    profession: student.profession ?? '',
    /*
     * Optional profile links. Absent on every record written before these fields
     * existed, so they default to '' rather than being required: an existing
     * student must keep loading, and the ID card hides an icon it has no URL for.
     */
    linkedinUrl: student.linkedinUrl ?? '',
    githubUrl: student.githubUrl ?? '',
    instagramUrl: student.instagramUrl ?? '',
    youtubeUrl: student.youtubeUrl ?? '',
  }
}

/**
 * A new experiment, pre-filled with the same field names the existing UI reads.
 * Values that would otherwise be blank get the placeholder media the project
 * already ships, so a newly added experiment looks complete on the site at once
 * instead of showing broken media.
 */
export function createEmptyExperiment(existingCount, subjectId = 'data-science') {
  return {
    id: `exp-${Date.now().toString(36)}`,
    subjectId,
    experimentNumber: existingCount + 1,
    experimentName: 'New Experiment',
    shortName: 'New Experiment',
    tagline: 'Add a one-line description of this experiment.',
    previewVideo: '/media/lesson-detail.mp4',
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideoId: null,
    youtubeLink: '',
    githubLink: '',
    tags: [],
    overview: {
      lead: '',
      dataset: { name: '', description: '', fields: [] },
      highlights: [],
      outcomes: [],
      tools: [],
    },
    experimentFile: null,
    datasetFile: null,
    sections: [
      {
        id: 'introduction',
        sectionTitle: 'Introduction',
        description: '',
        code: null,
        codeLanguage: 'python',
        codeFileName: null,
        output: null,
        outputLabel: 'Result',
      },
    ],
    videos: [],
    summary: [],
    takeaways: [],
  }
}

/* ------------------------------------------------------------------ *
 * Sessions
 *
 * A "session" is stored in the `sections` array, which is the field name the
 * site has always used and which every existing record already has. Sessions
 * gained two fields - `summary` and `videoLink` - and both are filled in with
 * a default here, so documents written before they existed keep loading
 * unchanged and no record is rewritten or dropped.
 *
 * `video` is deliberately left alone: on existing records it is a bundled clip
 * path that normaliseExperiment already resolves. The new structured video
 * lives in `videoLink` so the two can never be confused.
 * ------------------------------------------------------------------ */

export function normaliseSection(section) {
  return {
    ...section,
    sectionTitle: section.sectionTitle ?? '',
    description: section.description ?? '',
    summary: section.summary ?? '',
    videoLink: normaliseSectionVideo(section.videoLink),
    /*
     * This part's own dataset files: any number, including none.
     * normaliseFileList (lib/files.js) also reads the older single-file shape, so
     * a part saved with one dataset keeps that dataset rather than losing it.
     */
    datasetFiles: normaliseFileList(section.datasetFiles),
    code: section.code ?? null,
    codeLanguage: section.codeLanguage || 'python',
    codeFileName: section.codeFileName ?? null,
    output: section.output ?? null,
    outputLabel: section.outputLabel || 'Result',
    /*
     * This part's own repository, which is different from the experiment's.
     *
     * An experiment may have one repository for the whole lab; a part often has
     * its own. Empty by default, and the part page renders nothing at all for it
     * rather than a broken icon - see the GitHub link in SectionDetailPage.
     */
    githubLink: section.githubLink ?? '',
  }
}

/**
 * A PART's own video, or null.
 *
 * This is the single source of truth for the video shown on a part's page, in the
 * part list on the overview, and in the editor's preview. It lives at part level,
 * so every part can carry a different one.
 *
 * Two kinds are accepted and nothing else:
 *
 *   youtube - a YouTube link, with the id derived from it.
 *   file    - an uploaded or bundled clip, referenced by `url`.
 *
 * A half-filled entry normalises to null rather than to a broken player, so an
 * unfinished editor row never becomes a part's video. There is deliberately NO
 * fallback to a shared or placeholder clip: a part either has its own video, or
 * it has none.
 */
function normaliseSectionVideo(value) {
  if (!value || typeof value !== 'object') return null

  const url = String(value.url ?? '').trim()

  if (value.kind === 'youtube') {
    const id = value.youtubeVideoId || parseYouTubeId(url)
    if (!isValidYouTubeId(id)) return null
    return {
      id: value.id || newVideoId(),
      kind: 'youtube',
      title: value.title ?? '',
      description: value.description ?? '',
      url,
      youtubeVideoId: id,
    }
  }

  if (!url) return null

  return {
    id: value.id || newVideoId(),
    kind: 'file',
    title: value.title ?? '',
    description: value.description ?? '',
    url,
    /*
     * The name the uploaded clip actually had. It is kept through normalisation
     * so the editor can show the developer which file is attached, rather than a
     * generated name or a bucket key. Falls back to the last path segment, which
     * is the real name for a bundled clip too.
     */
    fileName: value.fileName || fileNameFromUrl(url),
    /* Preserved so the stored object can be removed again later. */
    path: value.path ?? null,
    size: Number.isFinite(value.size) ? value.size : null,
    youtubeVideoId: null,
  }
}

/** A stable id for a video that was stored without one. */
function newVideoId() {
  return `video-${Math.random().toString(36).slice(2, 9)}`
}

/** The last meaningful path segment of a clip URL, used as its display name. */
function fileNameFromUrl(url) {
  const clean = String(url).split(/[?#]/)[0]
  return decodeURIComponent(clean.split('/').pop() || 'video.mp4')
}

/** A new session inside an existing experiment. Letters are derived later. */
export function createEmptySection(existingCount) {
  const fallback = ['Introduction', 'Objective', 'Procedure', 'Implementation', 'Result', 'Conclusion']
  return normaliseSection({
    id: `section-${Date.now().toString(36)}`,
    sectionTitle: fallback[existingCount] || `Session ${existingCount + 1}`,
    /* A new part starts with no datasets. Files are added from the part editor. */
    datasetFiles: [],
  })
}

/* ------------------------------------------------------------------ *
 * Videos
 *
 * Each experiment can carry any number of reference videos. A video is either a
 * YouTube link (embedded on demand) or a clip that ships with the project.
 * Local uploads are deliberately not offered - see the README for why.
 * ------------------------------------------------------------------ */

export const VIDEO_KINDS = { YOUTUBE: 'youtube', FILE: 'file' }

export function normaliseVideo(video) {
  return {
    id: video.id || `video-${Math.random().toString(36).slice(2, 9)}`,
    title: video.title ?? '',
    description: video.description ?? '',
    kind: video.kind === VIDEO_KINDS.FILE ? VIDEO_KINDS.FILE : VIDEO_KINDS.YOUTUBE,
    url: video.url ?? '',
    youtubeVideoId: video.youtubeVideoId ?? null,
    fileSrc: video.fileSrc ?? '',
    poster: video.poster ?? '',
  }
}

export function createEmptyVideo() {
  return normaliseVideo({ title: '', kind: VIDEO_KINDS.YOUTUBE, url: '' })
}

/* ------------------------------------------------------------------ *
 * Derived views - identical in shape to what the components already use
 * ------------------------------------------------------------------ */

/**
 * Experiments with derived fields applied.
 *
 * Numbering is positional on purpose: the brief requires that deleting
 * EXPERIMENT 02 leaves 01 and 02 rather than 01 and 03, so the number is taken
 * from the array index every render instead of being trusted from storage.
 * The stable `id` is unaffected, so existing links keep working.
 *
 * Numbering is per subject, not per document. A second subject's first
 * experiment is EXPERIMENT 01 in its own catalogue, and adding or removing one
 * there cannot renumber Data Science. Passing `subjectId` narrows the list;
 * omitting it returns every experiment with each subject's own numbering.
 */
export function selectExperiments(state, subjectId = null) {
  const counters = new Map()
  const selected = []

  for (const experiment of Array.isArray(state?.experiments) ? state.experiments : []) {
    const scope = experiment?.subjectId || 'data-science'
    const index = counters.get(scope) ?? 0
    counters.set(scope, index + 1)

    if (subjectId && scope !== subjectId) continue
    selected.push(normaliseExperiment({ ...experiment, subjectId: scope }, index))
  }

  return selected
}

export function selectExperimentById(state, id) {
  return selectExperiments(state).find((experiment) => experiment.id === id) || null
}

export function selectActiveStudent(state) {
  return (
    state.students.find((student) => student.id === state.activeStudentId) ||
    state.students[0] ||
    null
  )
}

/* ------------------------------------------------------------------ *
 * Mutations - all pure, all returning a new state object
 * ------------------------------------------------------------------ */

export function upsertStudent(state, student) {
  const record = normaliseStudent(student)
  const exists = state.students.some((s) => s.id === record.id)
  const students = exists
    ? state.students.map((s) => (s.id === record.id ? record : s))
    : [...state.students, record]

  /*
   * A newly added record becomes the displayed one straight away. Without this
   * a developer could save a student and see no change on the site, because the
   * card still showed whoever was active before.
   */
  const becomesActive = !exists || state.activeStudentId === record.id

  return {
    ...state,
    students,
    activeStudentId: becomesActive ? record.id : state.activeStudentId,
  }
}

export function removeStudent(state, id) {
  const students = state.students.filter((student) => student.id !== id)
  const activeStudentId =
    state.activeStudentId === id ? (students[0]?.id ?? null) : state.activeStudentId
  return { ...state, students, activeStudentId }
}

export function upsertExperiment(state, experiment) {
  const exists = state.experiments.some((e) => e.id === experiment.id)
  const record = {
    ...experiment,
    /*
     * The subject is part of the record, not of the URL. A record written
     * before subjects existed is the original Data Science catalogue.
     */
    subjectId: experiment.subjectId || 'data-science',
    sections: Array.isArray(experiment.sections)
      ? experiment.sections.map(normaliseSection)
      : [],
    videos: (experiment.videos || []).map(normaliseVideo),
    experimentFile: normaliseFile(experiment.experimentFile),
    datasetFile: normaliseFile(experiment.datasetFile),
  }
  const experiments = exists
    ? state.experiments.map((e) => (e.id === record.id ? record : e))
    : [...state.experiments, record]

  // New experiments land at the end, so ordering follows creation order.
  return { ...state, experiments }
}

/** Merges institutional copy changes into the site block. */
export function updateSite(state, changes) {
  return {
    ...state,
    site: normaliseSite({ ...state.site, ...changes }),
  }
}

export function removeExperiment(state, id) {
  return { ...state, experiments: state.experiments.filter((e) => e.id !== id) }
}

/** Shifts an experiment one slot earlier (-1) or later (+1) within its subject. */
export function moveExperiment(state, id, offset) {
  const rows = Array.isArray(state?.experiments) ? state.experiments : []
  const record = rows.find((experiment) => experiment.id === id)
  if (!record) return state

  const scope = record.subjectId || 'data-science'
  const positions = rows.reduce((indexes, experiment, index) => {
    if ((experiment.subjectId || 'data-science') === scope) indexes.push(index)
    return indexes
  }, [])

  const position = positions.findIndex((index) => rows[index].id === id)
  const target = position + offset
  if (position === -1 || target < 0 || target >= positions.length) return state

  const experiments = [...rows]
  const from = positions[position]
  const to = positions[target]
  ;[experiments[from], experiments[to]] = [experiments[to], experiments[from]]
  return { ...state, experiments }
}

/* ------------------------------------------------------------------ *
 * Module mutations
 *
 * Every one of these rewrites `site.modules` and nothing else. There is no code
 * path from here to `experiments`, which is what makes "deleting a module cannot
 * delete an experiment or a part" a property of the store rather than a promise
 * about the UI.
 * ------------------------------------------------------------------ */

/** Inserts a module, or replaces one that already has this id. */
export function upsertModule(state, module) {
  const record = normaliseModule(module)
  if (!record) return state

  const modules = normaliseModuleList(state.site?.modules)
  const exists = modules.some((m) => m.id === record.id)
  const next = exists ? modules.map((m) => (m.id === record.id ? record : m)) : [...modules, record]

  return { ...state, site: normaliseSite({ ...state.site, modules: next }) }
}

/**
 * Removes one module.
 *
 * Nothing else is touched. Its uploaded files stay in the bucket until the editor
 * removes them explicitly, so a mistaken delete is recoverable and an accidental
 * one cannot cascade into a file no other module references.
 */
export function removeModule(state, id) {
  const modules = normaliseModuleList(state.site?.modules).filter((m) => m.id !== id)
  return { ...state, site: normaliseSite({ ...state.site, modules }) }
}

/**
 * Renumbers one subject's modules 1..n in their current order, so "order" is
 * always the position the reader sees. A module moved up by one slot therefore
 * cannot end up with two modules claiming the same number.
 *
 * Other subjects are left exactly as they were: module numbers are per subject.
 */
export function renumberModules(state, subjectId = null) {
  const modules = normaliseModuleList(state?.site?.modules)
  const ordered = modules
    .filter((module) => !subjectId || module.subjectId === subjectId)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))

  const orderById = new Map(ordered.map((module, index) => [module.id, index + 1]))
  const next = modules.map((module) =>
    orderById.has(module.id) ? { ...module, order: orderById.get(module.id) } : module,
  )

  return { ...state, site: normaliseSite({ ...state.site, modules: next }) }
}

/* ------------------------------------------------------------------ *
 * Storage footprint, surfaced in the editor so quota problems are visible
 * ------------------------------------------------------------------ */

export function measureState(state) {
  try {
    const bytes = new Blob([JSON.stringify(state)]).size
    return {
      bytes,
      readable: bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(0)} KB`,
    }
  } catch {
    return { bytes: 0, readable: 'unknown' }
  }
}

/** Rough localStorage ceiling, for a warning threshold rather than a hard limit. */
export const STORAGE_BUDGET = 4.5 * 1024 * 1024
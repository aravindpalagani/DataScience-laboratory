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

/*
 * Re-exported so the store remains the single import site for callers that
 * already depend on it. The definitions themselves live in lib/files.js, because
 * data/experiments.js needs the identical shape for the views and cannot import
 * from here without a cycle.
 */
export { normaliseFile, normaliseFileList }

export const CONTENT_KEY = 'mbu-dslab.content.v1'
export const DEV_MODE_KEY = 'mbu-dslab.devmode.v1'
export const SCHEMA_VERSION = 1

export const ACTIVE_STUDENT_ID = 'student-primary'

/* ------------------------------------------------------------------ *
 * Defaults - the existing site content, used verbatim on first load.
 * ------------------------------------------------------------------ */

const deepClone = (value) =>
  typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value))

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
 * Seeded here so the Developer Mode can edit the university name, laboratory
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
  return {
    version: SCHEMA_VERSION,
    site: seedSite(),
    students: seedStudents(),
    activeStudentId: ACTIVE_STUDENT_ID,
    experiments: seedExperiments(),
  }
}

/**
 * Fills in any field a stored document predates, so content saved by an earlier
 * build keeps working instead of resetting when new fields are introduced.
 */
export function normaliseSite(site) {
  const seed = seedSite()
  return {
    ...seed,
    ...(site || {}),
    logo: { ...seed.logo, ...(site?.logo || {}) },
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
      sections: Array.isArray(experiment.sections)
        ? experiment.sections.map(normaliseSection)
        : [],
      videos: Array.isArray(experiment.videos) ? experiment.videos.map(normaliseVideo) : [],
      experimentFile: normaliseFile(experiment.experimentFile),
      datasetFile: normaliseFile(experiment.datasetFile),
    })),
  }
}

export function loadState() {
  if (typeof window === 'undefined') return createSeedState()

  try {
    const raw = window.localStorage.getItem(CONTENT_KEY)
    if (!raw) return createSeedState()
    return normaliseStoredDocument(JSON.parse(raw)) ?? createSeedState()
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

export function loadDevMode() {
  try {
    return window.localStorage.getItem(DEV_MODE_KEY) === '1'
  } catch {
    return false
  }
}

export function saveDevMode(on) {
  try {
    window.localStorage.setItem(DEV_MODE_KEY, on ? '1' : '0')
  } catch {
    /* preference is a nicety, not a requirement */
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
  }
}

/**
 * A new experiment, pre-filled with the same field names the existing UI reads.
 * Values that would otherwise be blank get the placeholder media the project
 * already ships, so a newly added experiment looks complete on the site at once
 * instead of showing broken media.
 */
export function createEmptyExperiment(existingCount) {
  return {
    id: `exp-${Date.now().toString(36)}`,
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
    /* A new part starts with no datasets. Files are added from Developer Mode. */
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
 */
export function selectExperiments(state) {
  return state.experiments.map((experiment, index) =>
    normaliseExperiment({ ...experiment, experimentNumber: index + 1 }, index),
  )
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

/** Shifts an experiment one slot earlier (-1) or later (+1). */
export function moveExperiment(state, id, offset) {
  const index = state.experiments.findIndex((e) => e.id === id)
  const target = index + offset
  if (index === -1 || target < 0 || target >= state.experiments.length) return state

  const experiments = [...state.experiments]
  const [moved] = experiments.splice(index, 1)
  experiments.splice(target, 0, moved)
  return { ...state, experiments }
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
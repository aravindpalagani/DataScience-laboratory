import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import {
  clearStoredState,
  createEmptyExperiment,
  createEmptyModule,
  createEmptySection,
  createEmptyVideo,
  createSeedState,
  measureState,
  moveExperiment,
  normaliseModuleList,
  normaliseSite,
  removeExperiment,
  removeModule,
  removeStudent,
  renumberModules,
  selectActiveStudent,
  selectExperimentById,
  selectExperiments,
  selectModules,
  updateSite,
  upsertExperiment,
  upsertModule,
  upsertStudent,
} from './contentStore.js'

import {
  createEmptyCareer,
  createEmptyHackathon,
  createEmptyLearningPath,
  createEmptyShowcaseProject,
  createEmptySubjectEntry,
  removeCareer,
  removeHackathon,
  removeLearningPath,
  removeShowcaseProject,
  removeSubject,
  removeSubjectEntry,
  selectCareers,
  selectHackathons,
  selectLearningPaths,
  selectPublishedCareers,
  selectPublishedHackathons,
  selectPublishedLearningPaths,
  selectPublishedProjects,
  selectPublishedSubjects,
  selectShowcaseProjects,
  selectSubjects,
  upsertCareer,
  upsertHackathon,
  upsertLearningPath,
  upsertShowcaseProject,
  upsertSubject,
  upsertSubjectEntry,
} from './platformStore.js'

import {
  fetchRemoteState,
  loadCachedState,
  migrateLocalToRemote,
  needsMigration,
  saveRemoteState,
} from './remoteStore.js'

import { useToast } from './toast.jsx'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { searchExperiments } from '../data/experiments.js'

/**
 * Content provider.
 *
 * Supabase is the source of truth. localStorage is a cache: the first render
 * uses it so the page paints instantly with no spinner and no layout shift,
 * then the shared document replaces it as soon as it arrives.
 *
 * A normal visitor reads anonymously, never signs in, and never sees an
 * editing control.
 */
const ContentContext = createContext(null)

export function ContentProvider({ children }) {
  const toast = useToast()

  const [state, setState] = useState(loadCachedState)
  const [status, setStatus] = useState(null)

  /* remote + auth */
  const [sync, setSync] = useState({
    ready: !isSupabaseConfigured,
    error: null,
    updatedAt: null,
    retrying: false,
  })
  const [migrationPending, setMigrationPending] = useState(needsMigration)

  /*
   * A ref mirror of state. Saves are triggered from event handlers, and reading
   * state directly there would capture a stale value; the ref always holds the
   * latest committed document.
   */
  const stateRef = useRef(state)
  /* Serialises writes so two quick saves cannot race and lose one. */
  const saveChain = useRef(Promise.resolve())
  useEffect(() => {
    stateRef.current = state
  }, [state])

  /*
   * Applies a document that has just arrived from Supabase and keeps the ref in
   * step. Nothing is replaced when the fetch returns null or fails: the cached or
   * seeded copy stays on screen until a real document supersedes it.
   */
  const applyRemoteState = useCallback((remote) => {
    if (!remote) return
    stateRef.current = remote
    setState(remote)
    setMigrationPending(false)
  }, [])

  /* ---------------------------------------------- initial remote fetch */
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let cancelled = false

    ;(async () => {
      try {
        const remote = await fetchRemoteState()
        if (cancelled) return
        applyRemoteState(remote)
        setSync((current) => ({ ...current, ready: true, error: null }))
      } catch (error) {
        if (cancelled) return
        // The cached or seeded copy stays on screen. Only saving is affected,
        // and that is reported to the developer rather than hidden.
        setSync({ ready: true, error: error.message, updatedAt: null, retrying: false })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [applyRemoteState])

  /**
   * Re-attempts the initial read without discarding what is already on screen.
   *
   * The Modules page offers this when the read failed. A retry that succeeds
   * replaces the cached copy with the shared document; a retry that fails leaves
   * the cached copy untouched and keeps the connection error visible. The caller
   * gets the real outcome, so it can show progress and does not have to assume.
   */
  const retrySync = useCallback(async () => {
    if (!isSupabaseConfigured) {
      return { ok: false, message: 'Supabase is not configured, so there is nothing to retry.' }
    }

    setSync((current) => ({ ...current, retrying: true }))

    try {
      const remote = await fetchRemoteState()
      applyRemoteState(remote)
      setSync((current) => ({ ...current, ready: true, error: null, retrying: false }))
      return { ok: true, message: null }
    } catch (error) {
      setSync((current) => ({
        ...current,
        ready: true,
        error: error.message,
        retrying: false,
      }))
      return { ok: false, message: error.message }
    }
  }, [applyRemoteState])

  /* ---------------------------------------------- persistence */
  /**
   * Writes to the database, reporting success.
   *
   * Returns a promise resolving to { ok, message } so a caller that needs to
   * show progress - the editor's Done button - can await the real outcome
   * instead of assuming success. Writes are chained so two quick saves cannot
   * race and land out of order.
   */
  const persist = useCallback(
    (nextState, successMessage) => {
      saveChain.current = saveChain.current.then(async () => {
        const result = await saveRemoteState(nextState)

        setStatus(result.ok ? null : { type: 'error', message: result.message })

        if (!result.ok) {
          /*
           * Every failure is reported and none is retried.
           *
           * The write now goes to a server-side endpoint, so there is no state the
           * browser can be in that would make the same call succeed later for a
           * reason worth waiting for. Retrying would either fail identically or, on
           * a payload the server rejected, overwrite whatever happened in between.
           * So the outcome is stated and the local state is left as it is.
           */
          toast.error(`Failed to save: ${result.message}`)
          return { ok: false, message: result.message, reason: result.reason ?? null }
        }

        if (successMessage) toast.success(successMessage)
        setSync((current) => ({ ...current, updatedAt: new Date().toISOString() }))
        return { ok: true, message: successMessage || null }
      })

      return saveChain.current
    },
    [toast],
  )

  /**
   * Applies a mutation, then persists it.
   *
   * The interface updates immediately so the existing experience is unchanged,
   * and the outcome of the remote write is always reported. A change that did
   * not reach the database is never presented as saved.
   */
  const commit = useCallback(
    (updater, { successMessage } = {}) => {
      const previous = stateRef.current
      const next = typeof updater === 'function' ? updater(previous) : updater

      if (next === previous) {
        if (successMessage) toast.success(successMessage)
        return Promise.resolve({ ok: true, message: successMessage || null })
      }

      stateRef.current = next
      setState(next)
      return persist(next, successMessage)
    },
    [persist, toast],
  )

  /* ======================================================================
   * Editing requests - ONE shared entry point for every editor
   * ====================================================================== */
  /*
   * Editing is reached by asking for one specific thing, never by switching on
   * a global mode. `requestEdit` records what the visitor asked to edit and
   * opens the surface.
   *
   * Developer Mode has no PIN, password or token gate. The server still owns the
   * service-role key, validates the document and applies the origin/rate checks;
   * opening an editor grants no credential. Every entry point - "+ ADD", Student,
   * Site, Developer Mode - calls this, so there is one place that knows what the
   * visitor wants to edit and one surface that opens.
   */

  /*
   * A card's three-dot menu and the "+ ADD" button both end up here.
   *
   * One of:
   *   { kind: 'experiments' }   the management list: edit, delete, add new
   *   { kind: 'new-experiment' } a blank editor that creates nothing until saved
   *   { kind: 'experiment',    experimentId }
   *   { kind: 'student' }
   *   { kind: 'site' }
   *
   * `seq` makes two identical clicks two distinct requests, so a second click is
   * not swallowed as a repeat.
   */
  const [editRequest, setEditRequest] = useState(null)

  /* Two identical clicks are two requests, never one repeated click. */
  const requestSeq = useRef(0)

  /** Puts a request in front of the editor surface and opens it. */
  const openEditRequest = useCallback((request) => {
    requestSeq.current += 1
    setEditRequest({ ...request, seq: requestSeq.current })
    setEditorOpen(true)
  }, [])

  /** The single entry point every edit control uses. */
  const requestEdit = useCallback((request) => openEditRequest(request), [openEditRequest])

  /* Cleared once the surface closes, so it cannot be replayed. */
  const clearEditRequest = useCallback(() => setEditRequest(null), [])

  /* ------------------------------------------- the editor surface */
  const [editorOpen, setEditorOpen] = useState(false)

  /*
   * Closing the editor consumes the request with it.
   *
   * The request is deliberately NOT cleared when the panel opens: the panel derives
   * which editor to render from it, so clearing it on open made the very first
   * render correct and every render after it fall back to the default.
   */
  const closeEditor = useCallback(() => {
    setEditorOpen(false)
    clearEditRequest()
  }, [clearEditRequest])

  /*
   * "+ ADD" opens the experiment MANAGEMENT panel.
   *
   * It deliberately does not create anything. The panel lists what already exists
   * and offers Edit, Delete and "+ ADD NEW EXPERIMENT" separately, so opening it
   * can never mutate the catalogue.
   *
   * Named here rather than called as a bare `requestEdit` at the call site, because
   * `requestEdit` is the shared entry point for all three routes and this one is
   * specifically "manage the catalogue".
   */
  const requestExperimentsManager = useCallback(
    (subjectId) => requestEdit({ kind: 'experiments', subjectId }),
    [requestEdit],
  )

  /*
   * "+ ADD MODULE" opens the module management panel, on the same terms as
   * "+ ADD" does for experiments: it opens a list of what exists, and creating
   * something new is a separate explicit step from inside that list.
   */
  const requestModulesManager = useCallback(
    (subjectId) => requestEdit({ kind: 'modules', subjectId }),
    [requestEdit],
  )

  /* ---------------------------------------------- one-time migration */
  const runMigration = useCallback(async () => {
    const result = await migrateLocalToRemote()
    if (!result.ok) {
      toast.error(result.message)
      return result
    }
    setMigrationPending(false)
    toast.success(result.message)
    return result
  }, [toast])

  /* ---- derived views, memoised so consumers only re-render on change ---- */
  const experiments = useMemo(() => selectExperiments(state), [state])
  const modules = useMemo(() => selectModules(state), [state])
  const activeStudent = useMemo(() => selectActiveStudent(state), [state])
  const storage = useMemo(() => measureState(state), [state])

  const subjects = useMemo(() => selectSubjects(state), [state])
  const publishedSubjects = useMemo(() => selectPublishedSubjects(state), [state])
  const hackathons = useMemo(() => selectHackathons(state), [state])
  const publishedHackathons = useMemo(() => selectPublishedHackathons(state), [state])
  const showcaseProjects = useMemo(() => selectShowcaseProjects(state), [state])
  const publishedProjects = useMemo(() => selectPublishedProjects(state), [state])
  const learningPaths = useMemo(() => selectLearningPaths(state), [state])
  const publishedLearningPaths = useMemo(() => selectPublishedLearningPaths(state), [state])
  const careers = useMemo(() => selectCareers(state), [state])
  const publishedCareers = useMemo(() => selectPublishedCareers(state), [state])

  const getExperimentById = useCallback((id) => selectExperimentById(state, id), [state])
  const getModuleById = useCallback((id) => modules.find((m) => m.id === id) ?? null, [modules])
  const getSubjectById = useCallback((id) => subjects.find((entry) => entry.id === id) ?? null, [subjects])

  /*
   * Subject-scoped views.
   *
   * Experiments and modules live in one shared collection each; the subject is
   * a field on the record. These helpers are the only place the UI has to ask
   * "what belongs to this subject?", so no page has to filter the collections
   * itself or know which subject owns a hardcoded route.
   */
  const experimentsForSubject = useCallback(
    (subjectId) => selectExperiments(state, subjectId),
    [state],
  )
  const modulesForSubject = useCallback(
    (subjectId) => selectModules(state, subjectId),
    [state],
  )

  /**
   * Counts for one subject's six sections.
   *
   * `includeDrafts` is used by Developer Mode so a developer sees what exists,
   * while the public pages count only what a student can actually see.
   */
  const getSubjectCounts = useCallback(
    (subjectId, { includeDrafts = false } = {}) => {
      const subject = selectSubjects(state).find((entry) => entry.id === subjectId)
      const countEntries = (sectionId) => {
        const rows = subject?.content?.[sectionId] || []
        return includeDrafts
          ? rows.length
          : rows.filter((entry) => entry.published !== false).length
      }

      return {
        experiments: selectExperiments(state, subjectId).length,
        modules: selectModules(state, subjectId).length,
        projects: selectShowcaseProjects(state).filter(
          (project) =>
            project.subjectId === subjectId && (includeDrafts || project.published),
        ).length,
        tools: countEntries('tools'),
        resources: countEntries('resources'),
        lab: countEntries('lab'),
      }
    },
    [state],
  )


  /* ----------------------------- actions ----------------------------- */

  const actions = useMemo(
    () => ({
      saveStudent: (student) =>
        commit((prev) => upsertStudent(prev, student), { successMessage: 'Student saved.' }),
      deleteStudent: (id) =>
        commit((prev) => removeStudent(prev, id), { successMessage: 'Student deleted.' }),
      selectStudent: (id) => commit((prev) => ({ ...prev, activeStudentId: id })),

      saveSite: (changes) =>
        commit((prev) => updateSite(prev, changes), {
          successMessage: 'Changes saved successfully.',
        }),

      /*
       * A blank experiment record, built but NOT written anywhere.
       *
       * This is deliberately separate from creating one. "+ ADD NEW EXPERIMENT"
       * has to open an empty form that creates nothing until it is saved, so the
       * record cannot go through commit() here - that would publish it the moment
       * the button was clicked. The id is minted now, so the draft the editor
       * holds is the record that Save later inserts; nothing else has to change
       * between opening the form and saving it.
       */
      beginExperimentDraft: (subjectId = 'data-science') =>
        createEmptyExperiment(selectExperiments(state, subjectId).length, subjectId),
      saveExperiment: (experiment) =>
        commit((prev) => upsertExperiment(prev, experiment), {
          successMessage: 'Experiment saved.',
        }),
      deleteExperiment: (id) =>
        commit((prev) => removeExperiment(prev, id), { successMessage: 'Experiment deleted.' }),
      moveExperiment: (id, offset) => commit((prev) => moveExperiment(prev, id, offset)),

      addSection: (experimentId) =>
        commit((prev) => {
          const experiment = prev.experiments.find((e) => e.id === experimentId)
          if (!experiment) return prev
          return upsertExperiment(prev, {
            ...experiment,
            sections: [...experiment.sections, createEmptySection(experiment.sections.length)],
          })
        }),
      deleteSection: (experimentId, sectionId) =>
        commit((prev) => {
          const experiment = prev.experiments.find((e) => e.id === experimentId)
          if (!experiment) return prev
          return upsertExperiment(prev, {
            ...experiment,
            sections: experiment.sections.filter((section) => section.id !== sectionId),
          })
        }),

      /** Adds an empty video record to a saved experiment. */
      addVideo: (experimentId) => {
        const video = createEmptyVideo()
        commit((prev) => {
          const experiment = prev.experiments.find((e) => e.id === experimentId)
          if (!experiment) return prev
          return upsertExperiment(prev, {
            ...experiment,
            videos: [...(experiment.videos || []), video],
          })
        })
        return video
      },
      updateVideo: (experimentId, videoId, changes) =>
        commit((prev) => {
          const experiment = prev.experiments.find((e) => e.id === experimentId)
          if (!experiment) return prev
          return upsertExperiment(prev, {
            ...experiment,
            videos: (experiment.videos || []).map((video) =>
              video.id === videoId ? { ...video, ...changes } : video,
            ),
          })
        }),
      deleteVideo: (experimentId, videoId) =>
        commit((prev) => {
          const experiment = prev.experiments.find((e) => e.id === experimentId)
          if (!experiment) return prev
          return upsertExperiment(prev, {
            ...experiment,
            videos: (experiment.videos || []).filter((video) => video.id !== videoId),
          })
        }),

      /** Restores the experiments and student that ship with the project. */
      resetToDefaults: () => {
        clearStoredState()
        commit(createSeedState(), { successMessage: 'Original content restored.' })
      },

      /*
       * Modules.
       *
       * All three go through the same `commit`, so they are persisted by the same
       * /api/content write as an experiment edit and report their outcome the same
       * way. None of them can reach `experiments`: removeModule only rewrites
       * site.modules.
       */
      beginModuleDraft: (subjectId = 'data-science') =>
        createEmptyModule(selectModules(state, subjectId).length, subjectId),
      saveModule: (module) =>
        commit((prev) => upsertModule(prev, module), { successMessage: 'Module saved.' }),
      deleteModule: (id) =>
        commit((prev) => removeModule(prev, id), { successMessage: 'Module deleted.' }),
      /*
       * Order is the position on screen, so moving a module renumbers the rest
       * of that subject. Modules in other subjects keep their own numbers: the
       * shared collection is partitioned by `subjectId`, not renumbered globally.
       */
      moveModule: (id, offset) =>
        commit((prev) => {
          const record = selectModules(prev).find((module) => module.id === id)
          if (!record) return prev

          const current = selectModules(prev, record.subjectId)
          const index = current.findIndex((module) => module.id === id)
          const target = index + offset
          if (index === -1 || target < 0 || target >= current.length) return prev

          const reordered = [...current]
          const [moved] = reordered.splice(index, 1)
          reordered.splice(target, 0, moved)

          const orderById = new Map(
            reordered.map((module, position) => [module.id, position + 1]),
          )
          return renumberModules(
            {
              ...prev,
              site: normaliseSite({
                ...prev.site,
                modules: normaliseModuleList(prev.site?.modules).map((module) =>
                  orderById.has(module.id)
                    ? { ...module, order: orderById.get(module.id) }
                    : module,
                ),
              }),
            },
            record.subjectId,
          )
        }),

      /* ------------------------- platform records ------------------------- */
      /*
       * Every platform collection goes through the same `commit`, so a hackathon,
       * a project, a path, a career or a subject is persisted by the same
       * /api/content write as an experiment edit. There is no second admin store.
       */
      saveSubject: (subject) =>
        commit((prev) => upsertSubject(prev, subject), { successMessage: 'Subject saved.' }),
      /*
       * Removing a subject also removes the records that belong to it:
       * experiments, modules, projects and learning paths. They are that
       * subject's content; leaving them behind would leave records no screen
       * can reach. Other subjects are untouched.
       */
      deleteSubject: (id) =>
        commit(
          (prev) => {
            const subject = selectSubjects(prev).find((entry) => entry.id === id)
            if (!subject || subject.core) return prev

            const next = removeSubject(prev, id)
            return {
              ...next,
              experiments: next.experiments.filter(
                (experiment) => (experiment.subjectId || 'data-science') !== id,
              ),
              showcaseProjects: selectShowcaseProjects(next).filter(
                (project) => project.subjectId !== id,
              ),
              learningPaths: selectLearningPaths(next).filter((path) => path.subjectId !== id),
              site: normaliseSite({
                ...next.site,
                modules: normaliseModuleList(next.site?.modules).filter(
                  (module) => (module.subjectId || 'data-science') !== id,
                ),
              }),
            }
          },
          { successMessage: 'Subject deleted.' },
        ),

      saveHackathon: (hackathon) =>
        commit((prev) => upsertHackathon(prev, hackathon), { successMessage: 'Hackathon saved.' }),
      deleteHackathon: (id) =>
        commit((prev) => removeHackathon(prev, id), { successMessage: 'Hackathon deleted.' }),
      beginHackathonDraft: () => createEmptyHackathon(),

      saveProject: (project) =>
        commit((prev) => upsertShowcaseProject(prev, project), { successMessage: 'Project saved.' }),
      deleteProject: (id) =>
        commit((prev) => removeShowcaseProject(prev, id), { successMessage: 'Project deleted.' }),
      beginProjectDraft: (subjectId = 'data-science') => createEmptyShowcaseProject(subjectId),

      saveLearningPath: (path) =>
        commit((prev) => upsertLearningPath(prev, path), { successMessage: 'Learning path saved.' }),
      deleteLearningPath: (id) =>
        commit((prev) => removeLearningPath(prev, id), { successMessage: 'Learning path deleted.' }),
      beginLearningPathDraft: () => createEmptyLearningPath(),

      saveCareer: (career) =>
        commit((prev) => upsertCareer(prev, career), { successMessage: 'Career saved.' }),
      deleteCareer: (id) =>
        commit((prev) => removeCareer(prev, id), { successMessage: 'Career deleted.' }),
      beginCareerDraft: () => createEmptyCareer(),

      beginSubjectEntryDraft: () => createEmptySubjectEntry(),
      saveSubjectEntry: (subjectId, sectionId, entry) =>
        commit((prev) => upsertSubjectEntry(prev, subjectId, sectionId, entry), {
          successMessage: 'Section entry saved.',
        }),
      deleteSubjectEntry: (subjectId, sectionId, entryId) =>
        commit((prev) => removeSubjectEntry(prev, subjectId, sectionId, entryId), {
          successMessage: 'Section entry deleted.',
        }),
    }),
    [commit, state],
  )

  const value = useMemo(
    () => ({
      /* institutional copy - seeded from config/site.js, editable from the site menu */
      site: state.site,
      isDefaultLogo: state.site?.logo?.src === '/assets/mbu-logo.png',

      /* data */
      experiments,
      modules,
      students: state.students,
      activeStudent,
      activeStudentId: state.activeStudentId,
      getExperimentById,
      getModuleById,
      getSubjectById,
      experimentsForSubject,
      modulesForSubject,
      getSubjectCounts,
      searchExperiments: (query) => searchExperiments(experiments, query),
      storage,

      /* multi-subject platform */
      subjects,
      publishedSubjects,
      hackathons,
      publishedHackathons,
      showcaseProjects,
      publishedProjects,
      learningPaths,
      publishedLearningPaths,
      careers,
      publishedCareers,

      /* Developer Mode */
      canEdit: true,

      /* the editor surface, and the one request that opens it */
      editorOpen,
      closeEditor,
      /* the contextual request; see requestEdit above */
      editRequest,
      requestEdit,
      clearEditRequest,
      requestExperimentsManager,
      requestModulesManager,

      /* supabase */
      supabaseReady: isSupabaseConfigured,
      sync,
      retrySync,
      /*
       * True while the shared document has not arrived yet.
       *
       * A cold direct load paints from the local cache first, and an empty cache
       * falls back to the bundled seed - which does not contain the ids the live
       * site uses. A route that checks "is this experiment in the list?" during
       * that window therefore sees a confident "no" and redirects, even though the
       * real experiment exists. Anything that decides whether content EXISTS has
       * to wait for this to be false first. See useResolvedExperiment.
       */
      contentPending: !sync.ready,
      migrationPending,
      runMigration,

      /* status + actions */
      status,
      clearStatus: () => setStatus(null),
      ...actions,
    }),
    [
      experiments,
      modules,
      state.site,
      state.students,
      state.activeStudentId,
      activeStudent,
      getExperimentById,
      getModuleById,
      getSubjectById,
      experimentsForSubject,
      modulesForSubject,
      getSubjectCounts,
      storage,
      subjects,
      publishedSubjects,
      hackathons,
      publishedHackathons,
      showcaseProjects,
      publishedProjects,
      learningPaths,
      publishedLearningPaths,
      careers,
      publishedCareers,
      editorOpen,
      closeEditor,
      editRequest,
      requestEdit,
      clearEditRequest,
      requestExperimentsManager,
      requestModulesManager,
      sync,
      retrySync,
      migrationPending,
      runMigration,
      status,
      actions,
    ],
  )

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
}

export function useContent() {
  const context = useContext(ContentContext)
  if (!context) throw new Error('useContent must be used inside <ContentProvider>')
  return context
}

/** Drop-in replacement for the old `EXPERIMENTS` constant. */
export function useExperiments() {
  return useContent().experiments
}

/** Drop-in replacement for the old `getExperimentById` helper. */
export function useExperiment(id) {
  return useContent().getExperimentById(id)
}

/** The student record the ID card currently displays. */
export function useActiveStudent() {
  return useContent().activeStudent
}
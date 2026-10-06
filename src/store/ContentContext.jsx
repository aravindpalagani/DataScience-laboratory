import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import {
  clearStoredState,
  createEmptyExperiment,
  createEmptySection,
  createEmptyVideo,
  createSeedState,
  measureState,
  moveExperiment,
  removeExperiment,
  removeStudent,
  selectActiveStudent,
  selectExperimentById,
  selectExperiments,
  updateSite,
  upsertExperiment,
  upsertStudent,
} from './contentStore.js'

import {
  fetchRemoteState,
  loadCachedState,
  migrateLocalToRemote,
  needsMigration,
  saveRemoteState,
} from './remoteStore.js'

import { useToast } from './toast.jsx'
import { supabase } from '../lib/supabase.js'
import { getAdminSession, remoteReady } from '../lib/adminAuth.js'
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
    ready: !remoteReady,
    error: null,
    updatedAt: null,
  })
  const [session, setSession] = useState(null)
  const [migrationPending, setMigrationPending] = useState(needsMigration)

  /*
   * A ref mirror of state. Saves are triggered from event handlers, and reading
   * state directly there would capture a stale value; the ref always holds the
   * latest committed document.
   */
  const stateRef = useRef(state)
  /* Serialises writes so two quick saves cannot race and lose one. */
  const saveChain = useRef(Promise.resolve())
  /*
   * The last document whose write was refused for want of a session.
   *
   * What it is for.
   *
   * The interface never asks for anything, so a save made on a browser with no
   * session is not sent at all - which is correct, and is reported plainly rather
   * than dressed up as a success. But "not sent" is not the same as "worthless",
   * so the newest document is also held here. If that browser ever does hold a
   * session the database will accept, the flush below writes the current content
   * out instead of the work being lost.
   *
   * Only the newest document is kept. Earlier ones are superseded by it, so there
   * is nothing to replay and no risk of restoring stale content over newer edits.
   */
  const deferredWrite = useRef(null)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  /* ---------------------------------------------- initial remote fetch */
  useEffect(() => {
    if (!remoteReady) return undefined
    let cancelled = false

    ;(async () => {
      try {
        const remote = await fetchRemoteState()
        if (cancelled) return
        if (remote) {
          stateRef.current = remote
          setState(remote)
          setMigrationPending(false)
        }
        setSync((current) => ({ ...current, ready: true, error: null }))
      } catch (error) {
        if (cancelled) return
        // The cached or seeded copy stays on screen. Only saving is affected,
        // and that is reported to the developer rather than hidden.
        setSync({ ready: true, error: error.message, updatedAt: null })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  /* ---------------------------------------------- admin session tracking */
  useEffect(() => {
    if (!remoteReady) return undefined

    getAdminSession().then((current) => setSession(current))

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })

    return () => subscription?.unsubscribe?.()
  }, [])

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
           * A write that was never sent - because this browser holds no session
           * that Row Level Security accepts - is not a failure of the edit. The
           * editor did its job; the database simply was not asked.
           *
           * It is still reported, plainly, because an edit that is only in this
           * tab must not look like one that reached every visitor. And it is held,
           * so that if this browser ever does hold an accepted session the newest
           * document is written out instead of the work being lost.
           *
           * Anything else - an RLS refusal, a network error, a bad payload - is a
           * real failure: reported, and deliberately NOT held for a retry, because
           * retrying it would either fail identically or overwrite whatever
           * happened in between.
           */
          if (result.reason === 'no-session') {
            deferredWrite.current = { state: nextState, message: successMessage || null }
          }
          toast.error(`Failed to save: ${result.message}`)
          return { ok: false, message: result.message, reason: result.reason ?? null }
        }

        /* The write landed, so there is nothing left waiting. */
        deferredWrite.current = null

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
   * There is no prompt in the interface at all - no PIN, no Developer Mode, no
   * sign-in form - so there is no client-side "unlocked" state to keep either.
   * `requestEdit` does one thing: it records what the visitor asked to edit and
   * opens the surface. That is all it has ever done at heart, and now it is all it
   * does outright.
   *
   * Nothing here decides whether a save may be sent. That is settled in the
   * database, by Row Level Security, and the answer is reported honestly rather
   * than hidden: see `persist` and `saveRemoteState`. Opening an editor therefore
   * grants nothing, and needs to grant nothing, for it to be correct.
   *
   * Every entry point - "+ ADD", Student, Site - calls this, so there is one place
   * that knows what the visitor wants to edit and one surface that opens.
   */

  /* ------------------------------------------- what the visitor asked to edit */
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
  const requestEdit = useCallback((request) => {
    requestSeq.current += 1
    setEditRequest({ ...request, seq: requestSeq.current })
    setEditorOpen(true)
  }, [])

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
    () => requestEdit({ kind: 'experiments' }),
    [requestEdit],
  )

  /* ---------------------------------------------- deferred write flush */
  /*
   * Completes a write that was never sent because there was no session.
   *
   * Runs on the transition to a session the database accepts, which is the one
   * moment the condition can change. By then stateRef.current holds the newest
   * document - the deferred snapshot is only a fallback for the case where the
   * effect fires before any further edit - so what lands in the database is the
   * current content and never an older version of it.
   *
   * This is the same saveRemoteState call every other save makes, so it is
   * authorised by exactly the same RLS check. It grants no access, adds no
   * bypass, and cannot run without a session: the guard below returns early if
   * there is no user, which is why a visitor can never trigger a write this way.
   */
  useEffect(() => {
    if (!session?.user) return
    if (!deferredWrite.current) return

    const pending = deferredWrite.current
    deferredWrite.current = null

    persist(stateRef.current, pending.message).then((result) => {
      if (result.ok) {
        toast.success('Saved. The change that was waiting to be stored has now been stored.')
      }
    })
  }, [session?.user, persist, toast])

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
  const activeStudent = useMemo(() => selectActiveStudent(state), [state])
  const storage = useMemo(() => measureState(state), [state])

  const getExperimentById = useCallback((id) => selectExperimentById(state, id), [state])

  const isAdmin = Boolean(session?.user)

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
      beginExperimentDraft: () => createEmptyExperiment(state.experiments.length),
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
    }),
    [commit, state.experiments.length],
  )

  const value = useMemo(
    () => ({
      /* institutional copy - seeded from config/site.js, editable from the site menu */
      site: state.site,
      isDefaultLogo: state.site?.logo?.src === '/assets/mbu-logo.png',

      /* data */
      experiments,
      students: state.students,
      activeStudent,
      activeStudentId: state.activeStudentId,
      getExperimentById,
      searchExperiments: (query) => searchExperiments(experiments, query),
      storage,

      /* the editor surface, and the one request that opens it */
      editorOpen,
      closeEditor,
      /* the contextual request; see requestEdit above */
      editRequest,
      requestEdit,
      clearEditRequest,
      requestExperimentsManager,

      /* supabase */
      supabaseReady: remoteReady,
      sync,
      session,
      isAdmin,
      migrationPending,
      runMigration,

      /* status + actions */
      status,
      clearStatus: () => setStatus(null),
      ...actions,
    }),
    [
      experiments,
      state.site,
      state.students,
      state.activeStudentId,
      activeStudent,
      getExperimentById,
      storage,
      editorOpen,
      closeEditor,
      editRequest,
      requestEdit,
      clearEditRequest,
      requestExperimentsManager,
      sync,
      session,
      isAdmin,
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
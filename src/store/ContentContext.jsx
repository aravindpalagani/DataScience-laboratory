import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import {
  clearStoredState,
  createEmptyExperiment,
  createEmptySection,
  createEmptyVideo,
  createSeedState,
  loadDevMode,
  measureState,
  moveExperiment,
  removeExperiment,
  removeStudent,
  saveDevMode,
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
import {
  getAdminSession,
  remoteReady,
  signInAdmin,
  signOutAdmin,
} from '../lib/adminAuth.js'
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
  const [devMode, setDevModeState] = useState(loadDevMode)
  const [devPanelOpen, setDevPanelOpen] = useState(false)
  const [status, setStatus] = useState(null)

  /* remote + auth */
  const [sync, setSync] = useState({
    ready: !remoteReady,
    error: null,
    updatedAt: null,
  })
  const [session, setSession] = useState(null)
  const [pinAccepted, setPinAccepted] = useState(false)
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
   * This is what makes "+ ADD" durable. Unlocking Developer Mode hands over the
   * editor but is not itself a session, so the write that creates the new
   * experiment is attempted before anyone has signed in and RLS refuses it. The
   * refusal is correct and is still reported - nothing is pretended to have
   * saved - but the change is also held here, so the moment a session does exist
   * the newest version is written out instead of being silently lost.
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
           * A write refused only because there is no session yet is not a failure
           * of the edit - it is the expected moment between unlocking Developer
           * Mode and signing in. It is still reported honestly, and it is held so
           * the flush below can complete it rather than lose it.
           *
           * Anything else (an RLS refusal, a network error, a bad payload) is a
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

  /* ---------------------------------------------- developer mode */
  const setDevMode = useCallback((next) => {
    setDevModeState(next)
    saveDevMode(next)
    if (!next) {
      setDevPanelOpen(false)
      setPinAccepted(false)
      /* The access card belongs to the mode being switched off. */
      setDevAccessOpen(false)
    }
  }, [])

  /* ---------------------------- developer mode access (email + approved PIN) */
  const [devAccessOpen, setDevAccessOpen] = useState(false)

  const openDevAccess = useCallback(() => setDevAccessOpen(true), [])
  const closeDevAccess = useCallback(() => setDevAccessOpen(false), [])

  /**
   * Hands the interface over to Developer Mode.
   *
   * This performs no verification of its own, by design. It is only ever called
   * once a server decision has come back - verifyDevPin(), which asks Postgres
   * through public.verify_dev_pin() - so there is no route from this function to
   * an unlocked editor that bypasses Postgres.
   *
   * Unlocking the interface is still not the same as being allowed to write.
   * Saves continue to require a signed-in administrator session, which is what
   * Row Level Security checks.
   */
  const completeDevUnlock = useCallback(async () => {
    setPinAccepted(true)
    setDevModeState(true)
    saveDevMode(true)
    setDevPanelOpen(true)

    // Access gates the interface; the session is what authorises the write.
    if (!session) {
      toast.info('Access granted. Sign in as the administrator to save changes.')
    }

    return true
  }, [session, toast])

  const signIn = useCallback(
    async (email, password) => {
      const result = await signInAdmin(email, password)
      if (result.ok) {
        toast.success('Signed in as administrator. Changes will be saved to Supabase.')
      }
      return result
    },
    [toast],
  )

  const signOut = useCallback(async () => {
    await signOutAdmin()
    setPinAccepted(false)
    setDevMode(false)
    toast.info('Signed out. Developer Mode is off.')
  }, [toast])

  const openDevPanel = useCallback(() => {
    setDevModeState(true)
    saveDevMode(true)
    setDevPanelOpen(true)
  }, [])

  const closeDevPanel = useCallback(() => setDevPanelOpen(false), [])

  /* ------------------------------------------- "+ ADD" -> new experiment */
  /*
   * The public "+ ADD" button means "create a new experiment", which is an
   * administrative action. It therefore has to pass the same authorisation as
   * every other Developer Mode control.
   *
   * This counter is that request. A click bumps it; DevToolbar watches it and
   * either opens the editor straight away (Developer Mode already on) or opens
   * the EXISTING PIN card and remembers the request until the PIN is accepted.
   *
   * It is a counter rather than a boolean so two clicks are two requests, and it
   * lives here rather than in a component so it survives the PIN card opening and
   * closing. Nothing here grants access: `completeDevUnlock` still has to be
   * called by the PIN card, and the server still verifies the PIN.
   */
  const [newExperimentRequest, setNewExperimentRequest] = useState(0)

  const requestNewExperiment = useCallback(
    () => setNewExperimentRequest((count) => count + 1),
    [],
  )

  /* Cleared once the editor has acted on it, so it cannot fire twice. */
  const clearNewExperimentRequest = useCallback(
    () => setNewExperimentRequest(0),
    [],
  )

  /* ---------------------------------------------- deferred write flush */
  /*
   * Completes a write that was refused only because no session existed yet.
   *
   * Runs on the transition to signed-in, which is the one moment the condition
   * can change. By then stateRef.current holds the newest document - the deferred
   * snapshot is only a fallback for the case where the effect fires before any
   * further edit - so what lands in the database is the current content and never
   * an older version of it.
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
        toast.success('Saved. The change made before signing in is now stored.')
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

      addExperiment: () => {
        const record = createEmptyExperiment(state.experiments.length)
        commit((prev) => upsertExperiment(prev, record))
        return record
      },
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
      /* institutional copy - seeded from config/site.js, editable in Developer Mode */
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

      /* developer mode */
      devMode,
      setDevMode,
      devAccessOpen,
      openDevAccess,
      closeDevAccess,
      completeDevUnlock,
      isEditable: devMode,
      devPanelOpen,
      openDevPanel,
      closeDevPanel,
      /* "+ ADD" asks for a new experiment; see requestNewExperiment above. */
      newExperimentRequest,
      requestNewExperiment,
      clearNewExperimentRequest,

      /* supabase */
      supabaseReady: remoteReady,
      sync,
      session,
      isAdmin,
      pinAccepted,
      signIn,
      signOut,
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
      devMode,
      setDevMode,
      devAccessOpen,
      openDevAccess,
      closeDevAccess,
      completeDevUnlock,
      devPanelOpen,
      openDevPanel,
      closeDevPanel,
      /* "+ ADD" asks for a new experiment; see requestNewExperiment above. */
      newExperimentRequest,
      requestNewExperiment,
      clearNewExperimentRequest,
      sync,
      session,
      isAdmin,
      pinAccepted,
      signIn,
      signOut,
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
/**
 * Remote persistence.
 *
 * Supabase is the source of truth for content. localStorage is demoted to a
 * read cache, which buys two things that matter for a published site:
 *
 *   1. Instant first paint - the page renders from cache immediately and swaps
 *      in the shared copy when it arrives, so there is no spinner and no
 *      layout shift.
 *   2. Resilience - if Supabase is unreachable the site still renders, and the
 *      developer is told the save did not reach the database rather than being
 *      left to believe it did.
 *
 * Reads go straight to Supabase with the publishable key, which is what makes the
 * catalogue render for every visitor. Writes go to /api/content, a server-side
 * function that holds the service-role key - see saveRemoteState.
 *
 * Reads and writes therefore take different routes on purpose: the read path must
 * be public, and the write path must not be.
 */

import {
  CONTENT_KEY,
  SCHEMA_VERSION,
  createSeedState,
  hasLocalContent,
  loadState,
  normaliseStoredDocument,
  readLocalDocument,
  saveLocalCache,
  withLocalCatalogue,
} from './contentStore.js'

import {
  CONTENT_ROW_ID,
  CONTENT_TABLE,
  describeSupabaseError,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase.js'

/** Marks the cached copy as confirmed against the database. */
export const SYNC_KEY = 'mbu-dslab.synced.v1'

/** Synchronous cache read, used as the initial state so first paint is instant. */
export function loadCachedState() {
  return loadState()
}

/** True when the cache has been confirmed against Supabase at least once. */
export function hasSyncedBefore() {
  try {
    return window.localStorage.getItem(SYNC_KEY) === '1'
  } catch {
    return false
  }
}

function markSynced() {
  try {
    window.localStorage.setItem(SYNC_KEY, '1')
  } catch {
    /* a nicety, not a requirement */
  }
}

/**
 * Fetches the shared document.
 *
 * Returns the normalised state, or null when there is nothing published yet or
 * Supabase could not be reached. A null result is never treated as "delete
 * everything" - the caller keeps whatever it already has.
 */
export async function fetchRemoteState() {
  if (!isSupabaseConfigured) return null

  const { data, error } = await supabase
    .from(CONTENT_TABLE)
    .select('data, updated_at')
    .eq('id', CONTENT_ROW_ID)
    .maybeSingle()

  if (error) throw new Error(describeSupabaseError(error))

  if (!data?.data) return null

  const normalised = normaliseStoredDocument(data.data)
  if (!normalised) return null

  /*
   * Keep the live Experiments 1-6, and in local development append the bundled
   * Experiments 7-10 that the shared row does not contain yet. The merge is
   * what stops the live six-record document from replacing the local catalogue
   * wholesale on every page load.
   */
  const merged = withLocalCatalogue(normalised)

  // Refresh the cache so the next paint is instant and offline-safe.
  saveLocalCache(merged)
  markSynced()
  return merged
}

/** The same-origin endpoint that performs the canonical write. */
const WRITE_ENDPOINT = '/api/content'

/**
 * Asks the server to store the document.
 *
 * The browser never writes to the database. It hands the document to a server-side
 * function that holds the service-role key, and that function decides. This is what
 * makes a save permanent without the visitor holding a session: there is no session
 * to hold, because the session is not what authorises the write any more - the
 * server's credential is.
 *
 * It also means the publishable key in the bundle is, and stays, incapable of
 * writing. A visitor who copies it out still gets exactly the read-only access RLS
 * gives them.
 *
 * Returns `{ ok: true }` only once the server has confirmed the write. Anything else
 * is reported, and nothing local is marked as synced.
 */
export async function saveRemoteState(state) {
  if (!isSupabaseConfigured) {
    /*
     * No Supabase: this is the local/offline path. The browser cache is the
     * only store, so it must actually receive the document before the save is
     * reported. Without this the toast said "saved to this browser" and a
     * reload silently restored the seed.
     */
    const saved = saveLocalCache(state)
    return saved.ok
      ? { ok: true, message: 'Saved to this browser only - Supabase is not configured.' }
      : {
          ok: false,
          reason: 'cache_full',
          message:
            saved.message ||
            'This browser could not store the change. Nothing was saved.',
        }
  }

  let response
  try {
    response = await fetch(WRITE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      /*
       * Same-origin by construction, so there is no CORS preflight and no
       * credential to attach. The browser sends Origin; the server checks it.
       */
      body: JSON.stringify({ ...state, version: SCHEMA_VERSION }),
    })
  } catch (error) {
    return {
      ok: false,
      reason: 'unreachable',
      message:
        'The save could not reach this site’s server, so nothing was stored. ' +
        'Check your connection and try again.',
    }
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok || !payload?.ok) {
    /*
     * The server's own wording is used when it sent one, because it is the layer
     * that knows what went wrong - a misconfigured deployment and a rejected write
     * look identical from here otherwise.
     */
    return {
      ok: false,
      reason: payload?.error || 'write_failed',
      message:
        payload?.message ||
        'The server could not store the change, so nothing was saved.',
    }
  }

  saveLocalCache(state)
  markSynced()
  return { ok: true, storedAt: payload.stored_at ?? null }
}

/**
 * One-time migration of content that already lives in this browser.
 *
 * Deliberately never automatic: pushing a stale local copy over a newer shared
 * document would destroy changes made from another device. The developer has to
 * ask for it.
 */
export async function migrateLocalToRemote() {
  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured, so there is nowhere to migrate to.' }
  }

  const local = readLocalDocument()
  if (!local) {
    return { ok: false, message: 'There is no content saved in this browser to migrate.' }
  }

  const result = await saveRemoteState(local)
  if (!result.ok) return result

  return {
    ok: true,
    message: `Migrated ${local.experiments.length} experiment(s) and ${local.students.length} student(s) to Supabase.`,
  }
}

/** Whether a local copy exists that has never been confirmed against Supabase. */
export function needsMigration() {
  return hasLocalContent() && !hasSyncedBefore()
}

/** Falls back to the bundled defaults if a reset ever leaves the cache empty. */
export function fallbackState() {
  return loadState() ?? createSeedState()
}

export { CONTENT_KEY }
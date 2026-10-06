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
 * Only read and write of the single-row content document happen here; the
 * document shape is untouched.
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

  // Refresh the cache so the next paint is instant and offline-safe.
  saveLocalCache(normalised)
  markSynced()
  return normalised
}

/**
 * PostgREST reports an unknown column as PGRST204. That is what happens if
 * site_content was created without the optional updated_by column, so the save
 * retries once without it rather than failing outright.
 */
function isMissingColumnError(error, column) {
  return (
    error?.code === 'PGRST204' ||
    new RegExp(`could not find the '?${column}'? column`, 'i').test(error?.message || '')
  )
}

/**
 * Persists the document as the administrator.
 *
 * Uses an upsert on the fixed row id, so the same call both creates the first
 * document and updates an existing one. updated_at is always refreshed and
 * updated_by records who made the change.
 *
 * updated_by is optional: if the column is not present the save is retried
 * without it, so a table created from the minimal schema still works.
 */
export async function saveRemoteState(state) {
  if (!isSupabaseConfigured) {
    return { ok: true, message: 'Saved to this browser only - Supabase is not configured.' }
  }

  const { data: sessionData } = await supabase.auth.getSession()
  const user = sessionData?.session?.user

  if (!user) {
    /*
     * `reason` is what lets the caller tell this apart from a write the database
     * actually rejected.
     *
     * The distinction matters: a missing session is a timing problem the caller
     * can resolve by waiting for the sign-in to finish, whereas an RLS refusal or
     * a network error is a real failure that must be reported and not retried
     * silently. Matching on the message text would break the moment the wording
     * changed, so the reason travels as data.
     */
    /*
     * The wording matters more than usual here, because the interface no longer
     * offers any way to sign in. Two things must be true at once and neither may be
     * softened:
     *
     *   - the change was NOT stored. Saying "saved" would be a lie every other
     *     visitor would then contradict.
     *   - the change was not thrown away either. The caller holds it, so "nothing
     *     was saved" with no other word would be untrue the moment a session
     *     appears.
     *
     * So it says exactly what happened: nothing was sent from this browser, the
     * edit stands in this tab, and the change is being held rather than discarded.
     */
    return {
      ok: false,
      reason: 'no-session',
      message:
        'Nothing was sent to Supabase: this browser is not authorised to write, ' +
        'so other visitors will not see this change. It stands in this tab and is ' +
        'being held rather than discarded.',
    }
  }

  const row = {
    id: CONTENT_ROW_ID,
    data: { ...state, version: SCHEMA_VERSION },
    updated_at: new Date().toISOString(),
    updated_by: user.email ?? null,
  }

  let { error } = await supabase
    .from(CONTENT_TABLE)
    .upsert({ ...row }, { onConflict: 'id' })

  if (error && isMissingColumnError(error, 'updated_by')) {
    const { updated_by, ...withoutColumn } = row
    const retry = await supabase
      .from(CONTENT_TABLE)
      .upsert(withoutColumn, { onConflict: 'id' })
    error = retry.error
  }

  if (error) return { ok: false, message: describeSupabaseError(error) }

  saveLocalCache(state)
  markSynced()
  return { ok: true }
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
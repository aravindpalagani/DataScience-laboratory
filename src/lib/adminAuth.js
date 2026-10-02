/**
 * Administrator access.
 *
 * Two separate checks, matching the agreed flow:
 *
 *   1. verifyDevPin(pin)  - calls public.verify_dev_pin() in Postgres.
 *      The PIN is never compared in browser code and never shipped in the
 *      bundle, so it cannot be read out of the JavaScript. The database is
 *      throttled to 10 attempts a minute.
 *
 *   2. signIn(email, password) - Supabase Auth. This produces the session that
 *      Row Level Security actually checks, so it is what authorises writes.
 *      A correct PIN on its own unlocks the interface; a signed-in session is
 *      what lets the change reach the database.
 */

import { describeSupabaseError, isSupabaseConfigured, supabase } from './supabase.js'

/** The administrator account created in Supabase Authentication. */
export const ADMIN_EMAIL = 'palaganiaravind@gmail.com'

/** True when the frontend is able to talk to Supabase at all. */
export const remoteReady = isSupabaseConfigured

/**
 * Asks Postgres whether the PIN is correct.
 * Resolves to true/false. Never throws for a wrong PIN - that is not an error,
 * it is the expected answer.
 */
export async function verifyDevPin(pin) {
  if (!isSupabaseConfigured) {
    return {
      ok: false,
      pinAccepted: false,
      message: 'Supabase is not configured, so the PIN cannot be verified.',
    }
  }

  const entered = String(pin ?? '').trim()
  if (!entered) return { ok: false, pinAccepted: false, message: 'Enter the PIN.' }

  const { data, error } = await supabase.rpc('verify_dev_pin', { pin: entered })

  if (error) {
    return { ok: false, pinAccepted: false, message: describeSupabaseError(error) }
  }

  return data === true
    ? { ok: true, pinAccepted: true }
    : {
        ok: false,
        pinAccepted: false,
        message: 'Incorrect PIN, or too many attempts. Wait a minute and try again.',
      }
}

/** Signs in as the administrator and returns the session user. */
export async function signInAdmin(email, password) {
  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured, so signing in is unavailable.' }
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email ?? '').trim(),
    password: String(password ?? ''),
  })

  if (error) {
    // Never echo the password, and keep the message non-specific enough that
    // it does not confirm whether an address exists.
    return {
      ok: false,
      message: /invalid login/i.test(error.message)
        ? 'That email or password was not recognised.'
        : describeSupabaseError(error),
    }
  }

  return { ok: true, user: data?.user ?? null }
}

export async function signOutAdmin() {
  if (!isSupabaseConfigured) return { ok: true }
  const { error } = await supabase.auth.signOut()
  return error ? { ok: false, message: describeSupabaseError(error) } : { ok: true }
}

/** The current session, or null for a normal visitor. */
export async function getAdminSession() {
  if (!isSupabaseConfigured) return null
  const { data } = await supabase.auth.getSession()
  return data?.session ?? null
}

/**
 * The ID of the public document, used for a "last updated" display and for the
 * one-time migration warning. Read-only, so it works for any visitor.
 */
export async function fetchRemoteUpdatedAt() {
  if (!isSupabaseConfigured) return null
  const { data, error } = await supabase
    .from('site_content')
    .select('updated_at')
    .eq('id', 'main')
    .maybeSingle()

  if (error) return null
  return data?.updated_at ?? null
}
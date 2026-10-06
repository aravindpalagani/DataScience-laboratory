/**
 * Who is allowed to write.
 *
 * This module answers one question, and it answers it by reading rather than by
 * asking: does this browser hold a session the database will accept?
 *
 * There is deliberately nothing here that collects a credential. The interface has
 * no PIN, no Developer Mode and no sign-in form - opening an editor asks for
 * nothing, so there is no prompt here for one to feed and no secret for a bundle
 * scraper to find. Authorisation lives where it always lived, in the database:
 * `saveRemoteState` refuses to send a write without an accepted session, and Row
 * Level Security decides the rest.
 *
 * `getAdminSession` exists so that refusal can be honest and early. Without it the
 * app would attempt an anonymous write and surface whatever the API said about it,
 * which is both a wasted round trip and a much worse message than "this browser is
 * not authorised, so nothing was sent".
 */

import { isSupabaseConfigured, supabase } from './supabase.js'

/** True when the frontend is able to talk to Supabase at all. */
export const remoteReady = isSupabaseConfigured

/**
 * The current session, or null when this browser holds none.
 *
 * A null here does not mean the visitor is anonymous on the public site - reads are
 * open by design. It means only that this browser cannot be the source of a
 * canonical write, which is the one thing the caller needs to know.
 */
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

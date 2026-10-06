/**
 * Supabase client.
 *
 * SECURITY
 * --------
 * Only the publishable ("anon" / "publishable") key is used here, and this client is
 * used for READS only. That key is designed to be shipped to the browser - it is
 * embedded in the JavaScript bundle by definition, and is safe to publish *because*
 * Row Level Security decides what it can do. A visitor who copies it out of the
 * bundle still gets read-only access.
 *
 * The service_role key bypasses RLS entirely. It must never be placed in this file,
 * in any VITE_* variable, or anywhere else that reaches the browser. Writes do not
 * come through here at all: they are posted to /api/content, and a server-side
 * function holds that key. See server/contentWrite.js.
 *
 * Nothing in this directory may read process.env, import from `server/`, or name a
 * credential. The line between "browser" and "server" is this module's existence.
 *
 * Configuration comes from Vite environment variables:
 *   VITE_SUPABASE_URL
 *   VITE_SUPABASE_ANON_KEY
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * True when both variables are present.
 * The app runs in offline/cache-only mode when they are not, so a missing
 * value degrades behaviour rather than crashing the site.
 */
export const isSupabaseConfigured =
  Boolean(SUPABASE_URL) && Boolean(SUPABASE_ANON_KEY) &&
  SUPABASE_URL.startsWith('http')

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        /*
         * The browser never signs in, so there is no session to keep - these are
         * left at their defaults because the client is used for reads only, and
         * reads must work for every visitor with no credentials at all.
         */
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      global: {
        headers: { 'x-application-name': 'mbu-data-science-lab' },
      },
    })
  : null

/** Bucket holding the logo and student photos. */
export const ASSET_BUCKET = 'lab-assets'

/** Single-row content table. */
export const CONTENT_TABLE = 'site_content'
export const CONTENT_ROW_ID = 'main'

/** Supabase error codes worth translating into something a human can act on. */
export function describeSupabaseError(error) {
  if (!error) return 'Unknown error.'
  if (/row-level security/i.test(error.message || '')) {
    return 'Supabase refused the change: this browser is not authorised to write.'
  }
  if (/Could not find the '.*' column|PGRST204/i.test(error.message || '')) {
    return 'The site_content table is missing a column this app expects. Check its structure in Supabase.'
  }
  if (/JWT/i.test(error.message || '') || error.code === '42501') {
    return 'Supabase rejected this session as expired, so the change was not stored.'
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(error.message || '')) {
    return 'Could not reach Supabase. Check your internet connection and try again.'
  }
  if (/payload too large|413|exceeds the maximum/i.test(error.message || '')) {
    return 'The content is too large to save. Remove a photo or a long code listing.'
  }
  return error.message || 'Supabase reported an error.'
}
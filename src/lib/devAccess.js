/**
 * Developer access requests.
 *
 * This is the replacement entry point for Developer Mode. It reuses the
 * architecture that is already in place rather than introducing a second
 * authentication system:
 *
 *   - Secrets stay server-side. An OTP and an access PIN are hashed with
 *     crypt() in Postgres exactly the way admin_pin already is, and are never
 *     stored in plaintext, never returned by any function the browser can call,
 *     and never present in this file.
 *   - Authorisation still runs through Row Level Security. Reading the request
 *     list and deciding a request require is_admin(), the same check the
 *     content table already uses.
 *   - Writes to content are unchanged. Unlocking the interface never grants the
 *     ability to save; that still needs a signed-in administrator session.
 *
 * The only genuinely new server-side actor is an Edge Function, because Postgres
 * cannot send email. It holds the mail provider key and, on approval, is the
 * only place the generated PIN ever exists in plaintext - it is emailed and
 * then discarded, so it never passes through a browser.
 *
 * Nothing here runs unless Supabase is configured, so an unconfigured deployment
 * degrades to "cannot request access" rather than crashing.
 */

import { describeSupabaseError, isSupabaseConfigured, supabase } from './supabase.js'

/** Edge Function that generates and mails the OTP and the approved PIN. */
const FUNCTION_NAME = 'dev-access'

/**
 * Where the flow got to. Holds only identifiers, never a secret: the OTP
 * arrives by email and the PIN is not known until it is mailed, so nothing
 * stored here could unlock Developer Mode.
 */
const STORE_KEY = 'mbu-dslab.devaccess.v1'

/** True when the app can reach Supabase at all. */
export const devAccessReady = isSupabaseConfigured

/* ------------------------------------------------------------------ progress */

function readProgress() {
  try {
    const raw = window.localStorage.getItem(STORE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeProgress(value) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(value))
  } catch {
    /* a convenience only - losing it means restarting the request */
  }
}

/** The request this browser last started, so a refresh does not lose the flow. */
export function loadAccessProgress() {
  if (!devAccessReady) return null
  return readProgress()
}

/** Forgets the in-progress request, e.g. after it was rejected. */
export function clearAccessProgress() {
  try {
    window.localStorage.removeItem(STORE_KEY)
  } catch {
    /* nothing to do */
  }
}

/* --------------------------------------------------------------------- utils */

/** Masks an address so a status card never prints a full inbox. */
export function maskEmail(email) {
  const value = String(email ?? '').trim()
  const at = value.indexOf('@')
  if (at < 1) return value

  const name = value.slice(0, at)
  const domain = value.slice(at)
  const head = name.slice(0, 1)
  return `${head}${'*'.repeat(Math.max(2, name.length - 1))}${domain}`
}

/** Hides all but the last two characters, for showing a PIN after entry. */
export function maskPin(pin) {
  const value = String(pin ?? '')
  if (value.length <= 2) return '•'.repeat(value.length)
  return `${'•'.repeat(value.length - 2)}${value.slice(-2)}`
}

/**
 * Turns an RPC or Edge Function failure into something a person can act on.
 * The rate-limit wording is deliberately identical to the message the existing
 * admin_pin path uses, so the two gates feel like one system.
 */
function describeAccessError(error) {
  const message = error?.message || String(error || '')

  if (/rate limit|too many|429|throttl/i.test(message)) {
    return 'Too many attempts. Wait a minute and try again.'
  }
  if (/expired/i.test(message)) {
    return 'That code has expired. Request a new one.'
  }
  if (/already (used|redeemed|consumed)/i.test(message)) {
    return 'That PIN has already been used. Request access again.'
  }
  if (/rejected/i.test(message)) {
    return 'That request was rejected by the administrator.'
  }
  if (/pending/i.test(message)) {
    return 'Waiting for the administrator to approve this request.'
  }
  if (/invalid|incorrect|does not match|no match/i.test(message)) {
    return 'That code is not correct.'
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) {
    return 'Could not reach the server. Check your connection and try again.'
  }
  return describeSupabaseError(error)
}

/**
 * Reads the real reason out of an Edge Function failure.
 *
 * When an Edge Function answers with a non-2xx status, supabase-js throws a
 * FunctionsHttpError whose message is the fixed string
 * "Edge Function returned a non-2xx status code" and whose `context` is the
 * untouched Response object - the body was never read. Passing only that
 * message on is what hid the server's actual complaint, so the real body is
 * read here and surfaced instead.
 *
 * Never throws: a body that has already been consumed, or that is not JSON,
 * falls back to the status code alone.
 */
async function readFunctionError(error) {
  const context = error?.context
  const status = typeof context?.status === 'number' ? context.status : null

  /* context is the raw Response, so its body still has to be read. */
  if (context && typeof context.text === 'function') {
    try {
      const raw = await context.text()
      if (raw) {
        try {
          const parsed = JSON.parse(raw)
          const message = parsed?.message ?? parsed?.error
          if (message) return { status, message: String(message) }
        } catch {
          /* not JSON - fall back to the raw text */
        }
        return { status, message: raw.slice(0, 300) }
      }
    } catch {
      /* body already consumed */
    }
  }

  /* Some paths hand back an already-parsed object rather than a Response. */
  if (context && typeof context === 'object' && !Array.isArray(context)) {
    const message = context.message ?? context.error
    if (typeof message === 'string') return { status, message }
  }

  if (error?.message && !/non-2xx status code/i.test(error.message)) {
    return { status, message: error.message }
  }

  return {
    status,
    message: status
      ? `The server returned an error (HTTP ${status}).`
      : 'The server refused the request.',
  }
}

/* ------------------------------------------------------------- edge function */

/**
 * Calls the Edge Function that owns email delivery.
 *
 * The mail provider key never reaches the browser - it is a Supabase secret
 * read inside the function. For the approve/reject actions the function also
 * verifies the caller is an administrator, so the generated PIN is never handed
 * to a client.
 */
async function callFunction(action, payload = {}) {
  if (!devAccessReady) {
    return { ok: false, message: 'Supabase is not configured, so access requests are unavailable.' }
  }

  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: { action, ...payload },
  })

  if (error) {
    /*
     * The function's own message is shown rather than the SDK's generic one,
     * so a rejected sender or a missing secret says so instead of leaving the
     * developer guessing.
     */
    const { status, message } = await readFunctionError(error)
    return { ok: false, message, status }
  }

  const result = data ?? {}
  if (result.ok === false) {
    return { ok: false, message: result.message || 'The server refused the request.' }
  }

  return { ok: true, ...result }
}

/* ---------------------------------------------------------------------- rpcs */

async function callRpc(name, args) {
  if (!devAccessReady) {
    return { ok: false, message: 'Supabase is not configured, so access requests are unavailable.' }
  }

  const { data, error } = await supabase.rpc(name, args)
  if (error) return { ok: false, message: describeAccessError(error) }

  const result = data ?? {}
  if (result.ok === false) {
    return { ok: false, message: result.message || 'The server refused the request.' }
  }

  return { ok: true, ...result }
}

/* -------------------------------------------------------------- public steps */

/**
 * Step 1. Emails a one-time code to an address.
 *
 * Returns an opaque otp_id. The code itself exists only in the delivered email,
 * so this response - and the browser - never holds it.
 */
export async function requestOtp(email) {
  const address = String(email ?? '').trim().toLowerCase()

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return { ok: false, message: 'Enter a valid email address.' }
  }

  const result = await callFunction('send-otp', { email: address })
  if (!result.ok) return result

  writeProgress({
    email: address,
    otpId: result.otp_id ?? null,
    requestId: null,
    status: 'otp',
  })

  return { ok: true, otpId: result.otp_id ?? null, masked: maskEmail(address) }
}

/**
 * Step 2. Checks the code and, only if it matches, raises the access request.
 *
 * A request is never created before the address has been proven, so the admin
 * queue cannot be filled with unverified addresses.
 */
export async function confirmOtp(otpId, code, email) {
  const value = String(code ?? '').replace(/\D/g, '')

  if (value.length !== 6) {
    return { ok: false, message: 'Enter the six-digit code from the email.' }
  }

  const result = await callRpc('verify_dev_otp', {
    p_otp_id: otpId,
    p_code: value,
    p_email: String(email ?? '').trim().toLowerCase(),
  })
  if (!result.ok) return result

  writeProgress({
    email: result.email ?? email,
    otpId,
    requestId: result.request_id ?? null,
    status: result.status ?? 'pending',
  })

  return { ok: true, requestId: result.request_id ?? null, status: result.status ?? 'pending' }
}

/** Reads the current status of a request without revealing anything else. */
export async function readRequestStatus(requestId) {
  const result = await callRpc('request_status', { p_request_id: requestId })
  if (!result.ok) return result

  return {
    ok: true,
    status: result.status ?? 'pending',
    hasPin: Boolean(result.has_pin),
    pinExpiresAt: result.pin_expires_at ?? null,
  }
}

/**
 * Step 4. Exchanges an approved PIN for Developer Mode.
 *
 * Verified in Postgres against a bcrypt hash. A PIN that is wrong, expired,
 * belonging to a rejected request, or already redeemed is refused there - the
 * browser has no way to override any of those.
 */
export async function redeemAccessPin(requestId, pin) {
  const value = String(pin ?? '').trim()
  if (!value) return { ok: false, message: 'Enter the PIN from your email.' }

  const result = await callRpc('redeem_dev_pin', {
    p_request_id: requestId,
    p_pin: value,
  })
  if (!result.ok) return result

  return { ok: true }
}

/* ------------------------------------------------------------ admin actions */

/** Lists access requests. Refused by RLS unless the caller is an administrator. */
export async function listAccessRequests() {
  const result = await callRpc('list_dev_access_requests', {})
  if (!result.ok) return result

  return { ok: true, requests: result.requests ?? [] }
}

/**
 * Approves a request.
 *
 * Routed through the Edge Function rather than called directly so the generated
 * PIN is created, emailed and discarded server-side. It is never returned to the
 * browser, which is what keeps requirement "do not expose the PIN" true by
 * construction rather than by convention.
 */
export async function approveAccessRequest(requestId) {
  return callFunction('approve', { request_id: requestId })
}

/** Rejects a request. */
export async function rejectAccessRequest(requestId) {
  return callFunction('reject', { request_id: requestId })
}

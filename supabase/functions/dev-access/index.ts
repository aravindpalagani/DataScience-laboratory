/**
 * Developer Mode access - Edge Function.
 *
 * Postgres cannot send email, so this function exists for two jobs only:
 *
 *   1. send-otp  - generates a one-time code, has Postgres store only its
 *                  hash, and emails the plaintext.
 *   2. approve   - has Postgres mint a PIN, emails it, and discards it. The
 *                  plaintext PIN is returned by approve_dev_request() to THIS
 *                  function and goes no further, so no browser ever receives
 *                  it and no function the browser can call returns one.
 *
 * Everything a visitor needs afterwards goes through plain RPCs in the
 * migration, not through here.
 *
 * Required secrets (supabase secrets set --name ...):
 *   RESEND_API_KEY   from resend.com - sends both emails
 *   MAIL_FROM        the verified sender, e.g. "MBU Lab <lab@example.com>"
 *
 * The service role key is provided automatically to Edge Functions. It is
 * never sent to a browser and never appears in this file.
 */

// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const MAIL_FROM = Deno.env.get('MAIL_FROM') || 'MBU Data Science Laboratory <onboarding@resend.dev>'

const RESEND_ENDPOINT = 'https://api.resend.com/emails'

const CORES = 'https://your-project.supabase.co'

/*
 * Temporary observability. Supabase showed only "booted" / "shutdown" for a
 * failure that was in fact a handled 502, which made the cause invisible.
 *
 * These lines carry the action, the HTTP status and a message. They never
 * carry the one-time code, an access PIN, a password or any secret: every
 * string that reaches a log passes through redact() first.
 */
function log(event, fields = {}) {
  console.error(JSON.stringify({ event, ...fields }))
}

/** Removes any known secret from a string before it is logged or returned. */
function redact(value) {
  let out = value === undefined || value === null ? '' : String(value)
  for (const secret of [RESEND_API_KEY, SERVICE_ROLE]) {
    if (secret && secret.length > 8) out = out.split(secret).join('[redacted]')
  }
  /* Belt and braces: never let a bearer token or a key-shaped blob through. */
  out = out.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
  out = out.replace(/\b(?:re|whsec)_[A-Za-z0-9_]{8,}\b/g, '[redacted]')
  return out
}

/** Safe one-line form of an unknown thrown value. */
function safeText(cause) {
  if (!cause) return 'unknown'
  const text = cause instanceof Error ? cause.message : String(cause)
  return redact(text).slice(0, 300)
}

/**
 * Reports which secrets are present, by name only.
 *
 * Booleans only. A missing secret is the most likely cause of a mail failure
 * and it was previously invisible, because a missing secret produces no error
 * anywhere.
 */
function secretPresence() {
  return {
    SUPABASE_URL: Boolean(SUPABASE_URL),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(SERVICE_ROLE),
    RESEND_API_KEY: Boolean(RESEND_API_KEY),
    MAIL_FROM: Boolean(Deno.env.get('MAIL_FROM')),
  }
}

/** Six digits: short enough to read off an email, random enough at this rate. */
function sixDigitCode() {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000
  return String(value).padStart(6, '0')
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      /*
       * x-application-name is sent by the shared Supabase client in
       * src/lib/supabase.js, so it rides along on function calls too. Without
       * it listed here the browser rejects the preflight before the request is
       * ever made, which surfaced as:
       *
       *   Request header field x-application-name is not allowed by
       *   Access-Control-Allow-Headers in preflight response
       *
       * The headers the Supabase SDK itself requires are kept exactly as they
       * were; this only adds the one the client also sends.
       */
      'Access-Control-Allow-Headers':
        'authorization, x-client-info, apikey, content-type, x-application-name',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    },
  })
}

/**
 * Sends one message. Returns ok:false rather than throwing so the caller can
 * report a mail failure without the function dying mid-request.
 */
async function sendMail({ to, subject, text, html }) {
  if (!RESEND_API_KEY) {
    log('send-otp:resend-missing-key', { status: null })
    return {
      ok: false,
      status: null,
      error:
        'The mail provider key is not configured on this function. ' +
        'Set it with: supabase secrets set RESEND_API_KEY=<your Resend key>',
    }
  }

  /*
   * The provider's own complaint is the most useful thing we can report - an
   * unverified or malformed sender, a suppressed recipient, a quota problem.
   * Previously only a generic 502 came back, so none of it was visible.
   */
  let response
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text, html }),
    })
  } catch (cause) {
    /* Network-level failure: DNS, TLS, or blocked egress from the runtime. */
    const detail = safeText(cause)
    log('send-otp:resend-network-error', { status: null, message: detail })
    return {
      ok: false,
      status: null,
      error: `Could not reach the mail provider: ${detail}`,
    }
  }

  if (!response.ok) {
    let detail = ''
    try {
      detail = await response.text()
    } catch {
      detail = '(empty response body)'
    }
    const safe = redact(detail).slice(0, 300)
    log('send-otp:resend-rejected', { status: response.status, message: safe })
    return {
      ok: false,
      status: response.status,
      error: `Mail provider refused the message (HTTP ${response.status}): ${safe}`,
    }
  }

  log('send-otp:resend-accepted', { status: response.status })
  return { ok: true, status: response.status }
}

const shell = (title, body, action) => `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937">
  <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
    <div style="background:#071228;padding:20px 24px">
      <span style="color:#ffcd0d;font-weight:700;font-size:15px;letter-spacing:.02em">MBU</span>
      <span style="color:#fff;font-weight:600;font-size:15px;margin-left:8px">Data Science Laboratory</span>
    </div>
    <div style="padding:24px">
      <h1 style="margin:0 0 12px;font-size:19px">${title}</h1>
      <div style="font-size:15px;line-height:1.6">${body}</div>
      ${action ? `<div style="margin-top:20px"><a href="${action}" style="display:inline-block;background:#d11a22;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:11px 20px;border-radius:8px">Open the site</a></div>` : ''}
    </div>
    <div style="padding:16px 24px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280">
      If you did not request this, ignore this message. No action has been taken.
    </div>
  </div>
</body></html>`

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return json({ ok: true })

  if (!SUPABASE_URL || !SERVICE_ROLE) {
    return json({ ok: false, message: 'The function is missing its Supabase credentials.' }, 500)
  }

  // The service role is used for the two privileged actions only. Everything
  // else is deliberately done with the caller's own token, so a browser can
  // never reach store_dev_otp or approve_dev_request.
  const caller = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY') || '', {
    global: { headers: { Authorization: request.headers.get('Authorization') || '' } },
  })
  const service = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  let payload = {}
  try {
    payload = await request.json()
  } catch {
    return json({ ok: false, message: 'Expected a JSON body.' }, 400)
  }

  const action = payload.action
  const email = String(payload.email || '').trim().toLowerCase()

  /* ------------------------------------------------------------ send an OTP */
  if (action === 'send-otp') {
    log('send-otp:received', { secrets: secretPresence() })

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      log('send-otp:invalid-email', { status: 400 })
      return json({ ok: false, message: 'Enter a valid email address.' }, 400)
    }

    const code = sixDigitCode()

    /*
     * Postgres hashes the code. If this call fails we stop, because a code
     * nobody can verify is worse than no code at all.
     *
     * store_dev_otp is the custom RPC, not any Supabase Auth email flow: the
     * code is stored as a crypt() hash and verified later by verify_dev_otp.
     */
    const { data: stored, error: storeError } = await service.rpc('store_dev_otp', {
      p_email: email,
      p_code: code,
      p_ttl_minutes: 10,
    })

    if (storeError) {
      /*
       * A raised error here is a real database failure, not the rate limit:
       * store_dev_otp returns {ok:false} for a refused limit rather than
       * raising, precisely so the counter is not rolled back.
       *
       * The previous wording ("Could not start the sign-in. Try again
       * shortly.") hid the actual failure completely, so the database's own
       * message is now surfaced, redacted and truncated.
       */
      const detail = redact(storeError.message ?? 'unknown error').slice(0, 300)
      const isRateLimit = /rate limit|too many/i.test(detail)

      if (isRateLimit) {
        log('send-otp:store-rate-limited', { status: 429, message: detail })
        return json(
          { ok: false, message: 'Too many codes requested for this address. Try again later.' },
          429,
        )
      }

      log('send-otp:store-failed', { status: 500, message: detail })
      return json(
        { ok: false, message: `Could not store OTP: ${detail}`, detail, provider: 'postgres' },
        500,
      )
    }

    /*
     * store_dev_otp reports a refused rate limit by returning {ok:false} rather
     * than raising, because a raised exception would roll the counter back and
     * the limit would never take effect. The refusal therefore has to be read
     * from the result, not from the error.
     */
    if (stored?.ok === false) {
      log('send-otp:store-refused', { status: 429, message: stored?.message ?? '' })
      return json(
        { ok: false, message: 'Too many codes requested for this address. Try again later.' },
        429,
      )
    }

    log('send-otp:code-stored', { status: 200 })

    const mail = await sendMail({
      to: email,
      subject: 'Your MBU Data Science Laboratory sign-in code',
      text: `Your one-time code is ${code}\n\nIt expires in 10 minutes.\n\nIf you did not request this, ignore this email.`,
      html: shell(
        'Your one-time code',
        `<p>Use this code to prove you control this address:</p>
         <p style="font-size:32px;font-weight:700;letter-spacing:.28em;margin:18px 0">${code}</p>
         <p style="color:#6b7280;font-size:14px">It expires in 10 minutes and can be used once.</p>`,
        CORES,
      ),
    })

    if (!mail.ok) {
      /*
       * The provider's real complaint is passed to the browser so an
       * unverified sender or a bad address can be fixed from the UI, instead of
       * the generic "could not be emailed" this used to return.
       */
      return json({ ok: false, message: mail.error, provider: 'resend' }, 502)
    }

    // The code itself is never in this response.
    log('send-otp:complete', { status: 200 })
    return json({ ok: true, otp_id: stored?.otp_id ?? null })
  }

  /* -------------------------------------------------- approve or reject */
  if (action === 'approve' || action === 'reject') {
    const requestId = String(payload.request_id || '')
    if (!requestId) return json({ ok: false, message: 'Missing request id.' }, 400)

    /*
     * Decide who is calling. The request must carry a real session, and the
     * database must agree that session is an administrator. Both checks are
     * needed: the JWT alone would be enough for anyone with an account.
     */
    const { data: sessionData } = await caller.auth.getUser()
    const user = sessionData?.user

    if (!user?.email) {
      return json({ ok: false, message: 'Sign in as the administrator first.' }, 401)
    }

    const { data: isAdmin, error: adminError } = await caller.rpc('is_admin')

    if (adminError || !isAdmin) {
      return json({ ok: false, message: 'That account is not an administrator.' }, 403)
    }

    if (action === 'reject') {
      const { error } = await service.rpc('reject_dev_request', {
        p_request_id: requestId,
        p_decided_by: user.email,
      })
      if (error) {
        return json({ ok: false, message: /no such request/i.test(error.message)
          ? 'That request no longer exists.'
          : 'The request could not be rejected.' }, 400)
      }
      return json({ ok: true })
    }

    const { data: approved, error } = await service.rpc('approve_dev_request', {
      p_request_id: requestId,
      p_decided_by: user.email,
    })

    if (error) {
      return json({ ok: false, message: /already/i.test(error.message)
        ? 'That request has already been decided.'
        : 'The request could not be approved.' }, 400)
    }

    /*
     * approved.pin exists in plaintext for exactly this moment. It is emailed
     * and then dropped. It is not logged, not returned to the caller, and not
     * stored anywhere readable.
     */
    const mail = await sendMail({
      to: approved.email,
      subject: 'Your MBU Data Science Laboratory PIN',
      text: `Developer Mode has been approved for ${approved.email}.\n\nYour PIN is ${approved.pin}\n\nIt expires on ${new Date(approved.expires_at).toUTCString()} and can be used once.\n\nEnter it in the Developer Mode card to unlock editing.`,
      html: shell(
        'Developer Mode approved',
        `<p>Your request to edit the laboratory portal has been approved.</p>
         <p style="font-size:32px;font-weight:700;letter-spacing:.14em;margin:18px 0">${approved.pin}</p>
         <p style="color:#6b7280;font-size:14px">Enter this in the Developer Mode card on the site. It expires ${new Date(approved.expires_at).toUTCString()} and can be used once.</p>`,
        CORES,
      ),
    })

    if (!mail.ok) {
      return json(
        { ok: false, message: 'Approved, but the PIN could not be emailed. Reject and re-approve to retry.' },
        502,
      )
    }

    return json({ ok: true, emailed: approved.email })
  }

  return json({ ok: false, message: 'Unknown action.' }, 400)
})
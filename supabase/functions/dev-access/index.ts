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

const CORES = 'https://your-project.supabase.co'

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
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
    return { ok: false, error: 'RESEND_API_KEY is not configured on the function.' }
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text, html }),
  })

  if (!response.ok) {
    const detail = await response.text()
    return { ok: false, error: `Mail provider refused the message: ${detail.slice(0, 200)}` }
  }

  return { ok: true }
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ ok: false, message: 'Enter a valid email address.' }, 400)
    }

    const code = sixDigitCode()

    /*
     * Postgres hashes the code. If this call fails we stop, because a code
     * nobody can verify is worse than no code at all.
     */
    const { data: stored, error: storeError } = await service.rpc('store_dev_otp', {
      p_email: email,
      p_code: code,
      p_ttl_minutes: 10,
    })

    if (storeError) {
      return json(
        { ok: false, message: /rate limit|too many/i.test(storeError.message)
            ? 'Too many codes requested for this address. Try again later.'
            : 'Could not start the sign-in. Try again shortly.' },
        429,
      )
    }

    /*
     * store_dev_otp reports a refused rate limit by returning {ok:false} rather
     * than raising, because a raised exception would roll the counter back and
     * the limit would never take effect. The refusal therefore has to be read
     * from the result, not from the error.
     */
    if (stored?.ok === false) {
      return json(
        { ok: false, message: 'Too many codes requested for this address. Try again later.' },
        429,
      )
    }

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
      return json({ ok: false, message: 'The code could not be emailed. Try again shortly.' }, 502)
    }

    // The code itself is never in this response.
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
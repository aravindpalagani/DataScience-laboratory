/**
 * Hackathon registration.
 *
 *   POST /api/hackathon-registration   public registration form
 *   GET  /api/hackathon-registration   private list, local development only
 *
 * Registrations are personal data and therefore do not live inside the public
 * site_content document. They are written to their own table with the server's
 * service-role key, and that table has RLS enabled with no anonymous policy. The
 * browser can submit a registration and can never read one back from Supabase.
 *
 * Developer Mode has no sign-in by design, so a browser request cannot prove it is
 * an organiser. The GET route therefore returns records only on the local
 * development server. In production, export them with the server-side script or
 * the Supabase dashboard; they are never exposed by the deployed site.
 */

import { createHash } from 'node:crypto'

const TABLE = 'hackathon_registrations'
const CONTENT_TABLE = 'site_content'
const CONTENT_ROW_ID = 'main'

const clean = (value) => String(value ?? '').trim()

/**
 * Registration records contain personal data.
 *
 * Developer Mode is intentionally open, so there is no authenticated session to
 * attach to a browser request. Returning the table to an unauthenticated page
 * would publish every team leader's email and phone number. The list is therefore
 * available only while running the local development server; production reads go
 * through the server-side export script or the Supabase dashboard.
 */
function canListRegistrations(env = {}) {
  return env.NODE_ENV !== 'production'
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
}

function normaliseMembers(value) {
  if (Array.isArray(value)) return value.map(clean).filter(Boolean).slice(0, 12)
  return clean(value)
    .split(/\n|,/)
    .map(clean)
    .filter(Boolean)
    .slice(0, 12)
}

/**
 * Builds the handler with injectable fetch/clock so it can be exercised without
 * a network. The body shape is the same in Vercel and in the Vite dev server.
 */
export function createHackathonRegistrationHandler({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  remoteAddress = (req) =>
    req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown',
} = {}) {
  const attempts = new Map()
  const WINDOW_MS = 60 * 60 * 1000
  const MAX_PER_WINDOW = 8

  function rateLimited(ip) {
    const at = now()
    const recent = (attempts.get(ip) || []).filter((time) => at - time < WINDOW_MS)
    recent.push(at)
    attempts.set(ip, recent)
    if (attempts.size > 3000) attempts.clear()
    return recent.length > MAX_PER_WINDOW
  }

  function headers(serviceKey, extra = {}) {
    return {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      ...extra,
    }
  }

  async function readHackathon({ projectUrl, serviceKey, hackathonId }) {
    const endpoint =
      `${projectUrl.replace(/\/+$/, '')}/rest/v1/${CONTENT_TABLE}` +
      `?id=eq.${encodeURIComponent(CONTENT_ROW_ID)}&select=data`
    const response = await fetchImpl(endpoint, { headers: headers(serviceKey) })
    if (!response.ok) return { error: 'The event could not be checked right now.' }
    const rows = await response.json().catch(() => null)
    const document = rows?.[0]?.data
    const hackathon = Array.isArray(document?.hackathons)
      ? document.hackathons.find((entry) => entry?.id === hackathonId)
      : null
    if (!hackathon) return { error: 'That hackathon does not exist.' }
    if (!hackathon.published) return { error: 'That hackathon is not open for registration.' }
    if (hackathon.registrationEnabled === false) {
      return { error: 'Registration is closed for this hackathon.' }
    }
    if (hackathon.phase === 'completed') {
      return { error: 'That hackathon has already finished.' }
    }
    if (hackathon.registrationDeadline) {
      const end = new Date(`${hackathon.registrationDeadline}T23:59:59`)
      if (Number.isFinite(end.getTime()) && end.getTime() < now()) {
        return { error: 'The registration deadline has passed.' }
      }
    }
    return { hackathon }
  }

  async function list(req, env) {
    if (!canListRegistrations(env)) {
      return {
        status: 403,
        body: {
          error: 'registrations_private',
          message:
            'Registration details are private. Run the server-side export script or open the table in Supabase.',
        },
      }
    }

    const projectUrl = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
    if (!projectUrl || !serviceKey) {
      return {
        status: 503,
        body: { error: 'not_configured', message: 'Supabase is not configured on the server.' },
      }
    }

    const url = new URL(req.url || '/', 'http://localhost')
    const hackathonId = clean(url.searchParams.get('hackathon_id'))
    const filter = hackathonId ? `&hackathon_id=eq.${encodeURIComponent(hackathonId)}` : ''
    const endpoint =
      `${projectUrl.replace(/\/+$/, '')}/rest/v1/${TABLE}` +
      `?select=id,hackathon_id,hackathon_title,team_name,leader_name,email,phone,college,members,problem_statement,created_at` +
      `${filter}&order=created_at.desc&limit=500`

    const response = await fetchImpl(endpoint, { headers: headers(serviceKey) })
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      return {
        status: response.status === 404 ? 503 : 502,
        body: {
          error: 'registrations_unavailable',
          message: /relation .* does not exist|42P01/i.test(text)
            ? 'The registrations table has not been created. Run the platform migration first.'
            : 'Registrations could not be read right now.',
        },
      }
    }

    const registrations = await response.json().catch(() => [])
    return { status: 200, body: { ok: true, registrations } }
  }

  async function register(req, env) {
    const projectUrl = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
    if (!projectUrl || !serviceKey) {
      return {
        status: 503,
        body: {
          error: 'not_configured',
          message:
            'Registration is not connected yet. The deployed server is missing its Supabase configuration.',
        },
      }
    }

    const ip = remoteAddress(req)
    if (rateLimited(ip)) {
      return {
        status: 429,
        body: { error: 'too_many_requests', message: 'Too many registrations. Try again later.' },
      }
    }

    let body
    try {
      body = JSON.parse(req.bodyText || '{}')
    } catch {
      return { status: 400, body: { error: 'invalid_json', message: 'The form could not be read.' } }
    }

    const hackathonId = clean(body.hackathonId)
    const teamName = clean(body.teamName)
    const leaderName = clean(body.leaderName)
    const email = clean(body.email).toLowerCase()
    const phone = clean(body.phone)
    const college = clean(body.college)
    const problemStatement = clean(body.problemStatement)
    const members = normaliseMembers(body.members)

    if (!hackathonId) {
      return { status: 400, body: { error: 'missing_hackathon', message: 'Choose a hackathon.' } }
    }
    if (teamName.length < 2 || teamName.length > 80) {
      return { status: 400, body: { error: 'invalid_team', message: 'Enter a team name (2-80 characters).' } }
    }
    if (leaderName.length < 2 || leaderName.length > 80) {
      return { status: 400, body: { error: 'invalid_name', message: 'Enter the team leader’s name.' } }
    }
    if (!validEmail(email) || email.length > 160) {
      return { status: 400, body: { error: 'invalid_email', message: 'Enter a valid email address.' } }
    }
    if (phone.replace(/\D/g, '').length < 7 || phone.length > 30) {
      return { status: 400, body: { error: 'invalid_phone', message: 'Enter a contact phone number.' } }
    }
    if (college.length < 2 || college.length > 140) {
      return { status: 400, body: { error: 'invalid_college', message: 'Enter your college or university.' } }
    }
    if (body.consent !== true) {
      return {
        status: 400,
        body: { error: 'consent_required', message: 'Confirm that the team may be contacted about this event.' },
      }
    }

    let event
    try {
      event = await readHackathon({ projectUrl, serviceKey, hackathonId })
    } catch (error) {
      return {
        status: 502,
        body: { error: 'upstream_unreachable', message: `The event could not be checked: ${error.message}` },
      }
    }
    if (event.error) {
      return { status: 400, body: { error: 'registration_closed', message: event.error } }
    }

    const row = {
      hackathon_id: hackathonId,
      hackathon_title: clean(event.hackathon.title),
      team_name: teamName,
      leader_name: leaderName,
      email,
      phone,
      college,
      members,
      problem_statement: problemStatement.slice(0, 240),
    }

    const endpoint = `${projectUrl.replace(/\/+$/, '')}/rest/v1/${TABLE}?on_conflict=hackathon_id,email`
    let response
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: headers(serviceKey, {
          'content-type': 'application/json',
          /*
           * `return=representation` makes a duplicate visible: the conflict is
           * ignored, and PostgREST answers with an empty array instead of the
           * inserted row. With `return=minimal` a duplicate would look exactly
           * like a new registration and be reported as one.
           */
          prefer: 'resolution=ignore-duplicates,return=representation',
        }),
        body: JSON.stringify([row]),
      })
    } catch (error) {
      return {
        status: 502,
        body: { error: 'upstream_unreachable', message: `Registration could not be saved: ${error.message}` },
      }
    }

    if (response.ok) {
      const inserted = await response.json().catch(() => [])
      if (Array.isArray(inserted) && inserted.length === 0) {
        return {
          status: 409,
          body: {
            error: 'already_registered',
            message: 'This email has already registered a team for this hackathon.',
          },
        }
      }
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      if (/42P01|relation .* does not exist/i.test(text)) {
        return {
          status: 503,
          body: {
            error: 'registration_table_missing',
            message: 'Registration is not set up yet. Run supabase/migrations/003_platform.sql.',
          },
        }
      }
      if (response.status === 409) {
        return {
          status: 409,
          body: {
            error: 'already_registered',
            message: 'This email has already registered a team for this hackathon.',
          },
        }
      }
      return {
        status: 502,
        body: {
          error: 'registration_failed',
          message: 'Registration could not be saved. Please try again.',
        },
      }
    }

    return {
      status: 201,
      body: {
        ok: true,
        reference: createHash('sha256')
          .update(`${hackathonId}:${email}:${now()}`)
          .digest('hex')
          .slice(0, 10)
          .toUpperCase(),
        message: 'Registration received. The organisers will contact the team leader.',
      },
    }
  }

  return async function handleHackathonRegistration(req) {
    const env = req.env || {}
    try {
      if (req.method === 'GET') return await list(req, env)
      if (req.method === 'POST') return await register(req, env)
      return { status: 405, body: { error: 'method_not_allowed', message: 'Use GET or POST.' } }
    } catch (error) {
      return {
        status: 502,
        body: {
          error: 'upstream_unreachable',
          message: `The registration service could not be reached: ${error.message}`,
        },
      }
    }
  }
}

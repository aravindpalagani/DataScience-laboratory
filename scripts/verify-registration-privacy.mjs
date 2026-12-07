/**
 * Server-side checks for the two privacy claims around hackathon registrations:
 *
 *   1. A deployed server never lists registration records to a browser.
 *   2. The public form still validates and reaches the private table through the
 *      service-role request, without exposing the key to the client.
 *
 * It uses an injected fetch, so it touches no live Supabase project and cannot
 * read or write a real record. Run:
 *
 *   node scripts/verify-registration-privacy.mjs
 */

import { readFileSync } from 'node:fs'
import { createHackathonRegistrationHandler } from '../server/hackathonRegistration.js'

const checks = []
function check(name, condition, detail = '') {
  checks.push(Boolean(condition))
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const serviceKey = 'sb_secret_test-only'
const projectUrl = 'https://example.supabase.co'

/* 1. Production GET is refused before any network call. */
{
  let called = false
  const handler = createHackathonRegistrationHandler({
    fetchImpl: async () => {
      called = true
      throw new Error('network must not be reached')
    },
  })
  const result = await handler({
    method: 'GET',
    headers: {},
    env: {
      NODE_ENV: 'production',
      SUPABASE_URL: projectUrl,
      SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    },
  })
  check('deployed GET is refused', result.status === 403, `got ${result.status}`)
  check('deployed GET does not query Supabase', called === false)
  check(
    'refusal names the private policy',
    result.body?.error === 'registrations_private',
    result.body?.error || 'no error code',
  )
}

/* 2. Local GET without Supabase reports configuration honestly. */
{
  const handler = createHackathonRegistrationHandler({ fetchImpl: async () => {
    throw new Error('network must not be reached')
  } })
  const result = await handler({ method: 'GET', headers: {}, env: { NODE_ENV: 'development' } })
  check('unconfigured local GET says not configured', result.status === 503, `got ${result.status}`)
  check('unconfigured local GET does not pretend to have rows', result.body?.error === 'not_configured')
}

/* 3. Local GET with a configured server reads through the service-role header. */
{
  let seen = null
  const handler = createHackathonRegistrationHandler({
    fetchImpl: async (url, options) => {
      seen = { url: String(url), options }
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            id: 'r1',
            hackathon_id: 'event-1',
            hackathon_title: 'Test event',
            team_name: 'Team One',
            leader_name: 'Leader',
            email: 'leader@example.edu',
            phone: '',
            college: 'MBU',
            members: [],
            problem_statement: '',
            status: 'received',
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      }
    },
  })
  const result = await handler({
    method: 'GET',
    headers: {},
    env: {
      NODE_ENV: 'development',
      SUPABASE_URL: projectUrl,
      SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    },
  })
  const auth = seen?.options?.headers?.authorization || ''
  check('local GET returns rows', result.status === 200 && result.body?.ok === true)
  check('server uses the service-role header', auth === `Bearer ${serviceKey}`)
  check(
    'public response contains no service key',
    !JSON.stringify(result.body).includes(serviceKey),
  )
}

/* 4. Static check: no runtime module still imports or names the retired PIN gate. */
{
  const files = [
    'src/store/ContentContext.jsx',
    'src/store/remoteStore.js',
    'src/lib/assets.js',
    'src/pages/DeveloperModePage.jsx',
    'src/components/dev/EditToolbar.jsx',
    'server/contentWrite.js',
    'server/assetUpload.js',
    'server/hackathonRegistration.js',
    'vite.config.js',
    '.env.example',
    '.env.local.example',
  ]
  const forbidden = [
    /DEV_PIN\s*=/,
    /DEV_ACCESS_SECRET\s*=/,
    /x-dev-token/,
    /server\/devAccess\.js/,
    /from\s+['"].*devAccess\.js['"]/,
  ]
  const hits = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const pattern of forbidden) {
      if (pattern.test(text)) hits.push(`${file}: ${pattern}`)
    }
  }
  check('no runtime PIN gate or env variable remains', hits.length === 0, hits.join('; '))
}

const failures = checks.filter((value) => !value).length
console.log(`\n${checks.length - failures}/${checks.length} checks passed`)
if (failures) process.exitCode = 1

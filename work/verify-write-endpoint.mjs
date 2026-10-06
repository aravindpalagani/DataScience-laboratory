import { createContentWriteHandler } from '../server/contentWrite.js'

const doc = { version: 1, site: { universityName: 'MBU' }, students: [{ id: 's1' }], experiments: [{ id: 'e1' }] }
let pass = 0, fail = 0
const check = (n, ok, d) => { ok ? (pass++, console.log(`  [PASS] ${n}`)) : (fail++, console.log(`  [FAIL] ${n}${d ? ' - ' + d : ''}`)) }

const env = { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'secret-key-value' }

/* --- happy path: the service key is used, RLS is bypassed server-side --- */
{
  const calls = []
  const handle = createContentWriteHandler({
    fetchImpl: async (url, init) => {
      calls.push({ url, init })
      return new Response(JSON.stringify([{ id: 'main' }]), { status: 201 })
    },
  })
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
  check('a valid document is accepted', r.status === 200 && r.body.ok === true, JSON.stringify(r.body))
  check('it goes to the site_content row', calls[0].url === 'https://project.supabase.co/rest/v1/site_content?on_conflict=id', calls[0].url)
  check('the service key is sent as the bearer', calls[0].init.headers.authorization === 'Bearer secret-key-value')
  const sent = JSON.parse(calls[0].init.body)
  check('the document is what was stored', sent.data.experiments[0].id === 'e1')
  check('the row id is fixed to main', sent.id === 'main')
  check('updated_at is stamped', typeof sent.updated_at === 'string' && !Number.isNaN(Date.parse(sent.updated_at)))
}

/* --- the service key must never reach the response --- */
{
  const handle = createContentWriteHandler({
    fetchImpl: async () => new Response('nope', { status: 500 }),
  })
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
  check('an upstream failure is reported', r.status === 502, String(r.status))
  check('and the response never contains the service key',
    !JSON.stringify(r.body).includes('secret-key-value'), JSON.stringify(r.body).slice(0, 120))
}

/* --- method, body and shape validation --- */
{
  const handle = createContentWriteHandler({ fetchImpl: async () => new Response('[]', { status: 201 }) })
  for (const [label, req, want] of [
    ['GET is refused', { method: 'GET', headers: {}, bodyText: '', env }, 405],
    ['an empty body is refused', { method: 'POST', headers: {}, bodyText: '', env }, 400],
    ['malformed JSON is refused', { method: 'POST', headers: {}, bodyText: '{oops', env }, 400],
    ['a non-document is refused', { method: 'POST', headers: {}, bodyText: '[1,2]', env }, 400],
    ['a document missing experiments is refused',
      { method: 'POST', headers: {}, bodyText: JSON.stringify({ site: {}, students: [], version: 1 }), env }, 400],
    ['a document missing a version is refused',
      { method: 'POST', headers: {}, bodyText: JSON.stringify({ site: {}, students: [], experiments: [] }), env }, 400],
  ]) {
    const r = await handle(req)
    check(label, r.status === want, `${r.status} != ${want}`)
  }
}

/* --- misconfiguration must be loud and leak nothing --- */
{
  const handle = createContentWriteHandler({ fetchImpl: async () => new Response('[]', { status: 201 }) })
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env: { SUPABASE_URL: 'x' } })
  check('a deployment without a service key refuses to pretend', r.status === 503, String(r.status))
  check('and says what is missing', /service-role key/i.test(r.body.message))
}

/* --- optional hardening --- */
{
  const handle = createContentWriteHandler({ fetchImpl: async () => new Response('[]', { status: 201 }) })
  const strict = { ...env, ALLOWED_ORIGIN: 'https://lab.example' }

  const wrong = await handle({ method: 'POST', headers: { origin: 'https://evil.example' }, bodyText: JSON.stringify(doc), env: strict })
  check('a foreign origin is refused', wrong.status === 403, String(wrong.status))

  const right = await handle({ method: 'POST', headers: { origin: 'https://lab.example' }, bodyText: JSON.stringify(doc), env: strict })
  check('the published origin is allowed', right.status === 200, String(right.status))

  const guarded = { ...env, CONTENT_WRITE_TOKEN: 'tok' }
  const noToken = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env: guarded })
  check('a deployment requiring a token refuses without it', noToken.status === 401, String(noToken.status))
  const withToken = await handle({ method: 'POST', headers: { 'x-content-write-token': 'tok' }, bodyText: JSON.stringify(doc), env: guarded })
  check('and allows it with the token', withToken.status === 200, String(withToken.status))
}

/* --- rate limiting --- */
{
  let clock = 0
  const handle = createContentWriteHandler({
    fetchImpl: async () => new Response('[]', { status: 201 }),
    now: () => clock,
    remoteAddress: () => '1.2.3.4',
  })
  let limited = 0
  for (let i = 0; i < 40; i++) {
    const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
    if (r.status === 429) limited++
  }
  check('a burst is eventually rate limited', limited > 0, `${limited} of 40 refused`)
  clock += 61_000
  const after = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
  check('and the window recovers', after.status === 200, String(after.status))
}

/* --- the optional updated_by column gets one retry --- */
{
  let n = 0
  const handle = createContentWriteHandler({
    fetchImpl: async () => {
      n++
      return n === 1
        ? new Response(JSON.stringify({ code: 'PGRST204', message: "Could not find the 'updated_by' column" }), { status: 400 })
        : new Response('[]', { status: 201 })
    },
  })
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
  check('a table without updated_by still saves', r.status === 200 && n === 2, `${r.status} after ${n} call(s)`)
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)


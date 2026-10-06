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

/* ==========================================================================
   The upsert contract, tested against PostgREST's actual semantics
   ==========================================================================

   Every test above stubs the network with a fetch that returns 201 for anything.
   That is how a real defect survived 1258 green checks: a stub that accepts
   everything cannot tell an UPSERT from an INSERT, so the one header that decides
   which one PostgREST performs was never exercised.

   So this block models the platform instead of flattering it. `postgrest()` below
   implements the rule that matters:

     POST                     -> INSERT, and a duplicate key is 23505
     Prefer: resolution=merge-duplicates -> INSERT ... ON CONFLICT (target) DO UPDATE

   A row store stands in for the table, so a duplicate row is observable rather
   than merely described.
   ------------------------------------------------------------------------ */
console.log('\n--- upsert semantics, against a PostgREST that behaves like PostgREST ---')

/** A table with a primary key on `id` and PostgREST's real POST behaviour. */
function postgrest(rows) {
  const table = rows
  return async (url, init = {}) => {
    const headers = init.headers || {}
    const prefer = String(headers.prefer || headers.Prefer || '')
    const merge = /resolution\s*=\s*merge-duplicates/i.test(prefer)
    const ignore = /resolution\s*=\s*ignore-duplicates/i.test(prefer)
    const target = /on_conflict=([^&]+)/.exec(String(url))?.[1] || 'id'

    if (init.method !== 'POST') {
      return new Response(JSON.stringify({ message: 'method not allowed' }), { status: 405 })
    }

    const incoming = JSON.parse(init.body)
    const list = Array.isArray(incoming) ? incoming : [incoming]
    const out = []

    for (const row of list) {
      const key = row[target]
      const at = table.findIndex((r) => r[target] === key)

      if (at === -1) {
        table.push(row)
        out.push(row)
        continue
      }

      /* The row already exists. What happens next is the whole question. */
      if (merge) {
        table[at] = { ...table[at], ...row }
        out.push(table[at])
      } else if (ignore) {
        /* DO NOTHING - no error, no change. Deliberately not what we want. */
      } else {
        return new Response(
          JSON.stringify({
            code: '23505',
            details: `Key (${target})=(${key}) already exists.`,
            message: `duplicate key value violates unique constraint "site_content_pkey"`,
          }),
          { status: 409 },
        )
      }
    }

    return new Response(JSON.stringify(out), { status: 201 })
  }
}

/* 1. the row already exists - the situation that was failing in production */
{
  const table = [{ id: 'main', data: { version: 1, site: { universityName: 'MBU' }, students: [], experiments: [] }, updated_at: 'earlier' }]
  const handle = createContentWriteHandler({ fetchImpl: postgrest(table) })

  const edited = {
    version: 1,
    site: { universityName: 'MBU' },
    students: [],
    experiments: [{ id: 'e1', experimentName: 'Edited experiment' }],
  }
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(edited), env })

  check('saving succeeds when the main row already exists',
    r.status === 200 && r.body.ok === true, `${r.status} ${JSON.stringify(r.body).slice(0, 140)}`)
  check('and no 23505 is produced', !JSON.stringify(r.body).includes('23505'))

  check('the existing row was updated in place, not duplicated',
    table.length === 1, `${table.length} row(s) in the table`)
  check('holding exactly one main row',
    table.filter((x) => x.id === 'main').length === 1, `${table.filter((x) => x.id === 'main').length}`)
  check('with the new document',
    table[0].data.experiments[0].experimentName === 'Edited experiment',
    JSON.stringify(table[0].data.experiments[0]))
  check('and a fresh timestamp',
    table[0].updated_at !== 'earlier', table[0].updated_at)
}

/* 2. repeated saves keep updating the same single row */
{
  const table = [{ id: 'main', data: { version: 1, site: {}, students: [], experiments: [] }, updated_at: 't0' }]
  const handle = createContentWriteHandler({ fetchImpl: postgrest(table) })

  const names = ['First', 'Second', 'Third']
  for (const name of names) {
    const r = await handle({
      method: 'POST',
      headers: {},
      bodyText: JSON.stringify({ version: 1, site: {}, students: [], experiments: [{ id: 'e1', experimentName: name }] }),
      env,
    })
    check(`save "${name}" succeeds`, r.status === 200, `${r.status}`)
  }

  check('three saves still leave exactly one row', table.length === 1, `${table.length} row(s)`)
  check('holding the last document',
    table[0].data.experiments[0].experimentName === 'Third',
    table[0].data.experiments[0].experimentName)
}

/* 3. every kind of edit takes the same path - no separate code per editor */
{
  const base = { version: 1, site: {}, students: [], experiments: [{ id: 'e1', sections: [] }] }
  const edits = {
    'editing an existing experiment': { ...base, experiments: [{ id: 'e1', experimentName: 'Changed' }] },
    'creating a new experiment': { ...base, experiments: [{ id: 'e1' }, { id: 'e2', experimentName: 'Brand new' }] },
    'editing a part': { ...base, experiments: [{ id: 'e1', parts: [{ id: 'p1', title: 'Part A' }] }] },
    'editing site content': { ...base, site: { universityName: 'Changed University' } },
    'editing student information': { ...base, students: [{ id: 's1', name: 'Changed Student' }] },
  }

  for (const [label, document] of Object.entries(edits)) {
    const table = [{ id: 'main', data: base, updated_at: 't0' }]
    const handle = createContentWriteHandler({ fetchImpl: postgrest(table) })
    const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(document), env })
    check(`${label} saves against an existing row`,
      r.status === 200 && table.length === 1,
      `${r.status}, ${table.length} row(s)`)
  }
}

/* 4. creating main when it genuinely does not exist still works */
{
  const table = []
  const handle = createContentWriteHandler({ fetchImpl: postgrest(table) })
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
  check('a first save creates the main row', r.status === 200, `${r.status} ${JSON.stringify(r.body).slice(0, 120)}`)
  check('and creates exactly one', table.length === 1 && table[0].id === 'main', `${table.length} row(s)`)
}

/* 5. the header itself, so the reason is legible without simulating anything */
{
  const calls = []
  const handle = createContentWriteHandler({
    fetchImpl: async (url, init) => {
      calls.push({ url, init })
      return new Response('[]', { status: 201 })
    },
  })
  await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })

  const prefer = String(calls[0].init.headers.prefer || '')
  check('the Prefer header asks PostgREST to merge duplicates',
    /resolution\s*=\s*merge-duplicates/i.test(prefer), prefer)
  check('and still asks for the stored row back',
    /return\s*=\s*representation/i.test(prefer), prefer)
  check('the conflict target is named on the URL',
    calls[0].url.includes('on_conflict=id'), calls[0].url)
  check('the request is still a POST', calls[0].init.method === 'POST', calls[0].init.method)
  check('nothing else changed about the write',
    JSON.parse(calls[0].init.body).id === 'main' &&
      calls[0].init.headers.authorization === 'Bearer secret-key-value',
    'body id or bearer changed')
}

/* 6. the protections around the write are untouched by this change */
{
  const table = [{ id: 'main', data: doc, updated_at: 't0' }]
  const strict = { ...env, ALLOWED_ORIGIN: 'https://lab.example', CONTENT_WRITE_TOKEN: 'tok' }
  const handle = createContentWriteHandler({ fetchImpl: postgrest(table) })

  const foreign = await handle({ method: 'POST', headers: { origin: 'https://evil.example', 'x-content-write-token': 'tok' }, bodyText: JSON.stringify(doc), env: strict })
  check('a foreign origin is still refused', foreign.status === 403, String(foreign.status))

  const noToken = await handle({ method: 'POST', headers: { origin: 'https://lab.example' }, bodyText: JSON.stringify(doc), env: strict })
  check('a missing write token is still refused', noToken.status === 401, String(noToken.status))

  /* A refusal must not have reached the table at all. */
  check('neither refusal wrote anything',
    table.length === 1 && table[0].updated_at === 't0',
    `${table.length} row(s), updated_at=${table[0].updated_at}`)

  const good = await handle({ method: 'POST', headers: { origin: 'https://lab.example', 'x-content-write-token': 'tok' }, bodyText: JSON.stringify(doc), env: strict })
  check('and a legitimate save still gets through', good.status === 200, String(good.status))
  check('updating the one row rather than adding to it',
    table.length === 1 && table[0].updated_at !== 't0',
    `${table.length} row(s), updated_at=${table[0].updated_at}`)

  const bad = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify({ site: {}, students: [] }), env })
  check('document validation still rejects a malformed document', bad.status === 400, String(bad.status))

  const afterBad = table[0].updated_at
  check('and a malformed document never reaches the table',
    table.length === 1 && table[0].updated_at === afterBad,
    `${table.length} row(s)`)
}

/* 7. a genuinely unreachable database is still reported as such */
{
  const handle = createContentWriteHandler({
    fetchImpl: async () => { throw new Error('network down') },
  })
  const r = await handle({ method: 'POST', headers: {}, bodyText: JSON.stringify(doc), env })
  check('an unreachable database is reported, not hidden', r.status === 502, String(r.status))
  check('and the response leaks no key',
    !JSON.stringify(r.body).includes('secret-key-value'), JSON.stringify(r.body).slice(0, 120))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)


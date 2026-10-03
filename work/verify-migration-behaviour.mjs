/**
 * Behaviour verification for every file in supabase/migrations/.
 *
 * Runs the migrations against a throwaway in-memory PGlite database - a real
 * PostgreSQL engine running locally. This never touches Supabase.
 *
 * The auth schema, the Supabase roles and is_admin() are stubbed, because the
 * migrations depend on them and the real ones are not present in a bare
 * database. pgcrypto is installed in `extensions`, which is where Supabase
 * puts it, so unqualified pgcrypto calls genuinely fail here as they do live.
 *
 *   node work/verify-migration-behaviour.mjs
 */

import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { readFileSync, readdirSync } from 'node:fs'

const db = await new PGlite({ extensions: { pgcrypto, citext } })

await db.exec(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  end $$;
  create schema if not exists auth;
  /*
   * PRODUCTION SHAPE. Supabase installs pgcrypto in the extensions schema,
   * not in public, and every function here runs with search_path = public.
   * Installing pgcrypto into public (what this harness used to do) hides that
   * mismatch and lets unqualified crypt()/gen_salt()/gen_random_bytes()
   * resolve when they cannot in production. Do not "simplify" this back.
   */
  create schema if not exists extensions;
  create extension if not exists pgcrypto with schema extensions;
  create or replace function auth.role() returns text language sql stable
    as $$ select current_setting('request.jwt.claim.role', true) $$;
  create or replace function auth.jwt() returns jsonb language sql stable
    as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  create or replace function public.is_admin() returns boolean language sql stable
    as $$ select false $$;
`)

/*
 * Apply every migration in filename order, exactly as production does. Loading
 * only 001 leaves the function bodies that 002 repairs unverified.
 */
const migrations = readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()

for (const file of migrations) {
  await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))
}
console.log(`migrations applied: ${migrations.join(', ')}`)
console.log('')

let pass = 0
let fail = 0
const check = (name, ok, detail) => {
  if (ok) {
    pass += 1
    console.log(`  [PASS] ${name}`)
  } else {
    fail += 1
    console.log(`  [FAIL] ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const asService = () => db.exec(`set request.jwt.claim.role = 'service_role'`)
const asAnon = () => db.exec(`set request.jwt.claim.role = 'anon'`)

/**
 * Calls an RPC with any number of parameters and returns its jsonb verdict.
 * Never throws, so a refused or broken call is reported rather than fatal.
 */
const call = async (fn, args = []) => {
  try {
    const placeholders = args.map((_, i) => `$${i + 1}`).join(', ')
    const { rows } = await db.query(
      `select public.${fn}(${placeholders}) as r`, args)
    return rows[0].r
  } catch (e) {
    return { ok: false, message: `RAISED: ${e.message}` }
  }
}

/*
 * ---------------------------------------------------------------------------
 * pgcrypto schema resolution
 *
 * These run first. Production failed with
 *   function gen_salt(unknown, integer) does not exist
 * because the functions run with `set search_path = public` while Supabase
 * keeps pgcrypto in `extensions`. The rest of this suite is meaningless unless
 * the harness reproduces that, so the first check below asserts it does.
 * ---------------------------------------------------------------------------
 */

const PGCRYPTO = ['crypt', 'gen_salt', 'gen_random_bytes']

{
  const { rows } = await db.query(`
    select n.nspname as schema, count(*)::int as n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname = any ($1) group by 1 order by 1`, [PGCRYPTO])
  const schemas = rows.map((r) => r.schema)
  check('pgcrypto is in extensions, matching Supabase',
    schemas.includes('extensions'), schemas.join(', '))
  check('pgcrypto is NOT reachable from a bare public search_path',
    !schemas.includes('public'), schemas.join(', '))
}

/*
 * Runtime, not source text: 001's bodies are superseded by 002, so what matters
 * is the definition actually installed in the database right now.
 */
{
  const { rows } = await db.query(`
    select p.proname, p.prosrc
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('store_dev_otp','approve_dev_request','verify_dev_otp',
                        'redeem_dev_pin','reject_dev_request','dev_throttle',
                        'list_dev_access_requests')`)
  const bare = []
  for (const r of rows) {
    // prosrc includes the function's own SQL comments; they do not execute.
    const body = r.prosrc.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const fn of PGCRYPTO) {
      const re = new RegExp(`(?<![\\w.])${fn}\\s*\\(`, 'g')
      let m
      while ((m = re.exec(body)) !== null) {
        if (!/extensions\.\s*$/.test(body.slice(0, m.index))) {
          bare.push(`${r.proname}: ${m[0].trim()}`)
        }
      }
    }
  }
  check('no installed function calls pgcrypto without the extensions. prefix',
    bare.length === 0, `${bare.join(' | ')} (inspected ${rows.length} functions)`)
}

console.log('')

const newRequest = async (email) =>
  (await db.query(
    `insert into public.dev_access_requests (email, status) values ($1,'pending') returning id`,
    [email],
  )).rows[0].id

const approve = async (id, by = 'palaganiaravind@gmail.com') => {
  await asService()
  const r = await call('approve_dev_request', [id, by])
  await asAnon()
  return r
}

/* ============================================================= 1. PIN quality */
console.log('\n1. PIN generation (CSPRNG, 10 digits)')
{
  const pins = []
  for (let i = 0; i < 200; i++) pins.push((await approve(await newRequest(`p${i}@mbu.edu.in`))).pin)

  check('every PIN is exactly 10 digits', pins.every((p) => /^[0-9]{10}$/.test(p)),
    pins.filter((p) => !/^[0-9]{10}$/.test(p)).slice(0, 3).join(','))
  check('PINs are not repeated', new Set(pins).size > 190, `${new Set(pins).size} distinct of 200`)

  const counts = {}
  for (const ch of pins.join('')) counts[ch] = (counts[ch] || 0) + 1
  check('all 10 digits occur', Object.keys(counts).length === 10, Object.keys(counts).join(''))

  const freq = Object.values(counts)
  check('digit distribution is flat', Math.max(...freq) - Math.min(...freq) < 260,
    `min=${Math.min(...freq)} max=${Math.max(...freq)} expected~200`)
  check('no fixed PIN prefix', new Set(pins.map((p) => p.slice(0, 4))).size > 90,
    `${new Set(pins.map((p) => p.slice(0, 4))).size} distinct 4-digit prefixes`)
}

/* ======================================================== 2. decided_by audit */
console.log('\n2. decided_by audit trail')
{
  const a = await newRequest('audit-approve@mbu.edu.in')
  await approve(a)
  const row = (await db.query(
    `select decided_by, status from public.dev_access_requests where id=$1`, [a])).rows[0]
  check('decided_by written on approve', row.decided_by === 'palaganiaravind@gmail.com',
    JSON.stringify(row))

  const b = await newRequest('audit-reject@mbu.edu.in')
  await asService()
  await call('reject_dev_request', [b, '  ADMIN@MBU.EDU.IN  '])
  await asAnon()
  const row2 = (await db.query(
    `select decided_by, status from public.dev_access_requests where id=$1`, [b])).rows[0]
  check('decided_by written on reject', row2.status === 'rejected' && row2.decided_by === 'admin@mbu.edu.in',
    JSON.stringify(row2))
}

/* =========================================== 3. OTP send rate limit (3/hour) */
console.log('\n3. OTP send rate limit')
{
  await asService()
  const results = []
  for (let i = 0; i < 6; i++) results.push(await call('store_dev_otp', ['send@mbu.edu.in', '123456']))
  await asAnon()

  const refused = results.filter((r) => r.ok === false)
  check('first three sends are accepted', results.slice(0, 3).every((r) => r.ok === true),
    JSON.stringify(results.map((r) => r.ok)))
  check('sends 4+ are refused', refused.length === 3, `${refused.length} refused of 6`)
  check('refusal message is controlled, not an exception',
    refused.every((r) => r.message === 'Too many attempts' && !/RAISED/.test(r.message)),
    JSON.stringify(refused[0]))

  const hits = (await db.query(
    `select hits from public.dev_rate_limits where key='otp:send@mbu.edu.in'`)).rows[0]
  check('the counter survived the refusals', hits && hits.hits === 6, JSON.stringify(hits))

  const other = await call2()
  async function call2() {
    await asService()
    const r = await call('store_dev_otp', ['different@mbu.edu.in', '123456'])
    await asAnon()
    return r
  }
  check('a different address has its own budget', other.ok === true, JSON.stringify(other))
}

/* ================================ 4. OTP guess rate limit survives failures */
console.log('\n4. OTP guess rate limit actually counts failed attempts')
{
  await asService()
  const stored = await call('store_dev_otp', ['guess@mbu.edu.in', '654321'])
  await asAnon()
  const otpId = stored.otp_id

  const wrong = []
  for (let i = 0; i < 8; i++) wrong.push(await call('verify_dev_otp', [otpId, '000000', 'guess@mbu.edu.in']))

  const tooMany = wrong.filter((r) => r.message === 'Too many attempts')
  check('wrong codes are refused', wrong.slice(0, 5).every((r) => r.ok === false && /not correct/.test(r.message)),
    JSON.stringify(wrong.slice(0, 5).map((r) => r.message)))
  check('the 5-per-10-minute limit fires on failed attempts', tooMany.length >= 1,
    `${tooMany.length} throttled of 8, messages=${JSON.stringify(wrong.map((r) => r.message))}`)

  const t = (await db.query(
    `select hits from public.dev_rate_limits where key=$1`, [`otp-guess:${otpId}`])).rows[0]
  check('OTP guess counter was durably written', t && t.hits >= 5, JSON.stringify(t))

  const row = (await db.query(`select attempts, consumed_at from public.dev_otp_codes where id=$1`, [otpId])).rows[0]
  check('per-code attempt counter was durably written', row.attempts > 0, `attempts=${row.attempts}`)

  const noReq = (await db.query(
    `select count(*)::int c from public.dev_access_requests where email='guess@mbu.edu.in'`)).rows[0].c
  check('a failed code never creates an access request', noReq === 0, `${noReq} rows`)

  check('no outcome is delivered by a raised exception',
    wrong.every((r) => !/RAISED/.test(r.message)), JSON.stringify(wrong.find((r) => /RAISED/.test(r.message))))

  const before = (await db.query(`select count(*)::int c from public.dev_rate_limits`)).rows[0].c
  for (let i = 0; i < 20; i++) {
    await call('verify_dev_otp', [await db.query(`select gen_random_uuid() u`).then((r) => r.rows[0].u),
      '000000', 'guess@mbu.edu.in'])
  }
  const after = (await db.query(`select count(*)::int c from public.dev_rate_limits`)).rows[0].c
  check('unknown code ids create no throttle rows', before === after, `${before} -> ${after}`)
}

/* ================================= 5. happy path: correct code raises a request */
console.log('\n5. Correct code still works end to end')
{
  await asService()
  const stored = await call('store_dev_otp', ['happy@mbu.edu.in', '246813'])
  await asAnon()
  const otpId = stored.otp_id

  const good = await call('verify_dev_otp', [otpId, '246813', 'happy@mbu.edu.in'])
  check('correct code is accepted', good.ok === true, JSON.stringify(good))
  check('an access request is raised', Boolean(good.request_id), JSON.stringify(good))
  check('the request starts as pending', good.status === 'pending', good.status)

  const again = await call('verify_dev_otp', [otpId, '246813', 'happy@mbu.edu.in'])
  check('the same code cannot be reused', again.ok === false, JSON.stringify(again))
}

/* ==================================== 6. PIN rate limit actually counts fails */
console.log('\n6. PIN redemption rate limit actually counts failed attempts')
{
  const id = await newRequest('pinlimit@mbu.edu.in')
  const { pin } = await approve(id)

  const wrong = []
  for (let i = 0; i < 14; i++) wrong.push(await call('redeem_dev_pin', [id, '0000000000']))

  const tooMany = wrong.filter((r) => r.message === 'Too many attempts')
  check('wrong PINs are refused', wrong.slice(0, 10).every((r) => r.ok === false), 
    JSON.stringify(wrong.slice(0, 10).map((r) => r.message)))
  check('the 10-per-minute limit fires on failed attempts', tooMany.length >= 3,
    `${tooMany.length} throttled of 14`)

  const t = (await db.query(`select hits from public.dev_rate_limits where key=$1`, [`pin:${id}`])).rows[0]
  check('PIN counter was durably written', t && t.hits === 14, JSON.stringify(t))
  check('no outcome is delivered by a raised exception',
    wrong.every((r) => !/RAISED/.test(r.message)),
    JSON.stringify(wrong.find((r) => /RAISED/.test(r.message))))

  const other = await newRequest('pinlimit-b@mbu.edu.in')
  const otherPin = (await approve(other)).pin
  const ok = await call('redeem_dev_pin', [other, otherPin])
  check('another request is NOT blocked by the first exhausting its budget', ok.ok === true,
    JSON.stringify(ok))
}

/* =============================================== 7. redemption outcomes */
console.log('\n7. Redemption outcomes')
{
  // A fresh address: happy@mbu.edu.in already holds a pending request, and the
  // partial unique index correctly refuses a second pending row for it.
  const id = await newRequest('redeem@mbu.edu.in')
  const { pin } = await approve(id)

  const wrong = await call('redeem_dev_pin', [id, '1111111111'])
  check('wrong PIN refused', wrong.ok === false && /not correct/.test(wrong.message), JSON.stringify(wrong))

  const good = await call('redeem_dev_pin', [id, pin])
  check('correct PIN accepted', good.ok === true, JSON.stringify(good))

  const reuse = await call('redeem_dev_pin', [id, pin])
  check('a PIN cannot be reused', reuse.ok === false && /already been used/.test(reuse.message),
    JSON.stringify(reuse))

  const pendingId = await newRequest('still-pending@mbu.edu.in')
  const pending = await call('redeem_dev_pin', [pendingId, '0000000000'])
  check('a pending request cannot be redeemed', pending.ok === false && /Waiting for the administrator/.test(pending.message),
    JSON.stringify(pending))

  const rejId = await newRequest('was-rejected@mbu.edu.in')
  await asService()
  await call('reject_dev_request', [rejId, 'admin@mbu.edu.in'])
  await asAnon()
  const rejected = await call('redeem_dev_pin', [rejId, '0000000000'])
  check('a rejected request cannot be redeemed', rejected.ok === false && /not approved/.test(rejected.message),
    JSON.stringify(rejected))

  const ghost = await call('redeem_dev_pin', [await db.query(`select gen_random_uuid() u`).then((r) => r.rows[0].u), '0000000000'])
  check('an unknown request id is refused', ghost.ok === false, JSON.stringify(ghost))
}

console.log(`\n${'='.repeat(58)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log('some checks failed - see above')
process.exit(fail ? 1 : 0)

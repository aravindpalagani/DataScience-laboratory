/**
 * Schema assertions for the migrations.
 *
 * Runs every file in supabase/migrations against a throwaway in-memory PGlite
 * database. This is a real PostgreSQL engine, but it is NOT the live Supabase
 * project: the script proves the SQL parses, executes and leaves the expected
 * privileges. It cannot prove that the live project has been migrated.
 *
 *   node scripts/verify-schema.mjs
 *
 * Requires @electric-sql/pglite (a dev dependency).
 */

import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { readFileSync, readdirSync } from 'node:fs'

const db = new PGlite({ extensions: { pgcrypto, citext } })
let passed = 0
const failures = []

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1
    console.log(`ok   ${name}`)
  } else {
    failures.push(name)
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

/* Supabase provisions these roles and helpers; PGlite does not. */
await db.exec(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  end $$;
  create schema if not exists auth;
  create schema if not exists extensions;
  create extension if not exists pgcrypto with schema extensions;
  create extension if not exists citext;
  create or replace function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role', true) $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  create or replace function public.is_admin() returns boolean language sql stable as $$ select false $$;
`)

const files = readdirSync('supabase/migrations')
  .filter((file) => file.endsWith('.sql'))
  .sort()
const sql = files.map((file) => readFileSync(`supabase/migrations/${file}`, 'utf8')).join('\n\n')

try {
  await db.exec(sql)
  check(`migrations apply cleanly (${files.length} files)`, true)
} catch (error) {
  check('migrations apply cleanly', false, error.message)
  await db.close()
  process.exit(1)
}

/* 003: the registration table is private at both layers. */
const registration = await db.query(`
  select c.relrowsecurity,
         has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
         has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'hackathon_registrations'
`)
check('hackathon_registrations exists', registration.rows.length === 1)
check('registration RLS is enabled', registration.rows[0]?.relrowsecurity === true)
check('anon cannot read registrations', registration.rows[0]?.anon_select === false)
check('authenticated cannot read registrations', registration.rows[0]?.auth_select === false)

const policies = await db.query(`
  select policyname from pg_policies
   where schemaname = 'public' and tablename = 'hackathon_registrations'
`)
check('registration table has no policy', policies.rows.length === 0)

const uniqueIndex = await db.query(`
  select indexname from pg_indexes
   where schemaname = 'public'
     and tablename = 'hackathon_registrations'
     and indexname = 'hackathon_registrations_team_once_idx'
`)
check('duplicate (event, email) is constrained', uniqueIndex.rows.length === 1)

/* 004: the retired PIN surface cannot be executed by browser roles. */
const retired = [
  'dev_throttle',
  'store_dev_otp',
  'approve_dev_request',
  'reject_dev_request',
  'verify_dev_otp',
  'request_status',
  'redeem_dev_pin',
  'list_dev_access_requests',
]
const exposed = await db.query(
  `
  select p.proname,
         has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any($1)
  `,
  [retired],
)
check(
  'retired PIN functions remain present for audit',
  exposed.rows.length >= retired.length,
  `${exposed.rows.length} found`,
)
check(
  'anon cannot execute retired PIN functions',
  exposed.rows.every((row) => row.anon_exec === false),
  exposed.rows.filter((row) => row.anon_exec).map((row) => row.proname).join(', '),
)
check(
  'authenticated cannot execute retired PIN functions',
  exposed.rows.every((row) => row.auth_exec === false),
  exposed.rows.filter((row) => row.auth_exec).map((row) => row.proname).join(', '),
)

/* Re-running the additive files must not throw. */
try {
  await db.exec(readFileSync('supabase/migrations/003_platform.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/004_retire_dev_pin.sql', 'utf8'))
  check('003 and 004 are safe to re-run', true)
} catch (error) {
  check('003 and 004 are safe to re-run', false, error.message)
}

await db.close()

console.log(`\n${passed}/${passed + failures.length} schema checks passed`)
if (failures.length) process.exitCode = 1

/*
 * Runs every file in supabase/migrations/ against a throwaway in-memory
 * PGlite database - a real PostgreSQL engine running locally.
 *
 * This does NOT touch Supabase. It exists to prove the migration parses and
 * executes, because pglast only checks grammar and cannot validate procedural
 * bodies. The auth schema is stubbed because the migration calls auth.role()
 * and auth.jwt().
 */
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { readFileSync, readdirSync } from 'node:fs'

const db = await new PGlite({ extensions: { pgcrypto, citext } })

// Supabase provisions these roles itself; PGlite starts with only postgres.
await db.exec(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  end $$;
`)

// Stand-ins for the Supabase auth helpers the migration depends on.
await db.exec(`
  create schema if not exists auth;
  create schema if not exists extensions;
  -- Supabase keeps pgcrypto in extensions, and every migrated function runs
  -- with search_path = public, so install it there rather than in public.
  create extension if not exists pgcrypto with schema extensions;
  create or replace function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role', true) $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
`)

// is_admin() already exists in the real project; stub it so the RLS policy
// and list_dev_access_requests() can be created.
await db.exec(`
  create or replace function public.is_admin() returns boolean language sql stable as $$ select false $$;
`)

/*
 * Every migration, in filename order, exactly as production applies them, so a
 * syntax error in a repair migration cannot hide behind a load of 001 only.
 */
const migrationFiles = readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()

const sql = migrationFiles
  .map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8'))
  .join('\n\n')

let ok = true
try {
  await db.exec(sql)
  console.log(`MIGRATIONS APPLIED CLEANLY (local PGlite, not Supabase): ${migrationFiles.join(', ')}`)
} catch (e) {
  ok = false
  console.log('MIGRATION FAILED:', e.message)
  if (e.position) console.log('  at byte offset', e.position)
  const ctx = sql.slice(Math.max(0, (e.position ?? 0) - 220), (e.position ?? 0) + 220)
  console.log('  context:\n---\n' + ctx + '\n---')
}

if (ok) {
  console.log()
  const tables = await db.query(
    `select tablename from pg_tables where schemaname='public' and tablename like 'dev_%' order by 1`)
  console.log('dev_* tables:', tables.rows.map(r => r.tablename).join(', '))

  const fns = await db.query(
    `select p.proname, pg_get_function_identity_arguments(p.oid) args
       from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' order by 1`)
  console.log()
  console.log('public functions:')
  for (const r of fns.rows) console.log(`   ${r.proname}(${r.args})`)

  const pol = await db.query(
    `select tablename, policyname, cmd, roles::text from pg_policies
      where schemaname='public' order by 1`)
  console.log()
  console.log('policies:')
  for (const r of pol.rows) console.log(`   ${r.tablename}: ${r.policyname} (${r.cmd}) to ${r.roles}`)
}

// Keep the process from hanging on the in-memory instance.
await db.close()
process.exit(ok ? 0 : 1)

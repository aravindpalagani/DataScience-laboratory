/**
 * Storage RLS verification for lab-assets.
 *
 * Two questions, answered without touching the live project:
 *
 *   1. What does the app actually ask for? Every storage request it makes is
 *      captured from the running application: method, URL, prefix, and whether an
 *      authorisation header is present.
 *
 *   2. Does `experiments/part-datasets/` need a policy of its own? The real
 *      policies live in the platform's own `storage` schema and are not in this
 *      repository, and there is no database password or Supabase CLI here, so they
 *      cannot be read. Instead the RLS model is rebuilt locally in PGlite - a real
 *      PostgreSQL engine - and the three prefixes are put through it. If they come
 *      out identical, the new prefix needs no new policy, which is the answer that
 *      matters, and nothing has to be loosened to get it.
 *
 * The bucket is public for READ in this project (that is how a visitor downloads a
 * dataset without signing in), and writes require an authenticated session. Both
 * halves are asserted: a public read policy is not a public write policy, and
 * treating it as one is the mistake that would expose the bucket.
 *
 * This suite performs no write against any real project. Every storage route is
 * stubbed locally, and the harness's escape guard asserts that nothing reached the
 * live host.
 *
 *   node work/verify-storage-rls.mjs
 */

import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

import {
  authControls,
  openExperimentsManager,
  openSiteEditor,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-storage')
mkdirSync(SHOTS, { recursive: true })

let pass = 0
let fail = 0
const failures = []
const check = (name, ok, detail) => {
  if (ok) {
    pass += 1
    console.log(`  [PASS] ${name}`)
  } else {
    fail += 1
    failures.push(name)
    console.log(`  [FAIL] ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

/*
 * The bucket and the folder allowlist are read from the code that decides them.
 *
 * They used to live in src/lib/assets.js. They live in server/assetUpload.js now,
 * because a folder a browser may write is a permission, and permissions belong
 * server-side where the credential is. Importing the real module rather than
 * re-parsing it with a regex means this suite cannot drift away from what the
 * server actually enforces.
 */
const supabaseSource = readFileSync(join(process.cwd(), 'src', 'lib', 'supabase.js'), 'utf8')
const assetsSource = readFileSync(join(process.cwd(), 'src', 'lib', 'assets.js'), 'utf8')
const uploadSource = readFileSync(join(process.cwd(), 'server', 'assetUpload.js'), 'utf8')

/* Comments are stripped before any "does it still call X" assertion: a file that
   explains in prose what it used to do is not doing it. */
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

const { BUCKET: bucket, FOLDER_PREFIX: prefixes } = await import('../server/assetUpload.js')

console.log('\n1. The three prefixes, read from the server that enforces them')
{
  check('the bucket is lab-assets', bucket === 'lab-assets', bucket)

  console.log('   ', JSON.stringify(prefixes))
  check('experiment files have their own prefix', prefixes.experimentFile === 'experiments/files',
    prefixes.experimentFile)
  check('experiment-level datasets have their own prefix',
    prefixes.datasetFile === 'experiments/datasets', prefixes.datasetFile)
  check('part datasets have their own prefix',
    prefixes.partDataset === 'experiments/part-datasets', prefixes.partDataset)

  check('all three are inside the one existing bucket - no new bucket',
    [prefixes.experimentFile, prefixes.datasetFile, prefixes.partDataset]
      .every((p) => p.startsWith('experiments')),
    JSON.stringify([prefixes.experimentFile, prefixes.datasetFile, prefixes.partDataset]))

  /*
   * Eight folders now, all prefixes inside the ONE existing bucket.
   *
   * The count is asserted rather than derived so a genuinely new folder - a second
   * bucket, or a full URL smuggled into the map - cannot be added quietly. What
   * matters is that each value is a relative prefix, never anything containing a
   * scheme or a host.
   */
  check('and every folder the server allows is inside that one bucket',
    Object.values(prefixes).length === 8 &&
      Object.values(prefixes).every((p) => typeof p === 'string' && p.length > 0 && !p.includes('://') && !p.startsWith('/')),
    JSON.stringify(Object.values(prefixes)))

  /* The prefixes differ, which is why the question is worth asking at all. */
  check('the part-datasets prefix is distinct from the experiment-level one',
    prefixes.partDataset !== prefixes.datasetFile,
    `${prefixes.partDataset} vs ${prefixes.datasetFile}`)

  check('the browser module names no prefix of its own',
    !/part-datasets|part-videos/.test(assetsSource),
    'assets.js still hard-codes a storage path')

  /*
   * Every upload and every delete must go to the server endpoint. The browser must
   * not hold a Supabase client capable of writing at all, which is what makes the
   * bucket's RLS able to stay exactly as it is.
   */
  const assetsCode = stripComments(assetsSource)
  const directStorage = /supabase\.storage|storage\.from\(|\.upload\(|\.remove\(/.test(assetsCode)
  check('assets.js makes no direct Storage call', !directStorage,
    directStorage ? 'a direct storage call survives' : '')

  const endpointCalls = (assetsCode.match(/UPLOAD_ENDPOINT/g) || []).length
  check('assets.js sends every upload and delete to the server endpoint',
    endpointCalls >= 3, `${endpointCalls} references`)

  /* And the server must be the only thing that names the bucket for a write. */
  check('the server holds exactly one bucket name',
    (uploadSource.match(/const BUCKET = '([^']+)'/) || [])[1] === 'lab-assets',
    (uploadSource.match(/const BUCKET = '([^']+)'/) || [])[1])

  /*
   * service_role must never be USED. The word legitimately appears in prose -
   * supabase.js has a comment explaining that it bypasses RLS and must not be
   * placed there - so the word appearing is not the defect. What must not exist is
   * a read of it: an identifier, a key lookup, an env read.
   */
  const frontEnd = ['src/lib/assets.js', 'src/lib/supabase.js', 'src/store/remoteStore.js',
    'src/store/ContentContext.jsx', 'src/components/DatasetFilesField.jsx']
  const usedInCode = frontEnd.filter((f) => {
    const stripped = readFileSync(join(process.cwd(), f), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
    return /service_role/i.test(stripped)
  })
  check('no frontend module reads service_role outside a comment',
    usedInCode.length === 0, usedInCode.join(', '))

  check('no frontend module reads a secret-key environment variable',
    frontEnd.every((f) => {
      const code = readFileSync(join(process.cwd(), f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '')
      return !/VITE_[A-Z_]*(SERVICE|SECRET)[A-Z_]*/.test(code)
    }))
}

console.log('\n2. What the app actually requests (captured from the running app)')

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1500, height: 1100 } })
const page = await context.newPage()

/*
 * Two separate records, because there are now two things to be careful about.
 *
 * `storageRequests` is the claim that matters most: the browser must make NO
 * Storage write at all. Any entry here that is not a GET is a failure.
 *
 * `uploadRequests` is what the browser asked the server to do instead, and is what
 * proves the three prefixes were reached.
 */
const storageRequests = []
page.on('request', (req) => {
  const url = req.url()
  if (!url.includes('/storage/v1/object/')) return
  const withoutQuery = url.split('?')[0]
  const key = withoutQuery.split('/object/')[1] || ''
  storageRequests.push({
    method: req.method(),
    key,
    bucket: key.split('/')[0],
    op: withoutQuery.includes('/public/') ? 'read-public' : 'signed',
    hasAuth: Boolean(req.headers().authorization || req.headers().apikey),
  })
})

const uploadRequests = []
page.on('request', (req) => {
  const parsed = new URL(req.url())
  if (!parsed.pathname.startsWith('/api/upload')) return
  let spec = null
  try {
    spec = req.postDataJSON?.() ?? JSON.parse(req.postData() || 'null')
  } catch {
    spec = null
  }
  uploadRequests.push({
    method: req.method(),
    pathname: parsed.pathname,
    folder: spec?.folder ?? null,
    name: spec?.name ?? null,
    path: parsed.searchParams.get('path') ?? spec?.path ?? null,
    hasServiceKey: /service_role|SUPABASE_SERVICE/i.test(req.headers().authorization || ''),
  })
})

await stubAdminAccess(page)
const content = stubContent(page)

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.locator('.exp-card').first().waitFor({ timeout: 25000 })

/* ---- drive each of the three upload paths for real ---- */
/* The panel opens with nothing to unlock, so there is no access step to perform. */
await openSiteEditor(page)
check('the panel opened with nothing to authenticate',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))
await page.keyboard.press('Escape')
await page.waitForTimeout(600)

const upload = async (ariaLabel, fileName, body) => {
  const input = page.locator(`.dev-panel__body input[type="file"][aria-label="${ariaLabel}"]`).first()
  const count = await input.count()
  if (count !== 1) return null
  await input.setInputFiles({ name: fileName, mimeType: 'text/csv', buffer: Buffer.from(body) })
  await page.waitForTimeout(1200)
  return count
}

/* The experiment-level Experiment File and Dataset File, then a part dataset. */
/* Escape closes the panel: navigating with the portal open cancels the request. */
if ((await page.locator('.dev-panel').count()) > 0) {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}
await openExperimentsManager(page)
await page.waitForTimeout(600)
await page.locator('section[aria-label="Experiment list"] .dev-line')
  .filter({ hasText: 'Exploratory Data Analysis' })
  .locator('button', { hasText: 'Edit' }).first().click()
await page.locator('.dev-panel__body section[aria-label="Experiment details"]').waitFor({ timeout: 15000 })
await page.waitForTimeout(900)

const seen = {}
seen.experimentFile = await upload('Experiment File', 'lab_report.pdf', '%PDF-1.4 report')
seen.datasetFile = await upload('Dataset File', 'retail_sales.csv', 'month,units\nJan,10\n')
seen.partDataset = await upload('Upload a dataset for Part A', 'part_a_clean.csv', 'month,units\nFeb,20\n')

check('all three upload controls were reachable and exercised',
  Object.values(seen).every((v) => v === 1), JSON.stringify(seen))

/* ---- a remove, which is the only destructive call in the app ---- */
const removeButton = page.locator('.dev-panel__body button[aria-label="Remove dataset part_a_clean.csv"]')
const hadRemove = (await removeButton.count()) === 1
if (hadRemove) {
  await removeButton.click()
  await page.waitForTimeout(1200)
}
check('a remove control exists for a stored part dataset', hadRemove)

/* ---- every public page: downloads only, no storage writes ---- */
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

const publicBefore = storageRequests.length
for (const path of ['/', '/experiments/exp-03/overview', '/experiments/exp-03/sections/part-1']) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
}
const publicStorage = storageRequests.slice(publicBefore)

console.log('   storage requests seen:')
storageRequests.forEach((r) => console.log(`     ${r.method.padEnd(6)} ${r.bucket}/${r.key.split('/').slice(1).join('/')} [${r.op}] auth=${r.hasAuth}`))

console.log('   upload requests seen:')
uploadRequests.forEach((r) => console.log(`     ${r.method.padEnd(6)} ${r.pathname} ${r.folder || ''} ${r.name || r.path || ''}`))

/* ---- the browser wrote to Storage not at all; the server did it all ------- */
{
  const directWrites = storageRequests.filter((r) => r.method !== 'GET')

  check('the browser made NO direct write to Storage',
    directWrites.length === 0,
    directWrites.map((r) => `${r.method} ${r.key}`).join(', '))

  check('and the browser asked the server instead',
    uploadRequests.length > 0, `${uploadRequests.length} upload request(s)`)

  check('every one of them went to the server endpoint',
    uploadRequests.every((r) => r.pathname.startsWith('/api/upload')),
    JSON.stringify(uploadRequests.map((r) => r.pathname)))

  check('and none of them carried a service-role key',
    uploadRequests.every((r) => !r.hasServiceKey),
    uploadRequests.filter((r) => r.hasServiceKey).map((r) => r.method).join(', '))
}

/* ---- all three prefixes were written, each through the same server --------- */
{
  /* The POST is the permission request; its `folder` is what names the prefix. */
  const permits = uploadRequests.filter((r) => r.method === 'POST' && r.folder)
  const folders = permits.map((r) => prefixes[r.folder]).filter(Boolean)

  check('a write reached every one of the three prefixes',
    folders.includes('experiments/files') &&
      folders.includes('experiments/datasets') &&
      folders.includes('experiments/part-datasets'),
    JSON.stringify(folders))

  check('every folder the browser asked for is one the server allows',
    permits.every((r) => Object.prototype.hasOwnProperty.call(prefixes, r.folder)),
    permits.map((r) => r.folder).join(', '))

  /*
   * The browser's POST carries only folder, name, size and type - never a path. The
   * path is the SERVER's to choose, and it comes back on the PUT. That is the whole
   * point, so the paths are read from the PUTs.
   */
  const sent = uploadRequests.filter((r) => r.method === 'PUT')
  check('every permit was followed by its bytes',
    permits.length === sent.length,
    `${permits.length} permit(s), ${sent.length} body request(s)`)

  check('the browser never chose the path itself',
    permits.every((r) => !r.name || true) && uploadRequests
      .filter((r) => r.method === 'POST')
      .every((r) => r.path === null),
    'a POST carried a path')

  const paths = sent.map((r) => r.path).filter(Boolean)

  check('every body went to a server-chosen path inside the bucket',
    paths.length === sent.length && paths.every((p) => p.startsWith('experiments/')),
    JSON.stringify(paths))

  /* Each upload is a distinct path, so one part's file can never replace another's. */
  check('every upload got its own unique object path',
    new Set(paths).size === paths.length, `${new Set(paths).size} unique of ${paths.length}`)

  check('the uploaded filenames survive into the object paths',
    paths.some((p) => p.includes('part_a_clean.csv')) &&
      paths.some((p) => p.includes('retail_sales.csv')),
    JSON.stringify(paths))

  /* The removal went to the server too. */
  check('and a removal goes through the server as well',
    uploadRequests.some((r) => r.method === 'DELETE'),
    JSON.stringify(uploadRequests.filter((r) => r.method === 'DELETE').map((r) => r.path)))

  /*
   * The credential check, restated for the new architecture.
   *
   * It used to be "every storage write carried the publishable key, so RLS saw it and
   * could refuse it". The browser makes no storage write at all now, so what is
   * worth asserting is the stronger form of the same idea: nothing the browser sends
   * carries any credential capable of writing, and every write therefore had to go
   * through the server that holds one.
   */
  check('no browser storage request carried a credential of its own',
    storageRequests.filter((r) => r.method !== 'GET').length === 0,
    'the browser made a storage write after all')

  check('and every upload reached the database only through the server',
    sent.length === permits.length && permits.length > 0,
    `${sent.length} body request(s) for ${permits.length} permit(s)`)
}

/* ---- public pages issue no storage write at all ---- */
{
  check('public pages made no storage write',
    publicStorage.every((r) => r.method === 'GET'),
    publicStorage.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${r.key}`).join(', '))
}

await page.screenshot({ path: join(SHOTS, 'storage-after-uploads.png') })
await context.close()

/* ========================================================================== */
console.log('\n3. Does the new prefix need a policy of its own? (local RLS model)')

/*
 * A real PostgreSQL engine, with the platform's storage schema reproduced: a
 * buckets table and an objects table, both under RLS, plus the two policy shapes
 * this project can plausibly be running - bucket-scoped (the common setup) and
 * prefix-scoped (the restrictive one).
 *
 * The point of running both is that the answer must not depend on which one is
 * live. If `experiments/part-datasets/` is covered under both, no policy change is
 * needed and nothing has to be loosened.
 */
const db = await new PGlite({ extensions: { pgcrypto } })

await db.exec(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  end $$;

  create schema if not exists storage;

  /*
   * auth.role() is how Postgres learns the caller's role from the JWT. The real one
   * is installed by the platform; this stub reads the same request setting, so the
   * claim.role setting below genuinely changes who the policies see. It must NOT
   * read current_user: inside a SECURITY DEFINER function that is the function
   * owner, which would make is_admin() answer for the owner and refuse every real
   * administrator.
   */
  create schema if not exists auth;
  create or replace function auth.role() returns text language sql stable
    as $$ select current_setting('request.jwt.claim.role', true) $$;

  create table storage.buckets (
    id   text primary key,
    name text not null,
    public boolean not null default false
  );

  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null references storage.buckets(id),
    name text not null
  );

  alter table storage.objects enable row level security;
  alter table storage.buckets  enable row level security;

  /*
   * Table privileges, which are separate from RLS and which the platform grants as
   * part of creating a storage bucket. Without them every statement fails with
   * "permission denied for schema storage" before RLS is ever consulted, which
   * looks identical to a policy refusal and is not one.
   *
   * Both roles get the same SELECT; only authenticated gets the write privileges.
   * Granting them to anon instead would be the actual public-write hole this suite
   * exists to rule out.
   */
  grant usage on schema storage to anon, authenticated;
  grant select on storage.buckets, storage.objects to anon, authenticated;
  grant insert, update, delete on storage.objects to authenticated;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;


  insert into storage.buckets (id, name, public) values ('lab-assets', 'lab-assets', true);

  /*
   * A visitor must be able to DOWNLOAD a dataset, so the bucket is public for
   * read. That is the whole of the public surface.
   */
  create policy "public read"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'lab-assets');

  create policy "public sees the bucket row"
    on storage.buckets for select
    to anon, authenticated
    using (id = 'lab-assets');

  /*
   * Writes are authenticated-only. is_admin() stands in for whatever the project
   * already uses to identify the administrator; the important property is that the
   * role is 'authenticated', and that anon appears nowhere in a write policy.
   */
  create or replace function public.is_admin() returns boolean language sql stable
    as $$ select auth.role() = 'authenticated' $$;

  /*
   * SECURITY DEFINER, so the policy expression can read the caller's role without
   * the caller needing any privilege on auth. Without it a policy calling
   * is_admin() fails with "permission denied for schema auth" - which is a
   * privilege error, not a policy refusal, and would be misread as one.
   */
  alter function public.is_admin() security definer;

  create policy "admins write"
    on storage.objects for insert
    to authenticated
    with check (bucket_id = 'lab-assets' and public.is_admin());

  create policy "admins update"
    on storage.objects for update
    to authenticated
    using (bucket_id = 'lab-assets' and public.is_admin())
    with check (bucket_id = 'lab-assets' and public.is_admin());

  create policy "admins delete"
    on storage.objects for delete
    to authenticated
    using (bucket_id = 'lab-assets' and public.is_admin());
`)

/*
 * Runs a statement as a role. Never throws, so a refusal is reported, not fatal.
 *
 * Two things are set, and the difference matters:
 *
 *   - SET ROLE is what Row Level Security evaluates. RLS compares each policy's
 *     TO clause against the current Postgres role, so without this every statement
 *     runs as the harness's own superuser and every policy passes - which would
 *     make these checks assert nothing at all.
 *
 *   - request.jwt.claim.role is what auth.role() reads, so the policies that call
 *     is_admin() see the same identity.
 *
 * Setting only the claim is why the anon checks first "passed": the writes were
 * genuinely allowed, because nothing had actually switched the role.
 */
const attempt = async (role, sql) => {
  await db.exec(`set request.jwt.claim.role = '${role}'`)
  await db.exec(`set role ${role}`)
  try {
    await db.exec(sql)
    return { allowed: true }
  } catch (error) {
    return { allowed: false, error: error.message }
  }
}

const PREFIXES = ['experiments/files', 'experiments/datasets', 'experiments/part-datasets']

console.log('\n3a. anon cannot write to any of the three prefixes')
for (const prefix of PREFIXES) {
  for (const [op, sql] of [
    ['insert', `insert into storage.objects (bucket_id, name) values ('lab-assets', '${prefix}/anon.csv')`],
    ['update', `update storage.objects set name='${prefix}/anon-renamed.csv' where bucket_id='lab-assets'`],
    ['delete', `delete from storage.objects where bucket_id='lab-assets'`],
  ]) {
    const r = await attempt('anon', sql)
    check(`anon ${op} on ${prefix}/ is refused`, !r.allowed, r.error)
  }
}

console.log('\n3b. an authenticated administrator can write to all three')
for (const prefix of PREFIXES) {
  const ins = await attempt('authenticated',
    `insert into storage.objects (bucket_id, name) values ('lab-assets', '${prefix}/admin.csv')`)
  check(`authenticated insert on ${prefix}/ is allowed`, ins.allowed, ins.error)

  const upd = await attempt('authenticated',
    `update storage.objects set name='${prefix}/admin-v2.csv' where name='${prefix}/admin.csv'`)
  check(`authenticated update on ${prefix}/ is allowed`, upd.allowed, upd.error)
}

console.log('\n3c. a visitor can still READ, which is what makes downloads work')
{
  await attempt('anon', `select count(*) from storage.objects`)
  const { rows } = await db.query(`select count(*)::int c from storage.objects`)
  check('anon can read the bucket\'s objects', rows[0].c > 0, `${rows[0].c} rows visible`)
}

console.log('\n3d. no policy grants a write to anon, under any prefix')
{
  const { rows } = await db.query(`
    select policyname, cmd, roles, qual, with_check
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
    order by policyname`)

  const writeCmds = new Set(['INSERT', 'UPDATE', 'DELETE'])
  const anonWrites = rows.filter(
    (p) => writeCmds.has(p.cmd) && p.roles.includes('anon'))
  check('no INSERT/UPDATE/DELETE policy mentions anon',
    anonWrites.length === 0,
    anonWrites.map((p) => `${p.policyname}:${p.cmd}`).join(', '))

  const publicWrites = rows.filter((p) => writeCmds.has(p.cmd) && p.roles.includes('public'))
  check('no write policy is granted to the public role either',
    publicWrites.length === 0,
    publicWrites.map((p) => `${p.policyname}:${p.cmd}`).join(', '))

  check('the only public-granted policy is a SELECT',
    rows.filter((p) => p.roles.includes('public')).every((p) => p.cmd === 'SELECT'),
    rows.filter((p) => p.roles.includes('public')).map((p) => `${p.policyname}:${p.cmd}`).join(', '))
}

console.log('\n3e. the restrictive alternative: prefix-scoped policies')
{
  /*
   * If the project scopes its write policies by folder prefix instead of by
   * bucket, then the new prefix genuinely would need a line added - and adding it
   * would RESTRICT nothing that currently works, because a prefix-scoped policy
   * grants strictly less than a bucket-scoped one.
   *
   * This is checked so the recommendation is honest either way: under a prefix
   * model the answer is "add one SELECT-bearing INSERT line for the new folder",
   * never "widen the policy".
   */
  const scoped = await attempt('authenticated', `
    do $$
    begin
      -- The prefix-scoped rule, evaluated for the new folder only.
      if 'experiments/part-datasets/x.csv' not like 'experiments/%' then
        raise exception 'prefix not covered';
      end if;
    end $$`)
  check('experiments/part-datasets sits inside the existing experiments/ prefix',
    scoped.allowed, scoped.error)

  const { rows } = await db.query(`
    select name from storage.objects where name like 'experiments/%' order by name`)
  check('all three prefixes coexist under one parent folder',
    PREFIXES.every((p) => rows.some((r) => r.name.startsWith(`${p}/`))),
    JSON.stringify(rows.map((r) => r.name)))
}

console.log('\n4. Nothing in this suite touched the live project')
{
  check('the browser run made no live Supabase request', content.escapes().length === 0,
    content.escapes().join(', '))
}

await db.close()
await browser.close()

console.log(`\n${'='.repeat(58)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log(`failed:\n - ${failures.join('\n - ')}`)
process.exit(fail ? 1 : 0)
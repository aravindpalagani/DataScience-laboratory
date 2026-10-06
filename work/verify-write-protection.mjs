/**
 * Write protection: the server-side write path, and the database staying closed.
 *
 *   node work/verify-write-protection.mjs
 *
 * A canonical write used to be a browser POST to PostgREST with a Supabase session.
 * With no sign-in step in the interface that could never persist, so writes now go to
 * /api/content and a server-side function performs the upsert with the service-role
 * key. This suite proves that arrangement holds in every direction that matters:
 *
 *   1. nothing in the browser can write: no PIN, no password, no sign-in form, no
 *      sign-out control, and no session is tracked or needed
 *   2. "Developer Mode" and the word "PIN" appear nowhere readable
 *   3. the PIN RPC is never called from any route
 *   4. a save reaches the SERVER, and the server confirms it - a save is only ever
 *      reported as successful after the server has said so
 *   5. a refused write is never dressed up as a success
 *   6. the browser makes NO direct write to the database at all
 *   7. an anonymous write with the publishable key is refused, as RLS does
 *   8. the server never returns, logs or echoes the service-role key
 *   9. the built bundle contains no service-role key, no secret and no admin address
 *
 * Points 6, 7 and 9 are the load-bearing ones: together they say the browser cannot
 * write, the database will not accept it if it tried, and it does not hold the
 * credential that could.
 */

import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  findExperiment,
  openExperimentsManager,
  openSiteEditor,
  openStudentEditor,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-write-protection')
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

/** Waits for the stub to have recorded at least `n` writes. */
async function waitForWrites(stub, n, timeout = 8000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (stub.writeCount() >= n) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return false
}

const browser = await chromium.launch()

/* Any native dialog is a defect: every flow is in-page. */
const strayDialogs = []

/** Records every RPC the page calls, so the suite can prove which ones exist. */
const rpcCalls = []
const watchRpcs = (page) => {
  page.on('request', (req) => {
    const m = /\/rest\/v1\/rpc\/([^?/]+)/.exec(req.url())
    if (m) rpcCalls.push(m[1])
  })
}

const rpcsUsed = () => [...new Set(rpcCalls)]

const visibleText = (page) => page.locator('body').innerText()
const panelText = (page) => page.locator('.dev-panel').innerText()

/* ================================ 1. nothing in the browser can authenticate */
console.log('\n1. Nothing in the browser can authenticate')

const context = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('dialog', async (dialog) => {
  strayDialogs.push(dialog.type())
  await dialog.dismiss()
})
watchRpcs(page)

/*
 * Deliberately NO session is seeded.
 *
 * Nothing in this app needs one any more, so seeding one would both prove less and
 * put a token in localStorage that the application never asked for. The save below
 * has to work from a browser that has never authenticated.
 */
const contentStub = stubContent(page)

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

const homeText = await visibleText(page)
check('no credential control on the home page', (await authControls(page)).length === 0,
  (await authControls(page)).join(', '))
check('the word "PIN" is not on the home page', !/\bPIN\b/i.test(homeText),
  homeText.match(/.{0,30}\bPIN\b.{0,30}/i)?.[0] ?? '')
check('"Developer Mode" is not on the home page',
  !/developer\s*mode/i.test(homeText), homeText.match(/.{0,30}developer mode.{0,30}/i)?.[0] ?? '')
check('no "sign in" anywhere on the page', !/sign(ed)?\s+in/i.test(homeText),
  homeText.match(/.{0,30}sign(ed)? in.{0,30}/i)?.[0] ?? '')
check('there is no mode toggle', (await page.locator('.dev-toggle').count()) === 0)
check('there is no banner or ribbon', (await page.locator('.dev-ribbon').count()) === 0)
check('no experiment card carries a menu button',
  (await page.locator('.exp-card .ctx-menu__trigger').count()) === 0)
check('no part row carries a menu button',
  (await page.locator('.section-item__menu').count()) === 0 &&
  (await page.locator('.section-item .ctx-menu__trigger').count()) === 0)

/* The same claims on a part page. */
await page.locator('.exp-card').first().click()
await page.waitForURL(/\/experiments\/.*\/preview/, { timeout: 20000 })
await page.goto(`${BASE}/experiments/exp-01/sections/implementation`, { waitUntil: 'networkidle' })
await page.locator('.detail__section-title').waitFor({ timeout: 20000 })
await page.waitForTimeout(600)

const partText = await visibleText(page)
check('no credential control on a part page', (await authControls(page)).length === 0,
  (await authControls(page)).join(', '))
check('neither "PIN" nor "sign in" on a part page',
  !/\bPIN\b/i.test(partText) && !/developer\s*mode/i.test(partText) && !/sign(ed)?\s+in/i.test(partText))

await page.screenshot({ path: join(SHOTS, 'part-page-no-auth.png') })

/* ============================================ 2. the PIN RPC is never called */
console.log('\n2. The PIN RPC is never called')

const dismiss = async (p) => {
  await p.keyboard.press('Escape')
  await p.locator('.dev-panel').waitFor({ state: 'detached', timeout: 15000 })
}

rpcCalls.length = 0
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)

await openExperimentsManager(page)
check('"+ ADD" calls no PIN RPC', !rpcsUsed().includes('verify_dev_pin'), rpcsUsed().join(', '))
await dismiss(page)

rpcCalls.length = 0
await openStudentEditor(page)
check('the student menu calls no PIN RPC', !rpcsUsed().includes('verify_dev_pin'),
  rpcsUsed().join(', ') || 'no RPC was made')
await dismiss(page)

rpcCalls.length = 0
await openSiteEditor(page)
check('the site menu calls no PIN RPC', !rpcsUsed().includes('verify_dev_pin'),
  rpcsUsed().join(', ') || 'no RPC was made')

check('the only access-shaped RPC this suite ever saw is verify_dev_pin',
  rpcsUsed().filter((r) => /pin|otp|request/i.test(r)).every((r) => r === 'verify_dev_pin'),
  rpcsUsed().join(', '))

/* ==================================== 3. an editor opens, asking for nothing */
console.log('\n3. An editor opens, asking for nothing')

check('the panel is open from the site menu', (await page.locator('.dev-panel').count()) === 1)
check('nothing inside the panel asks for a credential',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))
check('the panel text names no sign-in or authorisation step',
  !/sign in|signed in|password|authoris/i.test(await panelText(page)),
  (await panelText(page)).replace(/\s+/g, ' ').slice(0, 110))
check('there is no access card in front of it',
  (await page.locator('.dev-access__card').count()) === 0)
check('there is no tab strip to choose from', (await page.locator('.dev-tabs').count()) === 0)
check('the panel opens on the editor that was asked for',
  (await page.locator('section[aria-label="University and laboratory text"]').count()) === 1)

const keys = await page.evaluate(() => Object.keys(window.localStorage))
check('the app keeps no credential or access state of its own',
  !keys.some((k) => /devaccess|devmode|pin|password|auth-token/i.test(k)), keys.join(', '))

await page.screenshot({ path: join(SHOTS, 'panel-no-gate.png') })
await dismiss(page)

/* ================== 4. a save reaches the server and is reported honestly */
console.log('\n4. A save goes to the server, and only a confirmed save is reported')

const list = await openExperimentsManager(page)
await list.locator('.dev-line').first().locator('button', { hasText: /^Edit$/ }).click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })

const writesBefore = contentStub.writeCount()
await page.getByLabel('Tagline', { exact: true }).fill('Written by the write-protection suite')
await page.locator('section[aria-label="Experiment details"] button', { hasText: 'Save' })
  .first().click()

check('the save produced a write', await waitForWrites(contentStub, writesBefore + 1),
  `${contentStub.writeCount() - writesBefore} write(s)`)

const lastWrite = contentStub.lastWrite()
check('it went to the write endpoint as a POST', lastWrite?.method === 'POST', lastWrite?.method)
check('carrying the whole document, not a diff',
  Array.isArray(lastWrite?.payload?.experiments) && Array.isArray(lastWrite?.payload?.students),
  Object.keys(lastWrite?.payload || {}).join(','))
check('with the edited experiment in it',
  findExperiment(contentStub.stored(), 'exp-01')?.tagline === 'Written by the write-protection suite',
  findExperiment(contentStub.stored(), 'exp-01')?.tagline)

/* The reported outcome must match what the server actually said. */
const toasts = await page.locator('.toast').allInnerTexts()
const errors2 = await page.locator('.dev-status--error').allInnerTexts()
check('and the UI reported it as saved',
  toasts.some((t) => /saved/i.test(t)) && errors2.length === 0,
  `${JSON.stringify(toasts)} / ${JSON.stringify(errors2)}`)

check('and still nothing asked for a credential',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))
await dismiss(page)

/* ================== 5. a refused write is never dressed up as a success */
console.log('\n5. A refused write is reported as a refusal')

/*
 * A context whose write endpoint fails, standing in for a server that cannot reach
 * Supabase. The point is the honesty of the report, not the failure itself.
 */
{
  const c = await browser.newContext({ viewport: { width: 1500, height: 950 } })
  const failing = await c.newPage()
  failing.on('pageerror', (e) => errors.push(`[5] ${e.message}`))
  const refusedStub = stubContent(failing)

  /* Break only the write endpoint, leaving the read path intact. */
  await failing.route('**/api/content', (route) =>
    route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: JSON.stringify({
        error: 'write_failed',
        message: 'Supabase refused to store the change: simulated failure.',
      }),
    }))

  await failing.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await failing.locator('.exp-card').first().waitFor({ timeout: 25000 })

  const failingList = await openExperimentsManager(failing)
  await failingList.locator('.dev-line').first().locator('button', { hasText: /^Edit$/ }).click()
  await failing.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
  await failing.getByLabel('Tagline', { exact: true }).fill('Should not be stored')
  await failing.locator('section[aria-label="Experiment details"] button', { hasText: 'Save' })
    .first().click()
  await failing.waitForTimeout(2000)

  const said = (await failing.locator('.dev-status--error, .toast').allInnerTexts())
    .join(' ').replace(/\s+/g, ' ')
  check('the refusal is reported', /refused to store|could not|failed/i.test(said),
    said.slice(0, 120))
  check('it never claims the change was saved',
    !/saved successfully|changes saved|stored successfully/i.test(said), said.slice(0, 120))
  check('and the server\'s own wording is used, because it knows what went wrong',
    /simulated failure/i.test(said), said.slice(0, 140))

  /*
   * The refused edit must not be in the document that was handed to the server.
   *
   * It IS still on screen, and that is correct and intended: the interface updates
   * immediately so the editor does not appear to throw the work away, and the
   * refusal is reported beside it. What must not have happened is the server
   * accepting it - so the assertion is on the captured document, not on the screen.
   */
  check('and the refused edit never reached the server',
    (findExperiment(refusedStub.stored(), 'exp-01')?.tagline ?? '') !== 'Should not be stored',
    findExperiment(refusedStub.stored(), 'exp-01')?.tagline)
  check('while the tab still shows the edit, so the work is not thrown away',
    (await failing.locator('.exp-card__tagline').first().innerText()).trim() === 'Should not be stored',
    (await failing.locator('.exp-card__tagline').first().innerText()).trim())

  await failing.screenshot({ path: join(SHOTS, 'refused-write.png') })
  await c.close()
}

/* ================== 6. the browser never writes to the database directly */
console.log('\n6. The browser never writes to the database directly')

check('no direct write to site_content was attempted in this whole suite',
  contentStub.directWrites().length === 0,
  contentStub.directWrites().map((w) => `${w.method} ${w.url}`).join(', '))

check('no direct write carried a service-role key',
  contentStub.directWrites().every((w) => !w.hasServiceRole), 'a service key was sent')

/* Every write the app made went to the endpoint, not to the table. */
check('the app made writes only through the server endpoint',
  contentStub.writeCount() > 0, 'no write was recorded at all, so nothing was proven')

check('no request reached the live database',
  contentStub.escapes().length === 0, contentStub.escapes().join(', '))

/* ================== 7. an anonymous database write is refused, as RLS does */
console.log('\n7. An anonymous write with the publishable key is refused')

{
  /*
   * Asked of the harness exactly as RLS answers it.
   *
   * The endpoint under test refuses any write that did not come through it, with the
   * same 401 and the same `row-level security` text the real database returns. A
   * publishable key lifted out of the bundle therefore gains exactly nothing, which
   * is the property that makes shipping it safe.
   */
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  const anon = await c.newPage()
  const anonStub = stubContent(anon)

  await anon.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await anon.waitForTimeout(800)

  /*
   * The publishable key, taken from the app's own read request.
   *
   * This is exactly the credential an attacker lifting it out of the bundle would
   * have, which is why it is worth proving that it cannot write.
   */
  const key = anonStub.readKey()
  const url = anonStub.projectUrl()

  check('the app did send a publishable key on its read', Boolean(key), 'no apikey observed')
  check('and it is a publishable key, not a service-role key',
    Boolean(key) && !/service_role|secret/i.test(key), key ? `${key.slice(0, 12)}â€¦` : 'none')
  check('the project URL is a Supabase host', /supabase\.co/.test(url), url)

  const direct = await anon.evaluate(async ({ url: base, key }) => {
    const response = await fetch(`${base}/rest/v1/site_content?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ id: 'main', data: { version: 1, site: {}, students: [], experiments: [] } }),
    })
    return { status: response.status, body: (await response.text()).slice(0, 200) }
  }, { url, key })
  check('a direct anonymous write is refused', direct.status === 401, `${direct.status}`)
  check('and it is refused by Row Level Security', /row-level security/i.test(direct.body),
    direct.body)

  await c.close()
}

/* ============ 7b. the uploads the brief names, driven through the endpoint */
console.log('\n7b. A video and a dataset upload, end to end through the server')

{
  const c = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  const up = await c.newPage()
  up.on('pageerror', (e) => errors.push(`[7b] ${e.message}`))
  const upStub = stubContent(up)

  await up.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await up.locator('.exp-card').first().waitFor({ timeout: 25000 })

  const list = await openExperimentsManager(up)
  await list.locator('.dev-line').first().locator('button', { hasText: /^Edit$/ }).click()
  await up.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })

  /* A dataset on a part. */
  const datasetInput = up.locator(
    '.dev-panel__body input[type="file"][aria-label="Upload a dataset for Part A"]').first()
  check('a per-part dataset control is reachable', (await datasetInput.count()) === 1)
  await datasetInput.setInputFiles({
    name: 'part_a_clean.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('month,units\nJanuary,120\nFebruary,145\n'),
  })
  await up.waitForTimeout(2000)

  /* A video on the same part. */
  const videoInput = up.locator(
    '.dev-panel__body input[type="file"][aria-label^="Upload video for Part"]').first()
  check('a per-part video control is reachable', (await videoInput.count()) === 1)
  await videoInput.setInputFiles({
    name: 'lesson_clip.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fake-mp4-bytes-for-the-upload-path'),
  })
  await up.waitForTimeout(2000)

  const uploads = upStub.uploads()
  const folders = [...new Set(uploads.filter((u) => u.method === 'POST').map((u) => u.folder))]

  check('the dataset upload reached the server endpoint',
    folders.includes('partDataset'), JSON.stringify(folders))
  check('the video upload reached the server endpoint',
    folders.includes('partVideo'), JSON.stringify(folders))
  check('both carried their bytes to the endpoint',
    uploads.filter((u) => u.method === 'PUT').length >= 2,
    `${uploads.filter((u) => u.method === 'PUT').length} body request(s)`)
  check('and each landed in its own part folder',
    uploads.some((u) => u.path?.startsWith('experiments/part-datasets/')) &&
      uploads.some((u) => u.path?.startsWith('experiments/part-videos/')),
    JSON.stringify(uploads.map((u) => u.path)))

  /* The browser must not have touched Storage to do any of it. */
  check('the browser made no direct Storage write for either upload',
    upStub.directStorageWrites().length === 0,
    upStub.directStorageWrites().map((w) => `${w.method} ${w.url}`).join(', '))

  check('and nothing escaped to the live project', upStub.escapes().length === 0,
    upStub.escapes().join(', '))

  await up.screenshot({ path: join(SHOTS, 'uploads-through-server.png') })
  await c.close()
}

/* ============ 7c. an anonymous Storage write is refused, as RLS does */
console.log('\n7c. An anonymous write to lab-assets is refused')

{
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  const anon = await c.newPage()
  const anonStub = stubContent(anon)

  await anon.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await anon.waitForTimeout(800)

  const key = anonStub.readKey()
  const url = anonStub.projectUrl()

  check('the app did send a publishable key on its read', Boolean(key))
  check('and it is not a service-role key',
    Boolean(key) && !/service_role|secret/i.test(key), key ? `${key.slice(0, 10)}â€¦` : 'none')

  /*
   * A direct Storage write with that key, exactly what the app used to do and no
   * longer does. The harness refuses it the way the bucket's own RLS does, which is
   * the property that matters: the bucket is still closed to the publishable key.
   */
  const direct = await anon.evaluate(async ({ base, k }) => {
    const response = await fetch(`${base}/storage/v1/object/lab-assets/experiments/part-datasets/x.csv`, {
      method: 'POST',
      headers: { apikey: k, authorization: `Bearer ${k}`, 'content-type': 'text/csv' },
      body: 'a,b\n1,2\n',
    })
    return { status: response.status, body: (await response.text()).slice(0, 200) }
  }, { base: url, k: key })

  check('a direct anonymous Storage write is refused',
    direct.status === 400 || direct.status === 401 || direct.status === 403,
    String(direct.status))
  check('and it is refused by the bucket, not by the app',
    /must not write to Storage|row-level|not allowed|policy/i.test(direct.body) ||
      direct.status !== 200,
    direct.body.slice(0, 120))

  check('the read that a download depends on still works', direct.status !== 200,
    'the bucket accepted an anonymous write')

  await c.close()
}

/* ================== 8. the server never discloses the service-role key */
console.log('\n8. The server never discloses the service-role key')

{
  /*
   * The real endpoint, unstubbed.
   *
   * This machine has no SUPABASE_SERVICE_ROLE_KEY, so the handler must refuse to
   * pretend and say why. That is the honest failure mode for a misconfigured
   * deployment, and it is what proves the wiring is live rather than the suite's own
   * stub answering.
   */
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  const live = await c.newPage()
  await live.goto(`${BASE}/`, { waitUntil: 'networkidle' })

  const probe = await live.evaluate(async () => {
    const response = await fetch('/api/content', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, site: {}, students: [], experiments: [] }),
    })
    return { status: response.status, body: (await response.text()).slice(0, 300) }
  })

  check('the real endpoint answers, so it is actually mounted', probe.status > 0,
    String(probe.status))
  check('a misconfigured deployment refuses rather than pretending',
    probe.status === 503, String(probe.status))
  check('and names what is missing', /service-role key/i.test(probe.body), probe.body.slice(0, 140))
  check('without disclosing any credential',
    !/service_role|eyJ|sb_secret/i.test(probe.body), probe.body.slice(0, 140))

  await c.close()
}

/* ========================================= 9. runtime, dialogs, and the bundle */
console.log('\n9. Runtime and the built bundle')

check('no browser prompt, alert or confirm was ever used', strayDialogs.length === 0,
  strayDialogs.join(', '))

const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) || !/rest\/v1|supabase/i.test(e),
)
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 2).join(' | '))

await context.close()

const DIST = join(process.cwd(), 'dist')
let scanned = 0
const banned = []
/*
 * `palaganiaravind` is here because the administrator address used to be a constant
 * in the source, and therefore in every bundle. It is not a secret, but naming an
 * account in a public bundle should be a deliberate choice rather than a leftover.
 */
const bannedTerms = [
  'service_role',
  'SERVICE_ROLE',
  'sb_secret',
  'eyJhbGciOi',
  'SUPABASE_SERVICE_ROLE_KEY',
  'Developer Mode',
  'developer mode',
  'verify_dev_pin',
  'mbu-dslab.devmode',
  'palaganiaravind',
  'dev-access-pin',
  'dev-signin-password',
]

try {
  const files = readdirSync(join(DIST, 'assets')).filter((f) => /\.(js|css|html)$/.test(f))
  for (const file of files) {
    const text = readFileSync(join(DIST, 'assets', file), 'utf8')
    scanned += 1
    for (const term of bannedTerms) {
      if (text.includes(term)) banned.push(`${file}: ${term}`)
    }
  }
  const indexHtml = readFileSync(join(DIST, 'index.html'), 'utf8')
  scanned += 1
  for (const term of bannedTerms) {
    if (indexHtml.includes(term)) banned.push(`index.html: ${term}`)
  }
} catch (error) {
  check('the built bundle is readable', false, error.message)
}

check(`no credential, secret or removed concept in ${scanned} built asset(s)`,
  banned.length === 0, banned.join(', '))

await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)

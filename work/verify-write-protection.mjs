/**
 * Write protection, and the absence of any way to authenticate.
 *
 *   node work/verify-write-protection.mjs
 *
 * This suite exists because the interface has no authentication at all. That is the
 * change most likely to go wrong quietly, so it is checked from the outside, over
 * the wire, rather than trusted:
 *
 *   1. there is no PIN field, no password field, no sign-in form and no sign-out
 *      control anywhere - on the public site, in the editor panel, or in the markup
 *   2. the wording "Developer Mode" and the word "PIN" appear nowhere readable
 *   3. the PIN RPC is never called, from any of the three ways into an editor
 *   4. no access or credential state is kept in localStorage by the app itself
 *   5. every editor opens immediately, with nothing in between
 *   6. on a browser the database would NOT accept, a save puts NOTHING on the wire
 *   7. and that refusal is stated honestly - never as a success, never as a loss
 *   8. on a browser it WOULD accept, the identical flow does put the write on the wire
 *   9. the built bundle carries no service-role key, no secret, no PIN string and no
 *      administrator address
 *
 * Points 6 and 8 are the load-bearing ones. They are what makes "remove the prompt"
 * safe: the prompt was never what authorised a write, so removing it must not change
 * what the database accepts. Asserting both halves is what shows it did not.
 *
 * Every request is answered locally. The content stub's escape guard refuses anything
 * that reaches the real project host, so a write cannot leave the machine even if a
 * step here is wrong, and the suite asserts that guard came back empty.
 */

import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  findExperiment,
  hasWritableSession,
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

/**
 * Waits for the stub to have recorded at least `n` writes.
 *
 * A save is chained through the same queue as every other one, so it lands a tick or
 * two after the button is pressed. Asserting on the count the instant it changes
 * would be a test of timing rather than of behaviour.
 */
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

/**
 * Records every RPC the page calls, so the suite can prove which ones exist.
 *
 * Only the path is kept. Request bodies may carry credentials, so they are neither
 * stored nor printed.
 */
const rpcCalls = []
const watchRpcs = (page) => {
  page.on('request', (req) => {
    const m = /\/rest\/v1\/rpc\/([^?/]+)/.exec(req.url())
    if (m) rpcCalls.push(m[1])
  })
}

const rpcsUsed = () => [...new Set(rpcCalls)]

/** The site-wide text a reader would see, and asks whether it mentions a mode. */
const visibleText = (page) => page.locator('body').innerText()

/** The panel's own text, which is what an editor would read. */
const panelText = (page) => page.locator('.dev-panel').innerText()

/* ==================================== 1. nothing asks for a credential, anywhere */
console.log('\n1. Nothing asks for a credential, anywhere')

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

const contentStub = stubContent(page)
await stubAdminAccess(page)

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

const homeText = await visibleText(page)
check('no credential control on the home page', (await authControls(page)).length === 0,
  (await authControls(page)).join(', '))
check('the word "PIN" is not on the home page', !/\bPIN\b/i.test(homeText),
  homeText.match(/.{0,30}\bPIN\b.{0,30}/i)?.[0] ?? '')
check('"Developer Mode" is not on the home page',
  !/developer\s*mode/i.test(homeText), homeText.match(/.{0,30}developer mode.{0,30}/i)?.[0] ?? '')
check('there is no mode toggle', (await page.locator('.dev-toggle').count()) === 0)
check('there is no banner or ribbon', (await page.locator('.dev-ribbon').count()) === 0)
check('no experiment card carries a menu button',
  (await page.locator('.exp-card__menu').count()) === 0 &&
  (await page.locator('.exp-card .ctx-menu__trigger').count()) === 0)
check('no part row carries a menu button',
  (await page.locator('.section-item__menu').count()) === 0 &&
  (await page.locator('.section-item .ctx-menu__trigger').count()) === 0)

/* The same claims again, on a part page rather than the home page. */
await page.locator('.exp-card').first().click()
await page.waitForURL(/\/experiments\/.*\/preview/, { timeout: 20000 })
await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
check('no part row carries a menu button on the overview page',
  (await page.locator('.section-item__menu').count()) === 0 &&
  (await page.locator('.section-item .ctx-menu__trigger').count()) === 0)
await page.locator('.section-item').first().click()
await page.waitForURL(/\/sections\//, { timeout: 20000 })
await page.waitForTimeout(700)

const partText = await visibleText(page)
check('no credential control on a part page', (await authControls(page)).length === 0,
  (await authControls(page)).join(', '))
check('"Developer Mode" is not on a part page', !/developer\s*mode/i.test(partText))
check('"PIN" is not on a part page', !/\bPIN\b/i.test(partText),
  partText.match(/.{0,30}\bPIN\b.{0,30}/i)?.[0] ?? '')

await page.screenshot({ path: join(SHOTS, 'part-page-no-auth.png') })

/* ================================ 2. the PIN RPC is never called, by anything */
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

/* ==================================== 3. an editor opens immediately */
console.log('\n3. An editor opens immediately')

check('the panel is open from the site menu', (await page.locator('.dev-panel').count()) === 1)
check('nothing inside the panel asks for a credential',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))
check('the panel text names no sign-in step',
  !/sign in|signed in|password|authoris/i.test(await panelText(page)),
  (await panelText(page)).replace(/\s+/g, ' ').slice(0, 110))
check('there is no separate access card in front of it',
  (await page.locator('.dev-access__card').count()) === 0)
check('there is no tab strip to choose from', (await page.locator('.dev-tabs').count()) === 0)
check('the panel opens on the editor that was asked for',
  (await page.locator('section[aria-label="University and laboratory text"]').count()) === 1)

const keys = await page.evaluate(() => Object.keys(window.localStorage))
check('the app keeps no credential or access state of its own',
  !keys.some((k) => /devaccess|devmode|pin|password/i.test(k)), keys.join(', '))

await page.screenshot({ path: join(SHOTS, 'panel-no-gate.png') })
await dismiss(page)

/* =========================== 4. on an unauthorised browser, nothing is sent */
console.log('\n4. On a browser the database would refuse, nothing is sent')

/*
 * A second context with the session withheld, so the refusal path is observed rather
 * than assumed. Everything else is identical to the context above - which is the
 * point: the interface does not differ, only what the database will accept.
 */
const anonContext = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const anon = await anonContext.newPage()
anon.on('pageerror', (e) => errors.push(e.message))
const anonStub = stubContent(anon)
await stubAdminAccess(anon, { session: false })

await anon.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await anon.waitForTimeout(1000)

check('the harness really did withhold the session',
  (await hasWritableSession(anon)) === false, 'a session was seeded after all')

/* Open each of the three editors on this browser: all must open, none may ask. */
await openStudentEditor(anon)
check('the student editor opens on an unauthorised browser',
  (await anon.locator('section[aria-label="Student details"]').count()) === 1)
check('and asks for nothing', (await authControls(anon)).length === 0,
  (await authControls(anon)).join(', '))
await dismiss(anon)

await openSiteEditor(anon)
check('the site editor opens on an unauthorised browser',
  (await anon.locator('section[aria-label="University and laboratory text"]').count()) === 1)
check('and asks for nothing', (await authControls(anon)).length === 0,
  (await authControls(anon)).join(', '))
await dismiss(anon)

const anonList = await openExperimentsManager(anon)
check('the management panel opens on an unauthorised browser',
  (await anonList.locator('.dev-line').count()) >= 3)
check('and asks for nothing', (await authControls(anon)).length === 0,
  (await authControls(anon)).join(', '))

/* Edit a field so there is something genuinely worth saving. */
const nameField = anon.locator('section[aria-label="Student details"] input').first()
await dismiss(anon)
await openStudentEditor(anon)
await anon.locator('section[aria-label="Student details"] input').first()
  .fill('Unauthorised Browser Student')
await anon.locator('section[aria-label="Student details"] button', { hasText: 'Save' })
  .first().click()
await anon.waitForTimeout(1800)

check('a save on an unauthorised browser puts NOTHING on the wire',
  anonStub.writeCount() === 0,
  `${anonStub.writeCount()} write(s) escaped: ${anonStub.writes().map((w) => w.method).join(', ')}`)

const said = (await anon.locator('.dev-status--error, .toast').allInnerTexts())
  .join(' ').replace(/\s+/g, ' ')
check('the refusal is reported', /not authorised|nothing was sent/i.test(said), said.slice(0, 110))
check('and it never claims to have saved',
  !/saved successfully|changes saved|stored successfully/i.test(said), said.slice(0, 110))
check('while saying the edit was not thrown away',
  /held rather than discarded|stands in this tab/i.test(said), said.slice(0, 150))

await anon.screenshot({ path: join(SHOTS, 'refused-without-session.png') })
await dismiss(anon)

check('no request reached the live database (unauthorised browser)',
  anonStub.escapes().length === 0, anonStub.escapes().join(', '))
await anonContext.close()

/* ==================== 5. on an authorised browser, the same flow does store */
console.log('\n5. On a browser the database accepts, the same flow does store')

check('the harness seeded a session on this browser',
  (await hasWritableSession(page)) === true, 'no session was seeded')

const list = await openExperimentsManager(page)
await list.locator('.dev-line').first().locator('button', { hasText: /^Edit$/ }).click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })

const writesBefore = contentStub.writeCount()
await page.getByLabel('Tagline', { exact: true }).fill('Written by the write-protection suite')
await page.locator('section[aria-label="Experiment details"] button', { hasText: 'Save' })
  .first().click()

check('the save produced a write', await waitForWrites(contentStub, writesBefore + 1),
  `${contentStub.writeCount() - writesBefore} write(s)`)

check('the write carried the edited experiment',
  findExperiment(contentStub.stored(), 'exp-01')?.tagline === 'Written by the write-protection suite',
  findExperiment(contentStub.stored(), 'exp-01')?.tagline)

check('and still nothing asked for a credential',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))

check('no request reached the live database (authorised browser)',
  contentStub.escapes().length === 0, contentStub.escapes().join(', '))

/* ================================================ 6. runtime and stray dialogs */
console.log('\n6. Runtime')

check('no browser prompt, alert or confirm was ever used', strayDialogs.length === 0,
  strayDialogs.join(', '))

const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) || !/rest\/v1|supabase/i.test(e),
)
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 2).join(' | '))

await context.close()

/* ================================================ 7. the built bundle contents */
console.log('\n7. The built bundle carries no credential')

const DIST = join(process.cwd(), 'dist')
let scanned = 0
const banned = []
/*
 * `palaganiaravind` is here because the administrator address used to be a constant
 * in the source, and therefore in every bundle. It is not a secret, but naming an
 * account in a public bundle is the kind of thing that should be a deliberate choice
 * rather than a leftover, and it no longer needs to be.
 */
const bannedTerms = [
  'service_role',
  'SERVICE_ROLE',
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

check(`no credential, removed concept or admin address in ${scanned} built asset(s)`,
  banned.length === 0, banned.join(', '))

await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
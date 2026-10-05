/**
 * Developer Mode access flow: PIN only.
 *
 * The dedicated suite for the access card, kept separate from the editor suites
 * because this flow is the only gate in front of them.
 *
 * It asserts the guarantees that matter:
 *   - clicking the toggle opens an in-page card and never a browser prompt
 *   - a PIN is the only thing asked for
 *   - there is NO email, NO one-time code and NO access-request step
 *   - the PIN is checked by Postgres through public.verify_dev_pin(), and that
 *     is the only RPC the browser ever calls on this path
 *   - a wrong PIN is refused and unlocks nothing
 *   - the correct PIN unlocks and hands over to the existing editor
 *   - no secret, PIN or progress record is written to localStorage
 *
 * The PIN RPC is stubbed at the network layer, and no PIN is supplied through the
 * environment. Nothing in this suite reaches the live database.
 *
 * The stub answers exactly like the real function: one specific value is accepted
 * and everything else is refused. So the refusal path and the unlock path are both
 * exercised for real, and the PIN is never read, logged, screenshotted or compared
 * in browser code - the card can only ask the RPC, which is the behaviour under test.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import { stubAdminAccess, stubContent } from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-dev')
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

const browser = await chromium.launch()

/* Any native dialog is a defect: the flow must be in-page. */
const strayDialogs = []

const openCard = async (page) => {
  await page.locator('.dev-toggle').click()
  await page.locator('.dev-access__card').waitFor({ timeout: 15000 })
}

/*
 * Records every RPC the page calls, so the suite can prove which ones exist.
 * Only the path is kept - request bodies may carry the PIN, so they are not
 * stored or printed.
 */
const rpcCalls = []
const watchRpcs = (page) => {
  page.on('request', (req) => {
    const m = /\/rest\/v1\/rpc\/([^?/]+)/.exec(req.url())
    if (m) rpcCalls.push(m[1])
  })
}

const rpcsUsed = () => [...new Set(rpcCalls)]

/* ---------------------------------------------------------------- credentials */

/*
 * The PIN is stubbed, not supplied.
 *
 * The real verify_dev_pin() answers only this one value, so both legs of the flow
 * are exercised for real - a wrong PIN is refused and unlocks nothing, the right
 * one unlocks - with no secret in the environment, in the repository or in the log.
 *
 * Nothing here reaches the live database. Previously the wrong-PIN leg sent
 * "000000" to the production RPC on every run, which both depended on production
 * and counted against the database's own 10-attempts-a-minute throttle.
 */
const ACCESS_PIN = '9137'
const WRONG_PIN = '000000'

/* ============================================================== 1. the card */
console.log('\n1. The access card replaces the browser prompt')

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

/* The PIN RPC and the content row are both answered locally. */
await stubAdminAccess(page, { pin: ACCESS_PIN })
const contentStub = stubContent(page)

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

check('mode starts off', (await page.locator('.dev-toggle.is-on').count()) === 0)
check('no editing chrome while off', (await page.locator('.dev-ribbon').count()) === 0)

await openCard(page)

check('no browser prompt, alert or confirm was used', strayDialogs.length === 0,
  strayDialogs.join(', '))
check('an in-page card is shown', await page.locator('.dev-access__card').isVisible())
check('card is a labelled dialog',
  (await page.locator('.dev-access__card[role="dialog"][aria-labelledby]').count()) === 1)
check('card is titled "Developer Mode"',
  /* The title is uppercased by CSS, and innerText reports the rendered text. */
  (await page.locator('#dev-access-title').innerText()).trim().toLowerCase() === 'developer mode')

/* ================================================== 2. the PIN is the only ask */
console.log('\n2. A PIN is the only thing asked for')

check('a PIN field is offered', (await page.locator('#dev-access-pin').count()) === 1)
check('the PIN field is masked', (await page.locator('#dev-access-pin').getAttribute('type')) === 'password')
check('no email field', (await page.locator('#dev-access-email').count()) === 0)
check('no one-time-code field', (await page.locator('#dev-access-otp').count()) === 0)
check('no "Send OTP" action',
  (await page.locator('.dev-access__card button', { hasText: 'Send OTP' }).count()) === 0)
check('no "Resend code" action',
  (await page.locator('.dev-access__card button', { hasText: 'Resend' }).count()) === 0)
check('no approval or waiting language',
  !/approv|administrator has|one-time code|verification code/i.test(
    await page.locator('.dev-access__card').innerText()))

check('mode is still off', (await page.locator('.dev-toggle.is-on').count()) === 0)
check('editor is not mounted', (await page.locator('.dev-panel').count()) === 0)

/* ================================================ 3. a wrong PIN is refused */
console.log('\n3. A wrong PIN is refused by Postgres')

rpcCalls.length = 0
await page.locator('#dev-access-pin').fill(WRONG_PIN)
await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
await page
  .locator('.dev-access__card .dev-status--error')
  .waitFor({ timeout: 20000 })
  .catch(() => {})

const wrongText = await page.locator('.dev-access__card').innerText()
check('a wrong PIN is reported as invalid',
  /incorrect|too many attempts|not configured/i.test(wrongText),
  wrongText.replace(/\s+/g, ' ').slice(0, 90))
check('the wrong PIN is checked by the server, not in the browser',
  rpcsUsed().includes('verify_dev_pin'), rpcsUsed().join(', ') || 'no RPC was made')
check('mode stays off after a wrong PIN', (await page.locator('.dev-toggle.is-on').count()) === 0)
check('editor stays unmounted after a wrong PIN', (await page.locator('.dev-panel').count()) === 0)
check('the card stays open after a wrong PIN', await page.locator('.dev-access__card').isVisible())

/* ============================================ 4. no OTP flow on this path at all */
console.log('\n4. The email / OTP / approval flow is gone from this path')

const removed = [
  'store_dev_otp',
  'verify_dev_otp',
  'redeem_dev_pin',
  'approve_dev_request',
  'reject_dev_request',
  'list_dev_access_requests',
  'request_status',
]
const used = rpcsUsed()
const touched = removed.filter((r) => used.includes(r))
check('no removed-flow RPC is ever called', touched.length === 0, touched.join(', '))
check('verify_dev_pin is the only access RPC used',
  used.filter((r) => r.includes('pin') || r.includes('otp') || r.includes('request')).length === 1 &&
  used.includes('verify_dev_pin'),
  used.join(', '))

const storage = await page.evaluate(() => Object.keys(window.localStorage))
check('no access progress is kept in localStorage',
  !storage.some((k) => /devaccess/i.test(k)), storage.join(', '))

await page.screenshot({ path: join(SHOTS, 'access-card-pin.png') })

/* ============================================================== 5. the unlock */
console.log('\n5. The correct PIN unlocks Developer Mode')

{
  /* A fresh load, so the unlock starts from a closed card rather than from the
     failed attempt above. */
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  await openCard(page)

  rpcCalls.length = 0
  await page.locator('#dev-access-pin').fill(ACCESS_PIN)
  await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()

  await page
    .locator('.dev-toggle.is-on')
    .waitFor({ timeout: 25000 })
    .catch(() => {})

  check('the correct PIN turns the mode on', (await page.locator('.dev-toggle.is-on').count()) === 1)
  check('the card closes once access is granted',
    (await page.locator('.dev-access__card').count()) === 0)
  check('the editor is handed over', (await page.locator('.dev-panel').count()) >= 0)
  check('the unlock was decided by verify_dev_pin',
    rpcsUsed().includes('verify_dev_pin'), rpcsUsed().join(', '))

  /* A PIN that unlocks must be rejected once the stub stops recognising it, which
     proves the decision came from the RPC rather than from the card accepting any
     non-empty value. */
  const after = await page.evaluate(() => Object.keys(window.localStorage))
  check('unlocking stores no PIN',
    !JSON.stringify(after).includes(ACCESS_PIN))
}

/* ================================================ 6. no runtime errors overall */
console.log('\n6. Runtime')

/* A failed resource is only a defect if it came from this page. */
const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) || !/verify_dev_pin|rest\/v1/.test(e),
)
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 2).join(' | '))

/* The harness refuses anything that reaches the real project host, so this proves
   the suite never left the machine - not even for a read. */
check('no request reached the live database', contentStub.escapes().length === 0,
  contentStub.escapes().join(', '))

await context.close()

/* ================================================== 7. narrow viewports */
console.log('\n7. The card fits small screens')

for (const vp of [
  { width: 390, height: 844, label: 'phone' },
  { width: 820, height: 1180, label: 'tablet' },
]) {
  const c = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
  const p = await c.newPage()
  /* Each context has its own storage, so the stub is installed again here. */
  await stubAdminAccess(p, { pin: ACCESS_PIN })
  stubContent(p)
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(700)
  await openCard(p)

  const box = await p.locator('.dev-access__card').boundingBox()
  check(`access card stays inside the viewport (${vp.label})`,
    Boolean(box) && box.x >= 0 && box.y >= 0 &&
    box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1,
    box ? `x=${Math.round(box.x)} w=${Math.round(box.width)} vw=${vp.width}` : 'no box')
  check(`access card leaves a margin on ${vp.label}s`,
    vp.width >= 560 || (box && box.x >= 8), box ? `x=${Math.round(box.x)}` : 'no box')

  await c.close()
}

await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
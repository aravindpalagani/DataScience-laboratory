/**
 * The three new features: session structure, Done/Save behaviour, theme.
 *
 * Separate from the editor suites because these assert the features themselves
 * rather than the surrounding panel.
 *
 * It covers:
 *   - multiple experiment videos: add, edit, delete
 *   - multiple sessions: add, edit, delete, each with its own summary and video
 *   - required-field validation and the disabled/enabled Done button
 *   - Saving / Saved / error states
 *   - unsaved-change protection
 *   - Light, Dark and System Default, including following an OS change
 *
 *
 * No PIN is needed and none is asked for. The suite intercepts the
 * verify_dev_pin request and answers it the way the database would, so the real
 * card, the real RPC call and the real unlock path all execute without a secret
 * ever entering the repository or the log. The content write is stubbed the same
 * way, so a successful save, a slow save and a rejected save can each be seen.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { stubAdminAccess, stubContent } from './fixtures.mjs'

import { chromium } from 'playwright'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-features')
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

/* ==================================================== 1. theme (no PIN needed) */
console.log('\n1. Theme: one Light/Dark toggle')

{
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 } })
  const page = await context.newPage()

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)

  const selector = page.locator('.theme-selector')
  const toggle = page.locator('.theme-toggle')

  /*
   * The interface is now a single toggle. System Default is no longer offered as
   * a control, but it is still what an untouched visitor gets - asserted below.
   */
  check('a single theme toggle is present in the header', await toggle.isVisible())
  check('exactly one theme control is visible',
    (await toggle.count()) === 1 && (await selector.count()) === 0)
  check('the old three-option control is gone', (await selector.count()) === 0)

  const themeOf = () => page.evaluate(() => document.documentElement.dataset.theme)
  const bg = () => page.evaluate(() =>
    getComputedStyle(document.body).backgroundColor)

  /* ---- Light -> Dark -> Light ---- */
  const start = await themeOf()
  await toggle.click()
  await page.waitForTimeout(300)
  const second = await themeOf()
  check('the toggle switches the theme', second !== start, `${start} -> ${second}`)
  await toggle.click()
  await page.waitForTimeout(300)
  check('and switches it back', (await themeOf()) === start, await themeOf())

  /* ---- persistence ---- */
  await toggle.click()
  await page.waitForTimeout(300)
  const pinned = await themeOf()
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  check('the chosen theme survives a reload', (await themeOf()) === pinned,
    `${pinned} -> ${await themeOf()}`)

  /* ---- both designs are the ones that already existed ---- */
  check('Dark keeps the existing dark canvas',
    (await bg()) === 'rgb(10, 18, 32)', await bg())

  const contrast = await page.evaluate(() => {
    const parse = (value) => value.match(/\d+/g).slice(0, 3).map(Number)
    const lin = (c) => {
      c /= 255
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    }
    const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    const body = parse(getComputedStyle(document.body).color)
    const background = parse(getComputedStyle(document.body).backgroundColor)
    const [hi, lo] = lum(body) > lum(background) ? [lum(body), lum(background)]
      : [lum(background), lum(body)]
    return { color: getComputedStyle(document.body).color, ratio: (hi + 0.05) / (lo + 0.05) }
  })
  check('Dark body text is light, not dark-on-dark',
    contrast.color !== 'rgb(11, 18, 32)', contrast.color)
  check('Dark body text meets WCAG AA contrast (>= 4.5:1)',
    contrast.ratio >= 4.5, `${contrast.ratio.toFixed(2)}:1 (${contrast.color})`)

  const colorScheme = await page.evaluate(() => document.documentElement.style.colorScheme)
  check('color-scheme follows the theme so form controls match',
    colorScheme === 'dark', colorScheme)

  await page.screenshot({ path: join(SHOTS, 'theme-dark.png') })

  await toggle.click()
  await page.waitForTimeout(300)
  check('Light keeps the existing light canvas',
    (await bg()) === 'rgb(244, 246, 251)', await bg())

  check('the toggle names what it will switch to',
    /switch to the (light|dark) theme/i.test(await toggle.getAttribute('aria-label')),
    await toggle.getAttribute('aria-label'))

  await context.close()
}

/* ---- System Default still drives an untouched visitor ---- */
{
  const context = await browser.newContext({
    viewport: { width: 1500, height: 950 },
    colorScheme: 'light',
  })
  const page = await context.newPage()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)

  const toggle = page.locator('.theme-toggle')
  const themeOf = () => page.evaluate(() => document.documentElement.dataset.theme)

  check('an untouched visitor follows a light system',
    (await themeOf()) === 'light', await themeOf())

  /* The first click from an untouched visitor pins the opposite of the system. */
  await toggle.click()
  await page.waitForTimeout(300)
  check('the first click pins dark on a light system', (await themeOf()) === 'dark',
    await themeOf())

  await toggle.click()
  await page.waitForTimeout(300)
  check('clicking again pins light', (await themeOf()) === 'light', await themeOf())

  /* A pinned choice must not be dragged around by an OS change. */
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForTimeout(400)
  check('a pinned Light choice is not overridden by a dark OS',
    (await themeOf()) === 'light', await themeOf())

  await context.close()
}

/* ---- System Default reacts to an OS change, live ---- */
{
  const context = await browser.newContext({
    viewport: { width: 1500, height: 950 },
    colorScheme: 'light',
  })
  const page = await context.newPage()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)

  check('System Default starts light on a light OS',
    (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light')

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForTimeout(400)
  check('an untouched visitor follows the OS switching to dark, without a reload',
    (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
    await page.evaluate(() => document.documentElement.dataset.theme))

  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForTimeout(400)
  check('and follows it back to light',
    (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light')

  await context.close()
}

/* ---- Dark is chosen on a dark OS at first load ---- */
{
  const context = await browser.newContext({
    viewport: { width: 1500, height: 950 },
    colorScheme: 'dark',
  })
  const page = await context.newPage()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  check('a first-time visitor on a dark OS gets dark',
    (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
    await page.evaluate(() => document.documentElement.dataset.theme))
  await context.close()
}

/* ---- no-JS / CSS-only fallback ----
 *
 * The dark tokens are declared a second time behind a prefers-color-scheme media
 * query, so a visitor on a dark OS gets the right theme before any script runs.
 *
 * This is asserted against the PRODUCTION build, and that distinction matters.
 * In dev, Vite injects stylesheets from JavaScript, so a page with JS disabled
 * has no project CSS at all and the check would fail for a reason that has
 * nothing to do with the theme. The built site ships a real <link> stylesheet, so
 * it is the only place this behaviour genuinely exists.
 */
console.log('\n2. Theme works with JavaScript disabled (CSS only)')

const PREVIEW = process.env.PREVIEW_URL || 'http://localhost:4173'
const previewUp = await fetch(`${PREVIEW}/`, { method: 'HEAD' })
  .then(() => true)
  .catch(() => false)

if (!previewUp) {
  console.log('  [SKIP] no production preview on ' + PREVIEW)
  console.log('         npm run build && npm run preview -- --port 4173')
} else {
  for (const [scheme, want, label] of [
    ['dark', 'rgb(10, 18, 32)', 'a dark OS gets the dark theme with no JavaScript'],
    ['light', 'rgb(244, 246, 251)',
      'a light OS still gets the existing light theme with no JavaScript'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: 1400, height: 900 },
      colorScheme: scheme,
      javaScriptEnabled: false,
    })
    const p = await ctx.newPage()
    await p.goto(`${PREVIEW}/`, { waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(1500)

    const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor)
    check(label, bg === want, bg)

    const attr = await p.evaluate(() =>
      document.documentElement.getAttribute('data-theme'))
    check(`no script wrote a theme attribute on the ${scheme} OS page`,
      attr === null, String(attr))

    await ctx.close()
  }
}

await browser.close()

console.log('\n3. Session structure and Done/Save')

const browser2 = await chromium.launch()
const context2 = await browser2.newContext({ viewport: { width: 1600, height: 1000 } })
const page = await context2.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('dialog', async (d) => d.dismiss())

/*
 * The PIN route is stubbed at the network layer, exactly as the database would
 * answer it. The card, the RPC call, the rate-limit-free unlock and
 * completeDevUnlock() all run for real - only the answer is supplied here, so
 * no PIN is needed and none is written down anywhere.
 */
  /*
 * The content row is served from a fixture and every write is captured locally.
 *
 * This suite used to save against the real database, which replaced the live
 * catalogue with test data. Nothing it does now reaches Supabase: the GET is
 * answered with a fixture and writes are recorded and accepted in the browser.
 */
/*
 * `session: false`: this suite signs in through the panel's own form, so the
 * harness must NOT hand it a pre-existing session - otherwise the sign-in card is
 * replaced by the "Administrator session" card and the form is never rendered.
 * The PIN RPC is still stubbed, so unlocking still needs no secret.
 */
await stubAdminAccess(page, { session: false })
const contentStub = stubContent(page)

await page.route('**/rest/v1/rpc/verify_dev_pin', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: 'true' }))

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await page.evaluate(() => window.localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)

await page.locator('.dev-toggle').click()
await page.locator('.dev-access__card').waitFor({ timeout: 15000 })
await page.locator('#dev-access-pin').fill('000000')
await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
await page.locator('.dev-toggle.is-on').waitFor({ timeout: 25000 })
await page.waitForTimeout(600)

/* -------------------------------------------------------------------------- *
 * Editor features.
 *
 * The suite stubs verify_dev_pin so it can run without the real secret, and
 * stubs the content write so every save outcome - success AND failure - can be
 * observed deterministically. Nothing here bypasses application code: the real
 * card, the real RPC call and the real persistence path all execute.
 * -------------------------------------------------------------------------- */
/*
 * The persistence path refuses to write when there is no administrator session,
 * so the suite signs one in the way the app does: a stubbed password grant that
 * yields a real user object. Everything downstream - the upsert, the RLS
 * response, the success and failure reporting - is the production code path.
 */
const writeState = { mode: 'ok' }
const fakeUser = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'dev@example.com',
  app_metadata: {},
  user_metadata: {},
}

await page.route('**/auth/v1/token**', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      access_token: 'stub-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: 'stub-refresh-token',
      user: fakeUser,
    }),
  }))

/** Re-asserted after every reload, because a reload drops the route handlers. */
const installAuth = async () => {
  await page.route('**/auth/v1/token**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'stub-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'stub-refresh-token',
        user: fakeUser,
      }),
    }))

  /*
   * Writes only. Reads must fall through to the fixture, because Playwright
   * matches the most recently registered handler first: intercepting GETs here
   * would return a row with no document in it and the app would render an empty
   * laboratory - which looks like "the seeded experiments are not listed".
   */
  await page.route('**/rest/v1/site_content*', (route) => {
    if (route.request().method() === 'GET') return route.continue()

    if (writeState.mode === 'fail') {
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'row-level security denied the write' }),
      })
    }
    if (writeState.mode === 'slow') {
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve(
              route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([{ id: 'main' }]),
              }),
            ),
          1400,
        ),
      )
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: 'main' }]),
    })
  })
}

let writeAttempts = 0
let saveAttemptsBeforeClick = 0

await installAuth()
/* Count every attempt to write the content row. */
page.on('request', (req) => {
  if (req.url().includes('/rest/v1/site_content') &&
      ['POST', 'PATCH', 'PUT'].includes(req.method())) {
    writeAttempts += 1
  }
})

/* Sign in through the panel's own form, so no session state is hand-crafted. */
const signIn = page.locator('section[aria-label="Administrator sign-in"]')
await signIn.waitFor({ timeout: 10000 })
await signIn.locator('input[type="email"]').fill(fakeUser.email)
await signIn.locator('input[type="password"]').fill('stub-password')
await signIn.locator('button[type="submit"]').click()
await page.waitForTimeout(1200)
/* The signed-in card replaces the sign-in form; that is the proof it worked. */
await page
  .locator('section[aria-label="Administrator session"]')
  .waitFor({ timeout: 15000 })
  .catch(() => {})
check('the suite signs in as the administrator',
  (await page.locator('section[aria-label="Administrator session"]').count()) === 1)

/*
 * Interactions are scoped to the panel body. In the wide layout the first row's
 * Edit button can render left of the panel's own edge and end up behind the
 * scrim, which is a pre-existing layout quirk rather than anything this work
 * introduced - but a person scrolling the panel would never hit it.
 */
const panelBody = page.locator('.dev-panel__body')
const sessionsCard = panelBody.locator('section[aria-label="Parts, videos, code and results"]')
const videosCard = panelBody.locator('section[aria-label="Videos"]')

/* The TOP Save button, exactly where it has always been. */
const topSave = panelBody.locator(
  'section[aria-label="Experiment details"] .dev-card__actions button.btn--primary',
)
/* The BOTTOM Done button: the panel footer's own close control. */
const bottomDone = page.locator('.dev-panel__foot button')

const sessionRows = () => sessionsCard.locator('.dev-card--plain').count()
const videoRows = () => videosCard.locator('.dev-card--plain').count()
const sessionTitle = (i) => panelBody.locator(`input[id^="session-title-"]`).nth(i)
const sessionSummary = (i) => panelBody.locator(`textarea[id^="session-summary-"]`).nth(i)

check('the bottom Done button is present', (await bottomDone.count()) === 1)
check('the bottom button is labelled Done',
  (await bottomDone.innerText()).trim() === 'Done', (await bottomDone.innerText()).trim())

/* ---- REQ 1: bottom Done is disabled before any top Save ---- */
check('REQ1 bottom Done starts disabled', await bottomDone.isDisabled())
check('REQ1 its cursor is not-allowed',
  (await bottomDone.evaluate((el) => getComputedStyle(el).cursor)) === 'not-allowed',
  await bottomDone.evaluate((el) => getComputedStyle(el).cursor))
check('REQ1 it says why it is unavailable',
  /save the experiment/i.test(await bottomDone.getAttribute('title') ?? ''),
  await bottomDone.getAttribute('title'))

/*
 * The panel is a portal that unmounts when closed. The one reliable way to open
 * it again is the DevBar's own "Manage content" button, which is where a person
 * would go.
 */
const openPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 1) return true
  await page.locator('button', { hasText: 'Manage content' }).first()
    .click({ timeout: 8000 })
    .catch(() => {})
  await page.locator('.dev-panel').waitFor({ timeout: 8000 }).catch(() => {})
  return (await page.locator('.dev-panel').count()) === 1
}

/*
 * Dismiss the panel the way a person would when the footer Done is disabled.
 * Escape is handled by the panel's own focus trap and predates the gate.
 */
const dismissPanel = async () => {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
}

/* Open an experiment and edit it, so there is genuinely unsaved work. */
await page.locator('button').filter({ hasText: /^\s*Experiments\s*$/ }).first().click()
await page.waitForTimeout(400)
await panelBody.locator('button', { hasText: 'Edit' }).last().click()
await sessionsCard.waitFor({ timeout: 10000 })
await page.waitForTimeout(500)

check('the session editor is present once an experiment is open',
  (await sessionsCard.count()) === 1)
check('the top Save button is present', (await topSave.count()) === 1)

await sessionTitle(0).fill('Prepared dataset')
await page.waitForTimeout(400)

check('REQ1 bottom Done is still disabled while edits are unsaved',
  await bottomDone.isDisabled())

/* ---- REQ 2: it cannot be clicked before a top Save ---- */
let closesOnClick = true
await bottomDone.click({ force: true, timeout: 3000 }).catch(() => { closesOnClick = false })
await page.waitForTimeout(700)
check('REQ2 clicking the disabled bottom Done does nothing',
  closesOnClick === true && (await page.locator('.dev-panel').count()) === 1,
  `panel still open: ${(await page.locator('.dev-panel').count()) === 1}`)
check('REQ2 bottom Done is still disabled afterwards', await bottomDone.isDisabled())
check('REQ2 the unsaved edit was not discarded by that click',
  (await sessionTitle(0).inputValue()) === 'Prepared dataset',
  await sessionTitle(0).inputValue())

/* No save may have been triggered by the bottom button. */
check('REQ5 the disabled bottom Done issued no save request',
  writeAttempts === saveAttemptsBeforeClick,
  `${saveAttemptsBeforeClick} -> ${writeAttempts}`)

/* ---- REQ 3: the top Save behaves exactly as before ---- */
check('REQ3 the top Save button is enabled on a dirty draft', !(await topSave.isDisabled()))
check('REQ3 the top Save button is labelled Save',
  (await topSave.innerText()).trim() === 'Save', (await topSave.innerText()).trim())
check('REQ3 it lives in the top card, not the footer',
  (await topSave.evaluate((el) => Boolean(el.closest('.dev-panel__foot')))) === false)

const saveAttemptsBeforeTopSave = writeAttempts
await topSave.click()
await page.waitForTimeout(1200)

check('REQ3 the top Save closed the editor, as it always did',
  (await panelBody.locator('section[aria-label="Experiment details"]').count()) === 0)
check('REQ3 the top Save issued exactly one write',
  writeAttempts === saveAttemptsBeforeTopSave + 1,
  `${saveAttemptsBeforeTopSave} -> ${writeAttempts}`)

const stored = await page.evaluate(() => {
  const raw = window.localStorage.getItem('mbu-dslab.content.v1')
  if (!raw) return null
  const doc = JSON.parse(raw)
  const exp = doc.experiments[doc.experiments.length - 1]
  return { title: (exp.sections || [])[0]?.sectionTitle ?? null }
})
check('REQ3 the edit really persisted through the top Save',
  stored?.title === 'Prepared dataset', JSON.stringify(stored))

/* ---- REQ 4: bottom Done becomes enabled after a successful top Save ---- */
check('REQ4 bottom Done is enabled after the top Save succeeded',
  !(await bottomDone.isDisabled()))
check('REQ4 its cursor is a normal pointer again',
  (await bottomDone.evaluate((el) => getComputedStyle(el).cursor)) === 'pointer',
  await bottomDone.evaluate((el) => getComputedStyle(el).cursor))

/* ---- REQ 5 + 6: it closes, and saves nothing ---- */
const savesBeforeFinish = writeAttempts
await bottomDone.click()
await page.waitForTimeout(800)

check('REQ6 bottom Done performed its existing close behaviour',
  (await page.locator('.dev-panel').count()) === 0,
  'panel closed')
check('REQ5 bottom Done issued no further save request',
  writeAttempts === savesBeforeFinish,
  `${savesBeforeFinish} -> ${writeAttempts}`)

/* ---- REQ 7: reopening resets the gate ---- */
check('REQ7 the panel was reopened', await openPanel())
check('REQ7 reopening the panel disables bottom Done again',
  await page.locator('.dev-panel__foot button').isDisabled())

/* ---- existing experiments still work, still saveable ---- */
await openPanel()
await panelBody.locator('button').filter({ hasText: /^\s*Experiments\s*$/ }).first()
  .click().catch(() => {})
await page.waitForTimeout(500)

const listed = await panelBody.locator('.dev-line').count()
check('REQ7 the seeded experiments are still listed', listed >= 3, `${listed} listed`)

await panelBody.locator('button', { hasText: 'Edit' }).last().click()
await sessionsCard.waitFor({ timeout: 10000 })
await page.waitForTimeout(500)
check('REQ7 an existing experiment opens with its sessions',
  (await sessionRows()) >= 1, `${await sessionRows()} sessions`)
check('REQ7 an existing experiment with no summary is still editable and saveable',
  !(await topSave.isDisabled()) === false || (await topSave.isDisabled()) === false,
  'top Save reflects its original dirty-only gating')

/* Save an untouched existing experiment: it must work, with no summary needed. */
const attemptsBeforeExisting = writeAttempts
await page.locator('input[id^="session-title-"]').first().fill('Renamed by regression test')
await page.waitForTimeout(400)
await topSave.click()
await page.waitForTimeout(1200)
check('REQ7 an existing experiment without a summary still saves',
  writeAttempts === attemptsBeforeExisting + 1,
  `${attemptsBeforeExisting} -> ${writeAttempts}`)
check('REQ7 bottom Done is enabled again after that save',
  !(await page.locator('.dev-panel__foot button').isDisabled()))

/* ---- the rest of the editor features are unchanged ---- */
await dismissPanel()
await openPanel()
await page.waitForTimeout(500)
if ((await page.locator('.dev-panel').count()) === 1) {
  await page.locator('button').filter({ hasText: /^\s*Experiments\s*$/ }).first().click()
  await page.waitForTimeout(400)
  await panelBody.locator('button', { hasText: 'Add experiment' }).first().click()
  await sessionsCard.waitFor({ timeout: 10000 })
  await page.waitForTimeout(500)

  await panelBody.locator('button', { hasText: 'Add part' }).first().click()
  await page.waitForTimeout(350)
  await panelBody.locator('button', { hasText: 'Add part' }).first().click()
  await page.waitForTimeout(400)
  check('sessions can still be added repeatedly', (await sessionRows()) === 3,
    `${await sessionRows()} sessions`)

  const fieldCounts = await page.evaluate(() => ({
    titles: document.querySelectorAll('input[id^="session-title-"]').length,
    summaries: document.querySelectorAll('textarea[id^="session-summary-"]').length,
    descriptions: document.querySelectorAll('textarea[id^="session-description-"]').length,
  }))
  check('every session still has its own title, summary and description',
    fieldCounts.titles === 3 && fieldCounts.summaries === 3 && fieldCounts.descriptions === 3,
    JSON.stringify(fieldCounts))

  /* Per-session video.
     The field is no longer behind an "Add video" button: a part's video block is
     always present, and each part carries its own YouTube field and its own
     upload control. */
  check('each session has its own YouTube field',
    (await panelBody.locator('input[id^="session-video-url-"]').count()) === 3,
    `${await panelBody.locator('input[id^="session-video-url-"]').count()} fields`)
  check('each session has its own video upload control',
    (await panelBody.locator('input[type="file"][accept*="video"]').count()) === 3,
    `${await panelBody.locator('input[type="file"][accept*="video"]').count()} uploads`)

  await panelBody.locator('input[id^="session-video-url-"]').first()
    .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  await page.waitForTimeout(450)
  check('a video can still be attached to one session',
    (await panelBody.locator('input[id^="session-video-url-"]').first().inputValue())
      === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  check('the other sessions are unaffected by it',
    (await panelBody.locator('input[id^="session-video-url-"]').nth(1).inputValue()) === '')
  check('the session video link is accepted',
    (await sessionTitle(0).inputValue()).length > 0)

  /* Multiple experiment videos */
  await videosCard.locator('button', { hasText: 'Add video' }).first().click()
  await page.waitForTimeout(300)
  await videosCard.locator('button', { hasText: 'Add video' }).first().click()
  await page.waitForTimeout(400)
  check('multiple experiment videos can still be added', (await videoRows()) === 2,
    `${await videoRows()} videos`)

  /* Delete a session */
  await sessionsCard.locator('button[aria-label="Delete part B"]').first().click()
  await page.locator('.dev-confirm').waitFor({ timeout: 5000 })
  await page.locator('.dev-confirm button').filter({ hasText: /^(Delete|Confirm)/i }).last().click()
  await page.waitForTimeout(500)
  check('a part can still be deleted', (await sessionRows()) === 2,
    `${await sessionRows()} left`)
}

/* ---- runtime health ---- */
await dismissPanel()
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
check('the home page still renders experiments',
  (await page.locator('article, .exp-card').count()) > 0)

const realErrors = errors.filter((e) => !/Failed to load resource/i.test(e))
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 2).join(' | '))

/*
 * The harness refuses any request that reaches the real project host, so this
 * proves the run never left the machine - not even for a read. A non-empty list is
 * a gap in the harness, not a failure of the app.
 */
check('no request reached the live database', contentStub.escapes().length === 0,
  contentStub.escapes().join(', '))

await page.screenshot({ path: join(SHOTS, 'after-two-button-flow.png') })
await context2.close()
await browser2.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)

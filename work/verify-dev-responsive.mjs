/**
 * Developer Mode responsiveness across breakpoints.
 *
 *   node work/verify-dev-responsive.mjs
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/*
 * Unlocks Developer Mode through the approved-PIN step, which is now the only
 * route into the editor.
 *
 * There is no bypass. The card resumes its step from localStorage, so seeding
 * the same key the real flow writes continues an approved request at the PIN
 * step, and the PIN is still verified by Postgres through redeem_dev_pin().
 *
 *   $env:DEV_ACCESS_REQUEST_ID = '<uuid of the approved request>'
 *   $env:DEV_ACCESS_PIN        = '<the PIN that was emailed>'
 */
const REQUEST_ID = process.env.DEV_ACCESS_REQUEST_ID
const ACCESS_PIN = process.env.DEV_ACCESS_PIN
const canUnlock = Boolean(REQUEST_ID && ACCESS_PIN)

const BASE = process.env.BASE_URL || 'http://localhost:4173'
const SHOTS = join(process.cwd(), 'work', 'shots-dev')
mkdirSync(SHOTS, { recursive: true })

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 780 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1280, height: 900 },
  { name: 'desktop', width: 1600, height: 1000 },
]

let pass = 0
let fail = 0
const failures = []

function check(name, ok, detail = '') {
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

/*
 * Developer Mode now opens only through an approved access request, so the
 * panel checks below need a real approved request and the PIN that was emailed
 * for it. Without them the suite reports what it did verify and stops.
 *
 *   $env:DEV_ACCESS_REQUEST_ID = '<uuid of the approved request>'
 *   $env:DEV_ACCESS_PIN        = '<the PIN that was emailed>'
 */
if (!canUnlock) {
  console.log('[SKIP] the editor checks need an approved access request.')
  console.log("  $env:DEV_ACCESS_REQUEST_ID = '<uuid of the approved request>'")
  console.log("  $env:DEV_ACCESS_PIN        = '<the PIN that was emailed>'")
  await browser.close()
  console.log(`\n${'='.repeat(50)}`)
  console.log(`${pass} passed, ${fail} failed`)
  console.log('Editor checks skipped - no approved access request supplied.')
  process.exit(fail ? 1 : 0)
}
/* Accepting the PIN opens the editor, so only click when it is not shown. */
const ensurePanel = async (page) => {
  if ((await page.locator('.dev-panel').count()) === 0) {
    await page.locator('.dev-ribbon button', { hasText: 'Manage content' }).click()
    await page.waitForTimeout(700)
  }
}

for (const vp of VIEWPORTS) {
  console.log(`\n${vp.name} (${vp.width}x${vp.height})`)
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
  const page = await context.newPage()
  /* Developer Mode no longer uses a browser prompt, so any dialog that appears
     is a defect. It is dismissed so a stray one cannot hang the run. */
  const strayDialogs = []
  page.on('dialog', async (dialog) => {
    strayDialogs.push(dialog.type())
    await dialog.dismiss()
  })

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)

  // Toggle must be reachable and not cover content.
  const toggle = page.locator('.dev-toggle')
  check('toggle visible', await toggle.isVisible())

  const toggleBox = await toggle.boundingBox()
  check('toggle sits inside the viewport',
    toggleBox.x >= 0 && toggleBox.y >= 0 &&
    toggleBox.x + toggleBox.width <= vp.width + 1 &&
    toggleBox.y + toggleBox.height <= vp.height + 1,
    JSON.stringify(toggleBox))

  /* The toggle opens the in-page access card; unlock it the way a person would. */
  await toggle.click()
  await page.locator('.dev-access__card').waitFor({ timeout: 15000 })

  const cardBox = await page.locator('.dev-access__card').boundingBox()
  check('access card stays inside the viewport',
    cardBox.x >= 0 && cardBox.y >= 0 &&
    cardBox.x + cardBox.width <= vp.width + 1 &&
    cardBox.y + cardBox.height <= vp.height + 1,
    JSON.stringify(cardBox))
  check('access card leaves a margin on phones', vp.width >= 560 || cardBox.x >= 8,
    `x=${cardBox.x}`)

  /* Resume an approved request at the PIN step and redeem the emailed PIN. */
  await page.evaluate(
    ([id]) =>
      window.localStorage.setItem(
        'mbu-dslab.devaccess.v1',
        JSON.stringify({ email: 'approved@mbu.edu.in', requestId: id, status: 'approved' }),
      ),
    [REQUEST_ID],
  )
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.locator('.dev-toggle').click()
  await page.locator('.dev-access__card').waitFor({ timeout: 15000 })
  await page.locator('#dev-access-pin').fill(ACCESS_PIN)
  await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
  await page.locator('.dev-panel').waitFor({ timeout: 25000 })
  await page.waitForTimeout(400)
  check('developer mode on', (await page.locator('.dev-toggle.is-open, .dev-toggle.is-on').count()) === 1)
  check('banner appears', (await page.locator('.dev-ribbon').count()) === 1)

  // Open the panel if the PIN did not already do so.
  await ensurePanel(page)
  await page.waitForTimeout(600)

  const sheet = await page.locator('.dev-panel__sheet').boundingBox()
  check('panel fits the viewport width', sheet.width <= vp.width + 1, `w=${sheet.width} vw=${vp.width}`)
  check('panel fits the viewport height', sheet.height <= vp.height + 1, `h=${sheet.height} vh=${vp.height}`)
  check('panel is pinned to the top of the viewport', Math.abs(sheet.y) <= 1, `y=${sheet.y}`)

  // No horizontal overflow anywhere while the editor is open.
  const panelOverflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }))
  check('no horizontal overflow with the panel open',
    panelOverflow.scrollW <= panelOverflow.clientW + 1,
    JSON.stringify(panelOverflow))

  // The body behind a modal must not scroll.
  const locked = await page.evaluate(() => getComputedStyle(document.body).overflow)
  check('background scroll locked', locked === 'hidden', locked)

  // Tabs must all be reachable.
  for (const tab of ['Experiments', 'Students', 'Site Text', 'Data']) {
    const visible = await page.locator('.dev-tab', { hasText: tab }).isVisible()
    check(`tab "${tab}" visible`, visible)
  }

  // Fill and edit the experiment form at this width.
  await page.locator('.dev-tab', { hasText: 'Experiments' }).click()
  await page.waitForTimeout(300)
  check('experiment list visible', (await page.locator('.dev-line').count()) >= 3)

  await page.locator('.dev-line').first().locator('button', { hasText: 'Edit' }).click()
  await page.waitForTimeout(500)
  check('editor opens with its fields', (await page.locator('.dev-input, .dev-textarea').count()) >= 5)

  const editorOverflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }))
  check('no horizontal overflow while editing',
    editorOverflow.scrollW <= editorOverflow.clientW + 1,
    JSON.stringify(editorOverflow))

  await page.screenshot({ path: join(SHOTS, `panel-${vp.name}.png`) })

  // Escape closes; scroll lock releases.
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  check('Escape closes the panel', (await page.locator('.dev-panel').count()) === 0)
  check('scroll lock released', (await page.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden')

  await context.close()
}

await browser.close()

console.log(`\n${'='.repeat(50)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log(`failed:\n - ${failures.join('\n - ')}`)
process.exit(fail ? 1 : 0)

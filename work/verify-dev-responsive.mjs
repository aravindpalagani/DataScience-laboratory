/**
 * Editing responsiveness across breakpoints.
 *
 *   node work/verify-dev-responsive.mjs
 *
 * What used to be measured here - a floating toggle, a tab strip, a floating PIN
 * card - no longer exists, so none of it is measured. What is measured is the
 * three things a person actually touches: the two remaining contextual menus, the
 * "+ ADD" management panel, and the sheet they open.
 *
 * At four widths, for each of them:
 *   - the trigger is inside the viewport and big enough to hit
 *   - the menu panel fits the viewport
 *   - the sheet fits both axes and stays pinned to the top
 *   - nothing overflows horizontally while it is open
 *   - the background does not scroll, and releases when it closes
 *   - Escape closes it
 *
 * The trigger grows on touch-sized viewports, so the minimum target is checked
 * against the width rather than against one hard-coded number.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  authControls,
  openExperimentsManager,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-dev')
mkdirSync(SHOTS, { recursive: true })

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 780 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1280, height: 900 },
  { name: 'desktop', width: 1600, height: 1000 },
]

/*
 * The target size the stylesheet actually provides at a given width.
 *
 * The trigger is 30px with a pointer and grows to 38px on touch-sized viewports, so
 * the expectation follows the same 640px breakpoint the stylesheet uses rather than
 * being guessed at per device.
 */
const targetFor = (width) => (width <= 640 ? 38 : 30)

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

/**
 * Waits for the sheet to stop moving.
 *
 * It slides in from the right, and every measurement below is a position. Measuring
 * mid-transition reports a panel that is still arriving as one whose controls are
 * off-screen - which is a true statement about the animation and a false one about
 * the layout. Waiting for the right edge to reach the viewport is what makes the
 * geometry assertions mean what they say.
 */
async function settled(page) {
  await page
    .waitForFunction(() => {
      const sheet = document.querySelector('.dev-panel__sheet')
      if (!sheet) return true
      return Math.abs(sheet.getBoundingClientRect().right - window.innerWidth) <= 1
    }, null, { timeout: 10000 })
    .catch(() => {})
  await page.waitForTimeout(200)
}

/** The sheet has to fit, be pinned to the top, and not overflow sideways. */
async function checkSheet(page, vp, label) {
  await settled(page)
  const sheet = await page.locator('.dev-panel__sheet').boundingBox()
  check(`${label}: sheet fits the viewport width`, sheet.width <= vp.width + 1,
    `w=${Math.round(sheet.width)} vw=${vp.width}`)
  check(`${label}: sheet fits the viewport height`, sheet.height <= vp.height + 1,
    `h=${Math.round(sheet.height)} vh=${vp.height}`)
  check(`${label}: sheet is pinned to the top`, Math.abs(sheet.y) <= 1, `y=${Math.round(sheet.y)}`)

  const overflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }))
  check(`${label}: no horizontal overflow with the panel open`,
    overflow.scrollW <= overflow.clientW + 1, JSON.stringify(overflow))

  const locked = await page.evaluate(() => getComputedStyle(document.body).overflow)
  check(`${label}: background scroll locked`, locked === 'hidden', locked)
}

/** Escape closes the panel and hands the page back. */
async function checkEscape(page, label) {
  await page.keyboard.press('Escape')
  await page.locator('.dev-panel').waitFor({ state: 'detached', timeout: 15000 })
  check(`${label}: Escape closes the panel`, (await page.locator('.dev-panel').count()) === 0)
  const locked = await page.evaluate(() => getComputedStyle(document.body).overflow)
  check(`${label}: scroll lock released`, locked !== 'hidden', locked)
}

/**
 * A trigger has to be inside the viewport and big enough to hit.
 *
 * The page is scrolled to the top and the trigger brought into view first, because
 * boundingBox() reports coordinates relative to the viewport and will happily
 * return a negative y for an element that is simply scrolled off the top. The
 * student card in particular sits far down a phone layout, so measuring it where it
 * happens to be would be measuring the scroll position, not the trigger.
 */
async function checkTrigger(page, selector, vp, label) {
  const trigger = page.locator(selector)
  check(`${label}: trigger is visible`, await trigger.isVisible())

  await page.evaluate(() => window.scrollTo(0, 0))
  await trigger.scrollIntoViewIfNeeded()
  await page.waitForTimeout(250)

  const box = await trigger.boundingBox()
  if (!box) {
    check(`${label}: trigger has a box`, false, 'no box')
    return null
  }
  check(`${label}: trigger sits inside the viewport`,
    box.x >= 0 && box.y >= 0 &&
      box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1,
    JSON.stringify(box))

  const min = targetFor(vp.width)
  check(`${label}: trigger is big enough to hit`,
    box.width >= min && box.height >= min,
    `${Math.round(box.width)}x${Math.round(box.height)}, needs ${min}`)
  return box
}

for (const vp of VIEWPORTS) {
  console.log(`\n${vp.name} (${vp.width}x${vp.height})`)
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: vp.width <= 640,
    isMobile: false,
  })
  const page = await context.newPage()
  await stubAdminAccess(page)
  const contentStub = stubContent(page)

  /* Editing must be reached in-page; any dialog that appears is a defect. */
  const strayDialogs = []
  page.on('dialog', async (dialog) => {
    strayDialogs.push(dialog.type())
    await dialog.dismiss()
  })

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.id-card').waitFor({ timeout: 25000 })

  /* -------- the two menus that exist: site, and student -------- */

  const menus = [
    { selector: '.uni-card__menu .ctx-menu__trigger', item: 'Edit site content', label: 'site menu' },
    { selector: '.id-card__menu .ctx-menu__trigger', item: 'Edit student', label: 'student menu' },
  ]

  for (const menu of menus) {
    await checkTrigger(page, menu.selector, vp, menu.label)

    await page.locator(menu.selector).click()
    await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
    const menuBox = await page.locator('.ctx-menu__panel').boundingBox()
    check(`${menu.label}: panel fits the viewport`,
      menuBox.x >= 0 && menuBox.x + menuBox.width <= vp.width + 1,
      `x=${Math.round(menuBox.x)} w=${Math.round(menuBox.width)} vw=${vp.width}`)

    await page.locator('.ctx-menu__item', { hasText: menu.item }).click()
    await page.locator('.dev-panel').waitFor({ timeout: 25000 })
    await page.waitForTimeout(600)

    check(`${menu.label}: the editor opens with nothing to answer`,
      (await authControls(page)).length === 0, (await authControls(page)).join(', '))
    check(`${menu.label}: the editor surface opens`, (await page.locator('.dev-panel').count()) === 1)
    check(`${menu.label}: there is no mode banner`, (await page.locator('.dev-ribbon').count()) === 0)
    check(`${menu.label}: there is no tab strip`, (await page.locator('.dev-tabs').count()) === 0)

    await checkSheet(page, vp, menu.label)
    await page.screenshot({ path: join(SHOTS, `panel-${menu.label.replace(' ', '-')}-${vp.name}.png`) })
    await checkEscape(page, menu.label)
  }

  /* -------- "+ ADD": the management list, then a blank new editor -------- */

  const addButton = await checkTrigger(page, '.btn--add', vp, 'the ADD button')
  if (addButton) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator('.btn--add').click()
    await page.locator('.dev-panel').waitFor({ timeout: 25000 })
    await page.locator('section[aria-label="Experiment list"]').waitFor({ timeout: 20000 })

    check('management: the list is showing',
      (await page.locator('section[aria-label="Experiment list"]').count()) === 1)
    await checkSheet(page, vp, 'management')
    await page.screenshot({ path: join(SHOTS, `panel-management-${vp.name}.png`) })

    /*
     * Every row's controls have to be reachable, not clipped off the right edge -
     * measured after the panel has finished arriving, for the reason above.
     */
    await settled(page)
    const rows = page.locator('section[aria-label="Experiment list"] .dev-line')
    const rowCount = await rows.count()
    check('management: there is a row per experiment', rowCount >= 3, `${rowCount} rows`)

    let clipped = 0
    for (let i = 0; i < rowCount; i += 1) {
      const edit = await rows.nth(i).locator('button', { hasText: /^Edit$/ }).boundingBox()
      const del = await rows.nth(i).locator('[aria-label^="Delete "]').boundingBox()
      if (!edit || !del || edit.x + edit.width > vp.width + 1 || del.x + del.width > vp.width + 1) {
        clipped += 1
      }
    }
    check('management: no row has its Edit or Delete clipped off-screen', clipped === 0,
      `${clipped} of ${rowCount} rows clipped`)

    /* The blank new-experiment form is the tallest thing in the panel. */
    await page.locator('section[aria-label="Experiment list"] button',
      { hasText: '+ Add new experiment' }).click()
    await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
    await page.waitForTimeout(500)

    check('new editor: the blank form is open',
      (await page.locator('section[aria-label="Experiment details"]').count()) === 1)
    await checkSheet(page, vp, 'new editor')
    await page.screenshot({ path: join(SHOTS, `panel-new-editor-${vp.name}.png`) })
    await checkEscape(page, 'new editor')
  }

  /* -------- the catalogue itself still lays out -------- */

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.exp-card').first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(400)

  const pageOverflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }))
  check('the home page does not overflow sideways',
    pageOverflow.scrollW <= pageOverflow.clientW + 1, JSON.stringify(pageOverflow))

  /* The experiment cards carry no menu, and they are still links. */
  check('no experiment card has a menu button',
    (await page.locator('.exp-card .ctx-menu__trigger').count()) === 0)
  const cardBox = await page.locator('.exp-card').first().boundingBox()
  check('an experiment card is a sane size at this width',
    cardBox.width > 0 && cardBox.width <= vp.width,
    `w=${Math.round(cardBox.width)} vw=${vp.width}`)

  await page.screenshot({ path: join(SHOTS, `home-${vp.name}.png`), fullPage: false })

  check('no request reached the live database', contentStub.escapes().length === 0,
    contentStub.escapes().join(', '))
  check('no browser dialog was used', strayDialogs.length === 0, strayDialogs.join(', '))

  await context.close()
}

await browser.close()

console.log(`\n${'='.repeat(50)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log(`failed:\n - ${failures.join('\n - ')}`)
process.exit(fail ? 1 : 0)
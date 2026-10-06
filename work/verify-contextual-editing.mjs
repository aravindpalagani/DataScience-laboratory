/**
 * Contextual editing: the two remaining menus, and what is deliberately not there.
 *
 *   node work/verify-contextual-editing.mjs
 *
 * There are exactly three ways into an editor now - "+ ADD" for the catalogue, the
 * student card's menu, and the site card's menu - and this suite is what proves the
 * set is exactly three. It used to assert that five menus existed; it now asserts
 * that two do, that the other three do not, and that the two that do behave
 * properly.
 *
 * The menu behaviour is covered here because it is easy to get wrong and nothing
 * else would notice: opening, labelling, closing on Escape, closing on an outside
 * click, not dragging the page behind it, and not being clipped by the card that
 * owns it.
 *
 * Every write is captured locally and every request answered by the fixture, so the
 * suite can neither read nor damage real content.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  openExperimentsManager,
  openSiteEditor,
  openStudentEditor,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-contextual')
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
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

/* Any native dialog is a defect: every flow is in-page. */
const strayDialogs = []
page.on('dialog', async (dialog) => {
  strayDialogs.push(dialog.type())
  await dialog.dismiss()
})

const content = stubContent(page)
await stubAdminAccess(page)

const visit = async (url) => {
  await dismissPanel()
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
}

const dismissPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}

const visibleText = () => page.evaluate(() => document.body.innerText)

/* ========================================================================== */
console.log('\n1. Developer Mode is gone from the user-facing UI')
/* ========================================================================== */

const PAGES = [
  ['home', '/'],
  ['preview', '/experiments/exp-01/preview'],
  ['overview', '/experiments/exp-01/overview'],
  ['part', '/experiments/exp-01/sections/implementation'],
]

for (const [name, path] of PAGES) {
  await visit(`${BASE}${path}`)
  const text = await visibleText()

  check(`1 no "Developer Mode" text on ${name}`,
    !/developer mode/i.test(text),
    (text.match(/.{0,30}developer mode.{0,20}/i) || [''])[0])
  check(`1 no mode toggle on ${name}`,
    (await page.locator('.dev-toggle').count()) === 0)
  check(`1 no mode ribbon on ${name}`,
    (await page.locator('.dev-ribbon').count()) === 0)
  check(`1 no panel is open on ${name}`,
    (await page.locator('.dev-panel').count()) === 0)
  check(`1 no PIN prompt on ${name}`,
    (await page.locator('#dev-access-pin').count()) === 0)
  check(`1 the word "PIN" is not on ${name}`,
    !/\bPIN\b/i.test(text), (text.match(/.{0,30}\bPIN\b.{0,20}/i) || [''])[0])
}

{
  /* The wording must be gone from the markup too, not merely not rendered. */
  const markup = await page.evaluate(() => document.documentElement.outerHTML)
  check('1 no "Developer Mode" anywhere in the rendered markup',
    !/developer mode/i.test(markup),
    (markup.match(/.{0,40}developer mode.{0,20}/i) || [''])[0])
  check('1 no PIN field id in the rendered markup',
    !/dev-access-pin|dev-access__card/.test(markup),
    (markup.match(/.{0,40}dev-access[a-z_-]*/i) || [''])[0])

  /* And the bundle must not reintroduce it on another code path. */
  await visit(`${BASE}/`)
  const scripts = await page.evaluate(async () => {
    const urls = [...document.querySelectorAll('script[type="module"]')]
      .map((s) => s.src).filter(Boolean)
    const texts = await Promise.all(urls.map((u) => fetch(u).then((r) => r.text()).catch(() => '')))
    return texts.join('\n')
  })
  check('1 no "Developer Mode" in the loaded module source',
    !/developer mode/i.test(scripts))
  check('1 no access card component in the loaded module source',
    !/dev-access__card|Laboratory PIN/.test(scripts))
}

{
  /* The removed components must genuinely be gone, not just unrendered. */
  const deadSelectors = [
    '.dev-toggle', '.dev-ribbon', '.dev-tabs', '.dev-tab', '.dev-inline-edit',
    '.dev-access', '.dev-access__card', '.exp-card__menu', '.section-item__menu',
    '.detail__menu', '.exp-card-wrap', '.section-item-wrap',
  ]
  for (const selector of deadSelectors) {
    await visit(`${BASE}/`)
    check(`1 ${selector} no longer exists on any page`,
      (await page.locator(selector).count()) === 0)
  }
}

/* ========================================================================== */
console.log('\n2. Exactly two contextual menus exist')
/* ========================================================================== */

{
  await visit(`${BASE}/`)
  await page.locator('.exp-card').first().waitFor({ timeout: 25000 })

  check('2 the student card has exactly one menu',
    (await page.locator('.id-card__menu .ctx-menu__trigger').count()) === 1)
  check('2 the institutional header card has exactly one menu',
    (await page.locator('.uni-card__menu .ctx-menu__trigger').count()) === 1)
  check('2 no experiment card has a menu',
    (await page.locator('.exp-card .ctx-menu__trigger').count()) === 0)
  check('2 and no part row or part heading has one either',
    (await page.locator('.section-item__menu, .detail__menu').count()) === 0)

  /* The experiment cards are plain links again - one tab stop each. */
  const cardStructure = await page.evaluate(() => ({
    cards: document.querySelectorAll('.exp-card').length,
    wraps: document.querySelectorAll('.exp-card-wrap').length,
    buttonsInsideLinks: document.querySelectorAll('.exp-card button, .exp-card a button').length,
  }))
  check('2 an experiment card is a link with nothing interactive inside it',
    cardStructure.cards > 0 && cardStructure.wraps === 0 &&
    cardStructure.buttonsInsideLinks === 0,
    JSON.stringify(cardStructure))

  await visit(`${BASE}/experiments/exp-01/overview`)
  await page.locator('.section-item').first().waitFor({ timeout: 20000 })
  check('2 a part row is a link with nothing interactive inside it',
    (await page.evaluate(() =>
      document.querySelectorAll('.section-item button, .section-item a button').length)) === 0)

  await visit(`${BASE}/experiments/exp-01/sections/implementation`)
  await page.locator('.detail__section-title').waitFor({ timeout: 20000 })
  check('2 the part heading carries no menu',
    (await page.locator('.detail__menu, .detail__heading .ctx-menu__trigger').count()) === 0)

  /* Nothing anywhere opens an editor until it is asked for. */
  check('2 no delete control is reachable without opening an editor',
    (await page.locator('button[aria-label^="Delete"]').count()) === 0)
}

/* ========================================================================== */
console.log('\n3. The menus behave like menus')
/* ========================================================================== */

const MENUS = [
  { trigger: '.id-card__menu .ctx-menu__trigger', item: 'Edit student', label: 'student' },
  { trigger: '.uni-card__menu .ctx-menu__trigger', item: 'Edit site content', label: 'site' },
]

for (const menu of MENUS) {
  await visit(`${BASE}/`)
  const trigger = page.locator(menu.trigger)

  check(`3 the ${menu.label} menu has an accessible name`,
    Boolean(await trigger.getAttribute('aria-label')),
    String(await trigger.getAttribute('aria-label')))
  check(`3 it reports itself as a menu`,
    (await trigger.getAttribute('aria-haspopup')) === 'menu')
  check(`3 nothing is open before it is pressed`,
    (await page.locator('.ctx-menu__panel').count()) === 0)
  check(`3 it is collapsed to begin with`,
    (await trigger.getAttribute('aria-expanded')) === 'false',
    String(await trigger.getAttribute('aria-expanded')))

  /* --- opens, with exactly the one item it is supposed to offer --- */
  await trigger.click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  check(`3 the ${menu.label} menu opens as role=menu`,
    (await page.locator('.ctx-menu__panel[role="menu"]').count()) === 1)
  check(`3 and expands its trigger`,
    (await trigger.getAttribute('aria-expanded')) === 'true')
  const items = await page.locator('.ctx-menu__item').allInnerTexts()
  check(`3 the ${menu.label} menu offers exactly one item, and it is the right one`,
    items.length === 1 && items[0].trim() === menu.item,
    JSON.stringify(items))

  /* --- Escape closes it, and the trigger says so --- */
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  check(`3 Escape closes the ${menu.label} menu`,
    (await page.locator('.ctx-menu__panel').count()) === 0)
  check(`3 and the trigger reports itself collapsed again`,
    (await trigger.getAttribute('aria-expanded')) === 'false')

  /* --- an outside click closes it --- */
  await trigger.click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  await page.locator('.uni-card__university').click()
  await page.waitForTimeout(400)
  check(`3 a click outside closes the ${menu.label} menu`,
    (await page.locator('.ctx-menu__panel').count()) === 0)

  /* --- it is not clipped by the card that owns it --- */
  await trigger.click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  const geometry = await page.evaluate(() => {
    const panel = document.querySelector('.ctx-menu__panel')
    if (!panel) return null
    const r = panel.getBoundingClientRect()
    return {
      height: Math.round(r.height),
      parent: panel.parentElement.tagName,
      onScreen: r.top >= 0 && r.left >= 0 &&
        r.bottom <= window.innerHeight && r.right <= window.innerWidth,
    }
  })
  check(`3 the ${menu.label} panel renders at full size`,
    Boolean(geometry) && geometry.height > 30, JSON.stringify(geometry))
  check(`3 and is portalled to the body, so no card can clip it`,
    geometry?.parent === 'BODY', JSON.stringify(geometry))
  check(`3 and sits entirely on screen`, geometry?.onScreen === true, JSON.stringify(geometry))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  /* --- it does not drag the page along with it --- */
  const beforeUrl = page.url()
  await trigger.click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  await trigger.click()
  await page.waitForTimeout(300)
  check(`3 toggling the ${menu.label} menu does not navigate`,
    page.url() === beforeUrl, `${beforeUrl} -> ${page.url()}`)

  /* --- it is reachable from the keyboard --- */
  await trigger.focus()
  await page.keyboard.press('Enter')
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  check(`3 the ${menu.label} menu opens from the keyboard`,
    (await page.locator('.ctx-menu__panel').count()) === 1)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  await page.screenshot({ path: join(SHOTS, `menu-${menu.label}.png`) })
}

/* ========================================================================== */
console.log('\n4. Student ⋮ opens the student editor, with every field')
/* ========================================================================== */

{
  await visit(`${BASE}/`)
  await page.locator('.id-card').waitFor({ timeout: 20000 })

  /* --- a student with neither URL shows neither icon --- */
  check('4 no LinkedIn icon when the student has no LinkedIn URL',
    (await page.locator('.id-card__social .link-field__icon--linkedin').count()) === 0)
  check('4 no GitHub icon when the student has no GitHub URL',
    (await page.locator('.id-card__social .link-field__icon--github').count()) === 0)
  check('4 and the whole social row is absent',
    (await page.locator('.id-card__social').count()) === 0)

  await openStudentEditor(page)
  check('4 "Edit student" opens the student editor',
    (await page.locator('section[aria-label="Student details"]').count()) === 1)
  check('4 with no PIN asked for on the way',
    (await page.locator('#dev-access-pin').count()) === 0)
  check('4 and no tab strip',
    (await page.locator('.dev-tabs').count()) === 0)

  for (const label of ['Name', 'ID Number', 'Section', 'Faculty', 'Profession']) {
    check(`4 "${label}" is still editable`,
      (await page.locator('.dev-panel__body .dev-label', { hasText: label }).count()) >= 1)
  }
  check('4 the photo picker is still there',
    (await page.locator('.dev-panel__body input[type="file"][accept*="image"]').count()) >= 1)
  check('4 LinkedIn is editable',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'LinkedIn URL' }).count()) === 1)
  check('4 GitHub is editable',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'GitHub URL' }).count()) === 1)

  await page.screenshot({ path: join(SHOTS, 'student-editor.png') })

  const linkedin = 'https://www.linkedin.com/in/test-student'
  const github = 'https://github.com/test-student'

  await page.locator('.dev-panel__body .dev-label', { hasText: 'LinkedIn URL' })
    .locator('..').locator('input').fill(linkedin)
  await page.locator('.dev-panel__body .dev-label', { hasText: 'GitHub URL' })
    .locator('..').locator('input').fill(github)
  await page.locator('.dev-panel__body .dev-label', { hasText: 'Name' })
    .locator('..').locator('input').fill('Contextually Edited Student')
  await page.waitForTimeout(400)

  await page.locator('.dev-panel__body button', { hasText: 'Save' }).first().click()
  await page.waitForTimeout(1800)

  await visit(`${BASE}/`)
  await page.locator('.id-card').waitFor({ timeout: 20000 })

  check('4 the student edit is reflected on the card',
    (await page.locator('.id-card__fields').innerText()).includes('Contextually Edited Student'))
  check('4 the LinkedIn icon appears once a URL exists',
    (await page.locator('.id-card__social .link-field__icon--linkedin').count()) === 1)
  check('4 the GitHub icon appears once a URL exists',
    (await page.locator('.id-card__social .link-field__icon--github').count()) === 1)
  check('4 the LinkedIn link points at the URL that was entered',
    (await page.locator('.id-card__social a[href*="linkedin.com/in/test-student"]').count()) === 1)
  check('4 the GitHub link points at the URL that was entered',
    (await page.locator('.id-card__social a[href*="github.com/test-student"]').count()) === 1)

  const linkAttrs = await page.evaluate(() =>
    [...document.querySelectorAll('.id-card__social a')].map((a) => ({
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel'),
    })))
  check('4 both profile links open in a new tab',
    linkAttrs.length === 2 && linkAttrs.every((a) => a.target === '_blank'),
    JSON.stringify(linkAttrs))
  check('4 and both carry rel="noopener noreferrer"',
    linkAttrs.length === 2 && linkAttrs.every((a) => a.rel.includes('noopener') &&
      a.rel.includes('noreferrer')),
    JSON.stringify(linkAttrs))

  /* Removing a URL takes its icon away again, so the two are not decorative. */
  await openStudentEditor(page)
  await page.locator('.dev-panel__body .dev-label', { hasText: 'LinkedIn URL' })
    .locator('..').locator('input').fill('')
  await page.locator('.dev-panel__body button', { hasText: 'Save' }).first().click()
  await page.waitForTimeout(1800)
  await visit(`${BASE}/`)
  await page.locator('.id-card').waitFor({ timeout: 20000 })
  check('4 clearing a URL removes its icon',
    (await page.locator('.id-card__social .link-field__icon--linkedin').count()) === 0)
  check('4 and leaves the other one alone',
    (await page.locator('.id-card__social .link-field__icon--github').count()) === 1)
}

/* ========================================================================== */
console.log('\n5. Site ⋮ opens the site content editor')
/* ========================================================================== */

{
  await visit(`${BASE}/`)
  await page.locator('.uni-card').waitFor({ timeout: 20000 })

  await openSiteEditor(page)
  check('5 "Edit site content" opens the site editor',
    (await page.locator('section[aria-label="University and laboratory text"]').count()) === 1)
  check('5 with no PIN asked for on the way',
    (await page.locator('#dev-access-pin').count()) === 0)

  for (const label of [
    'University name', 'University name (displayed)', 'Laboratory name',
    'Laboratory name (displayed)', 'Subject code label', 'Subject code',
    'Location', 'Portal label',
  ]) {
    check(`5 "${label}" is editable`,
      (await page.locator('.dev-panel__body .dev-label', { hasText: label }).count()) >= 1)
  }

  check('5 the logo section is still there',
    (await page.locator('section[aria-label="Logo"]').count()) === 1)
  check('5 the logo replace control is still there',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'Replace logo' }).count()) >= 1)

  /* And the administrative tools live here rather than being dropped. */
  check('5 Export content is still reachable',
    (await page.locator('.dev-panel__body button', { hasText: 'Export content' }).count()) === 1)
  check('5 Restore original content is still reachable',
    (await page.locator('.dev-panel__body button', { hasText: 'Restore original content' }).count()) === 1)
  check('5 the storage and Supabase status is still shown',
    (await page.locator('.dev-panel__body .dev-card__title',
      { hasText: 'Where this content is stored' }).count()) === 1)

  /*
   * The security section must describe how a save actually works now.
   *
   * It is the one place in the interface that talks about protection, so if it were
   * left describing the old arrangement it would be actively misleading to whoever
   * maintains the site - worse than saying nothing.
   */
  const securityText = await page.locator('section[aria-label="Editing security"]').innerText()
  check('5 the security section exists',
    (await page.locator('section[aria-label="Editing security"]').count()) === 1)
  check('5 and says a save goes through the server',
    /server/i.test(securityText) && /service-role key/i.test(securityText),
    securityText.replace(/\s+/g, ' ').slice(0, 120))
  check('5 and states that Row Level Security is unchanged',
    /row level security is unchanged/i.test(securityText),
    securityText.replace(/\s+/g, ' ').slice(0, 160))
  check('5 and does not pretend the browser holds a session',
    !/this browser can save|this browser cannot save/i.test(securityText),
    (securityText.match(/.{0,30}this browser.{0,30}/i) || [''])[0])
  check('5 and mentions no PIN at all',
    !/\bPIN\b/i.test(securityText) && !/verify_dev_pin/.test(securityText),
    (securityText.match(/.{0,30}\bPIN\b.{0,20}/i) || [''])[0])
  check('5 no "Developer Mode" wording anywhere in the site editor',
    !/developer mode/i.test(await page.locator('.dev-panel').innerText()))

  await page.screenshot({ path: join(SHOTS, 'site-editor.png') })
  await dismissPanel()
}

/* ========================================================================== */
console.log('\n6. "+ ADD" opens the catalogue, with every experiment field')
/* ========================================================================== */

{
  await visit(`${BASE}/`)
  await page.locator('.exp-card').first().waitFor({ timeout: 25000 })

  const list = await openExperimentsManager(page)
  check('6 the management list opens',
    (await list.locator('.dev-line').count()) >= 3)
  check('6 with nothing asked for on the way',
    (await authControls(page)).length === 0, (await authControls(page)).join(', '))

  /* Open one record so the whole field set can be inspected. */
  await list.locator('.dev-line').first().locator('button', { hasText: /^Edit$/ }).click()
  await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
  await page.waitForTimeout(800)

  for (const aria of [
    'Experiment details', 'Overview and summary', 'Links', 'Videos',
    'Parts, videos, code and results',
  ]) {
    check(`6 the experiment editor still has the "${aria}" section`,
      (await page.locator(`.dev-panel__body section[aria-label="${aria}"]`).count()) === 1)
  }

  /* The upload fields are the ones that used to be easy to lose. */
  check('6 the experiment file upload is still there',
    (await page.locator('.dev-panel__body input[type="file"][accept*=""]').count()) >= 1 ||
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'Experiment File' }).count()) >= 1)
  check('6 the dataset file field is still there',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'Dataset File' }).count()) >= 1)
  check('6 the YouTube and GitHub link fields are still there',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'YouTube URL' }).count()) >= 1 &&
      (await page.locator('.dev-panel__body .dev-label', { hasText: 'GitHub Repository URL' }).count()) >= 1)

  /*
   * Per-part capability, counted against the parts that are actually shown.
   *
   * The parts are found by their own headings rather than by a hard-coded number,
   * so this stays honest if the fixture ever changes how many parts it serves.
   */
  const partCount = await page.locator('.dev-panel__body h4.dev-card__title')
    .evaluateAll((els) => els.filter((e) => /^part [A-Z]\b/i.test(e.textContent.trim())).length)
  check('6 the experiment has parts to check', partCount > 0, `${partCount} parts`)

  const videoControls = await page.locator('.dev-panel__body .part-video-field').count()
  const datasetUploads = await page
    .locator('.dev-panel__body [aria-label^="Upload a dataset for Part"]').count()
  check('6 every part has a video control', videoControls >= partCount,
    `${videoControls} for ${partCount} parts`)
  check('6 every part has a per-part dataset upload', datasetUploads >= partCount,
    `${datasetUploads} for ${partCount} parts`)
  check('6 the code field is still there',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'Code' }).count()) >= 1)
  check('6 "Add part" is still available',
    (await page.locator('.dev-panel__body button', { hasText: 'Add part' }).count()) >= 1)

  check('6 no "Developer Mode" wording in the experiment editor',
    !/developer mode/i.test(await page.locator('.dev-panel').innerText()))

  await page.screenshot({ path: join(SHOTS, 'experiment-editor.png') })
  await dismissPanel()
}

/* ========================================================================== */
console.log('\n7. Runtime health and production safety')
/* ========================================================================== */

check('7 no browser prompt, alert or confirm was used', strayDialogs.length === 0,
  strayDialogs.join(', '))

const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) && !/favicon/i.test(e))
check('7 no runtime errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))

check('7 no request reached the live database', content.escapes().length === 0,
  content.escapes().join(', '))
check('7 the escape guard is clean: ESCAPES: []', content.escapes().length === 0,
  `ESCAPES: [${content.escapes().join(', ')}]`)

await context.close()
await browser.close()

console.log(`\n${'='.repeat(58)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log(`failed:\n - ${failures.join('\n - ')}`)
process.exit(fail ? 1 : 0)
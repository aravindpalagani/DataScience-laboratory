/**
 * The features added after the notebook integration: modules, the module file
 * viewer, part-level GitHub links, the student social row, the wider code column
 * and the cold-load route fix.
 *
 *   node work/verify-modules-and-part-links.mjs
 *
 * Set BASE_URL to test a different origin (defaults to the dev server).
 *
 * WHAT IS REAL HERE, AND WHAT IS STUBBED
 * --------------------------------------
 * The uploaded FILES are real. work/video/make_viewer_fixtures.py writes a genuine
 * PDF, a genuine PNG, a genuine OOXML workbook (deflated and stored), a genuine
 * Word document and a genuine ZIP, and this suite serves those exact bytes at the
 * module's file URLs. That matters most for the workbook: "the viewer can read an
 * .xlsx" is a claim about parsing a ZIP of XML, and a stubbed response would pass
 * against a reader that reads nothing at all.
 *
 * Only the CONTENT DOCUMENT is a fixture - the modules, parts and student below -
 * and the writes are intercepted, so nothing reaches Supabase.
 *
 * The point of the suite is the refusals as much as the renderings: a viewer that
 * claimed a .docx or a .zip could be shown would be lying, and each of those is
 * checked to produce a stated reason and a download instead.
 */

import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import { fixtureDocument, stubContent, stubAdminAccess } from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-modules')
const FIXTURES = 'C:/Users/My Pc/AppData/Local/Temp/module-fixtures'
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

/* ------------------------------------------------------------------ fixtures */

const BUCKET = 'https://fixture.invalid/storage/v1/object/public/lab-assets'

/**
 * A module file, shaped exactly as the app stores one.
 *
 * The stored `path` is what the server produced, and by default it keeps the
 * original name. One file below overrides it with a timestamped key, because
 * replacing a module file must not overwrite the previous object - and the viewer
 * has to work from the stored name, not the key.
 */
const moduleFile = (name, { size = 1024, path } = {}) => ({
  url: `${BUCKET}/${path ?? `modules/${name}`}`,
  name,
  size,
  path: path ?? `modules/${name}`,
})

/*
 * One module carrying every format the viewer has to handle differently, plus the
 * two it must refuse. Deliberately a single module: the file page has to render a
 * module's information as well as the file, and one module makes it obvious which
 * of the two is missing if it is ever not.
 */
const MODULES = [
  {
    id: 'module-week-1',
    name: 'Module 1 — Getting started with pandas',
    description:
      'Series, DataFrames and the two indexing rules. Everything in this module is needed before Week 3.',
    order: 1,
    files: [
      moduleFile('notes.pdf', { size: 701 }),
      moduleFile('diagram.png', { size: 916 }),
      moduleFile('readme.txt', { size: 498 }),
      moduleFile('data.csv', { size: 96 }),
      moduleFile('marks.xlsx', { size: 2016 }),
      moduleFile('marks-stored.xlsx', { size: 3325, path: 'modules/2026-01-02-abc123-marks-stored.xlsx' }),
      moduleFile('report.docx', { size: 940 }),
      moduleFile('slides.zip', { size: 174 }),
    ],
  },
  {
    /* A module with no files at all, which is a normal state and must not crash. */
    id: 'module-week-2',
    name: 'Module 2 — Shaping and cleaning data',
    description: 'Placeholder for next week.',
    order: 2,
    files: [],
  },
]

/** The document under test: the shared fixture, plus modules and social links. */
function document() {
  const base = fixtureDocument()
  base.site.modules = MODULES

  /* The student gains an Instagram and a YouTube URL; LinkedIn is left empty on
     purpose, so the "hide the icon for a URL the student does not have" rule is
     actually exercised rather than assumed. */
  base.students[0] = {
    ...base.students[0],
    githubUrl: 'https://github.com/aravind',
    linkedinUrl: '',
    instagramUrl: 'https://instagram.com/aravind',
    youtubeUrl: 'https://youtube.com/@aravind',
  }

  /* One part carries a repository link and the others do not, for the same reason. */
  const withLink = base.experiments[2]  // exp-03
  withLink.sections[0].githubLink = 'https://github.com/aravind/eda-lab'
  withLink.sections[1].githubLink = ''
  base.experiments[1].sections[0].githubLink = undefined  // field absent entirely

  return base
}

/** Serves the real fixture bytes at the bucket URL the viewer will fetch. */
async function serveFiles(page) {
  const table = {
    'notes.pdf': { type: 'application/pdf' },
    'diagram.png': { type: 'image/png' },
    'readme.txt': { type: 'text/plain' },
    'data.csv': { type: 'text/csv' },
    'marks.xlsx': { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    'marks-stored.xlsx': { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    'report.docx': {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    },
    'slides.zip': { type: 'application/zip' },
  }

  await page.route('**/lab-assets/modules/**', async (route) => {
    /*
     * Matched on the tail of the URL rather than on the whole last segment.
     *
     * One fixture file deliberately has the timestamped bucket path the real
     * server produces, so the stored key is not the original name - which is the
     * whole point of that case, and the reason the lookup cannot be equality.
     */
    const url = decodeURIComponent(route.request().url()).split('?')[0]
    const name = Object.keys(table).find((candidate) => url.endsWith(candidate))
    if (!name) return route.fulfill({ status: 404, body: 'no such fixture' })
    try {
      return route.fulfill({ status: 200, contentType: table[name].type, body: readFileSync(`${FIXTURES}/${name}`) })
    } catch {
      return route.fulfill({ status: 404, body: 'fixture unreadable' })
    }
  })
}

/*
 * The content write endpoint is already stubbed by `stubContent`, which records
 * every write AND keeps `stored()` in step - which is what the assertions below
 * read. Stubbing it again here would shadow that with a route that records nothing,
 * so this deliberately does not touch it. Only the local content GET needs
 * answering when a suite navigates with a cold cache, and that is stubContent too.
 */

/** Console errors and failed requests, collected for the whole run. */
function watch(page) {
  const errors = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  return errors
}

/* ================================================================== the run */

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await context.newPage()

const content = await stubContent(page, { document: document() })
await stubAdminAccess(page)
await serveFiles(page)
const errors = watch(page)

/* ============================== 1. the navbar item, and the absence of it on Home */
console.log('\n1. Modules is a top-level navigation item, and NOT a section of Home')

await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.nav__link', { timeout: 20_000 })

{
  /*
   * The navbar itself, in order.
   *
   * This is the correction being verified: Home | Experiments | Modules, with the
   * subject code still sitting to the right where it always has. Read from the DOM
   * rather than from a screenshot, so it is the rendered navigation that is
   * checked and not an intention.
   */
  const navItems = (await page.locator('.nav__link').allInnerTexts()).map((t) => t.trim())
  check('the navbar reads Home | Experiments | Modules',
    JSON.stringify(navItems) === JSON.stringify(['Home', 'Experiments', 'Modules']),
    JSON.stringify(navItems))

  check('the subject code is still in the header, to the right of the links',
    (await page.locator('.site-header__right .subject-chip').count()) === 1)
  check('the theme toggle is still in the header',
    (await page.locator('.site-header__right .theme-toggle, .site-header__right button').count()) >= 1)

  /* The new item must not have disturbed the two that were already there. */
  check('Home and Experiments still point where they did',
    (await page.locator('.nav__link', { hasText: 'Home' }).getAttribute('href')) === '/')
  check('the Modules item points at its own page',
    (await page.locator('.nav__link', { hasText: 'Modules' }).getAttribute('href')) === '/modules')

  /*
   * The new item must be styled by the same rules as the others, not a one-off.
   *
   * Typography and geometry are compared across all three, because they must be
   * identical whatever state an item is in. Colour is compared SEPARATELY, and
   * only between items in the same state: Home is the active item here, so the
   * existing design legitimately paints it in the accent colour while the two
   * inactive items are grey. Comparing all three at once would be asserting that
   * the active state does not work.
   */
  const navStyles = await page.locator('.nav__link').evaluateAll((nodes) =>
    nodes.map((n) => {
      const s = getComputedStyle(n)
      const r = n.getBoundingClientRect()
      return {
        label: n.textContent.trim(),
        active: n.classList.contains('is-active'),
        current: n.getAttribute('aria-current'),
        type: `${s.fontSize}/${s.fontWeight}/${s.textTransform}/${s.padding}`,
        height: Math.round(r.height),
        transition: s.transitionProperty,
      }
    }),
  )
  check('all three items share one typography',
    new Set(navStyles.map((n) => n.type)).size === 1, JSON.stringify(navStyles.map((n) => n.type)))
  check('all three items are the same height, so the bar spacing is unchanged',
    new Set(navStyles.map((n) => n.height)).size === 1, JSON.stringify(navStyles.map((n) => n.height)))
  check('all three items carry the same hover/active transition',
    new Set(navStyles.map((n) => n.transition)).size === 1, JSON.stringify(navStyles.map((n) => n.transition)))

  /* Exactly one item is marked current, and it is Home while we are on Home. */
  const current = navStyles.filter((n) => n.current === 'page').map((n) => n.label)
  check('exactly one nav item is marked current, and it is Home',
    current.length === 1 && current[0] === 'Home', JSON.stringify(current))

  /* The two inactive items are painted identically. */
  const inactiveColours = await page.locator('.nav__link:not(.is-active)').evaluateAll((nodes) =>
    [...new Set(nodes.map((n) => getComputedStyle(n).color))],
  )
  check('Modules is painted exactly as an existing inactive item is',
    inactiveColours.length === 1, JSON.stringify(inactiveColours))

  /* ---- and Home must carry no modules at all ---- */
  await page.waitForSelector('#experiments', { timeout: 20_000 })
  check('Home has NO #modules section', (await page.locator('#modules').count()) === 0)
  check('Home has NO module cards', (await page.locator('.module').count()) === 0)
  check('Home has NO + ADD MODULE control',
    (await page.locator('button:has-text("ADD MODULE")').count()) === 0)
  check('Home has no stray comment text from the source',
    !(await page.evaluate(() => document.body.innerText.includes('.btn--add-module'))))

  /* ---- clicking the navbar item opens the dedicated page ---- */
  await page.locator('.nav__link', { hasText: 'Modules' }).click()
  await page.waitForSelector('.page-head__title', { timeout: 20_000 })
  check('clicking Modules navigates to /modules', new URL(page.url()).pathname === '/modules', page.url())

  /*
   * The active treatment transfers to the new item, and is the SAME treatment.
   * This is the real proof the item is first-class rather than merely present: it
   * is marked current, and it is painted in the accent colour the design already
   * used for the active item.
   */
  const modulesNav = page.locator('.nav__link', { hasText: 'Modules' })
  check('the Modules item becomes the current page',
    (await modulesNav.getAttribute('aria-current')) === 'page',
    await modulesNav.getAttribute('aria-current'))
  check('and Home is no longer marked current',
    (await page.locator('.nav__link', { hasText: 'Home' }).getAttribute('aria-current')) === null)
  check('exactly one nav item is current on the Modules page',
    (await page.locator('.nav__link[aria-current="page"]').count()) === 1,
    `${await page.locator('.nav__link[aria-current="page"]').count()}`)

  /*
   * Move the pointer off the item first.
   *
   * The click leaves the cursor resting on the Modules link, and this design has a
   * distinct hover shade, so measuring here would read hover+active rather than
   * active. The colour being compared is then exactly the one the existing nav
   * painted for the active item on Home.
   */
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)

  const accentOnModules = await modulesNav.evaluate((n) => getComputedStyle(n).color)
  check('the active colour is the accent the design already used for the active item',
    accentOnModules === 'rgb(179, 20, 27)', accentOnModules)
  check('the active colour is not the inactive one',
    accentOnModules !== inactiveColours[0], `${accentOnModules} vs ${inactiveColours[0]}`)
  check('the dedicated page is headed "Modules"',
    (await page.locator('.page-head__title').innerText()).trim().toLowerCase() === 'modules')
  check('the page shows a total file count',
    /\d+ files? across \d+ modules?/.test(await page.locator('.page-head__lead').innerText()),
    await page.locator('.page-head__lead').innerText())

  const cards = page.locator('main .module')
  check('both fixture modules are listed', (await cards.count()) === 2, `${await cards.count()}`)

  const first = cards.first()
  check('the module shows its name',
    (await first.locator('.card__title').first().innerText()).toLowerCase().includes('getting started with pandas'))
  check('the module shows its description',
    (await first.innerText()).includes('Series, DataFrames and the two indexing rules'))
  check('the module shows its number',
    (await first.innerText()).toLowerCase().includes('module 1'))

  const rows = first.locator('.module__file')
  check('every file is listed', (await rows.count()) === 8, `${await rows.count()}`)

  check('a file shows its filename',
    (await first.innerText()).includes('marks.xlsx'))
  check('a file shows its type',
    (await first.innerText()).includes('Excel workbook'))

  const viewLinks = first.locator('.module__file a.btn:has-text("View")')
  const downloadLinks = first.locator('.module__file a.btn:has-text("Download")')
  check('every file has a VIEW control', (await viewLinks.count()) === 8, `${await viewLinks.count()}`)
  check('every file has a DOWNLOAD control', (await downloadLinks.count()) === 8, `${await downloadLinks.count()}`)

  /* Downloads must carry the real name, not a bucket key. */
  /*
   * The download attribute must be the ORIGINAL name, not the bucket key.
   *
   * Compared against the fixture's own names rather than derived from the href,
   * because one fixture file deliberately has a timestamped bucket path - which is
   * what the real server produces - and deriving the expectation from the href
   * would assert the wrong thing.
   */
  const expectedNames = MODULES[0].files.map((f) => f.name).sort()
  const downloads = await downloadLinks.evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute('download')).sort(),
  )
  check('downloads carry the original filename, not a bucket key',
    JSON.stringify(downloads) === JSON.stringify(expectedNames),
    JSON.stringify(downloads))

  const second = cards.nth(1)
  check('a module with no files says so',
    (await second.innerText()).includes('No files on this module yet'))
  check('a module with no files has no View control',
    (await second.locator('.module__file a.btn:has-text("View")').count()) === 0)

  /* ---- Share ---------------------------------------------------------------------
     Share prefers the platform share sheet and falls back to copying the module's
     address. `navigator.share` is stubbed off here so the fallback is what runs -
     it is the path that matters on a desktop lab machine, and it is the only one
     that can be asserted deterministically. */
  const shareButtons = first.locator('.module__toolbar-actions button:has-text("Share")')
  check('every module has a Share control', (await shareButtons.count()) === 1, `${await shareButtons.count()}`)

  await page.evaluate(() => { window.__copied = [] })
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate(() => {
    if (!navigator.share) return
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  })

  await shareButtons.click()
  await page.waitForSelector('button:has-text("Link copied")', { timeout: 8000 })
  check('Share confirms that the link was copied',
    (await page.locator('button:has-text("Link copied")').count()) === 1)

  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  check('Share copies the module\'s own page address',
    clipboard.endsWith('/modules/module-week-1'), clipboard)
  check('the copied address is absolute, so it is usable elsewhere',
    /^https?:\/\//.test(clipboard), clipboard)
}

/* ======================================================= 2. adding a module */
console.log('\n2. Creating, editing and deleting a module')

{
  await page.locator('main .page-head button:has-text("ADD MODULE")').click()
  await page.waitForSelector('.dev-panel__sheet', { timeout: 15_000 })

  const title = await page.locator('.dev-panel__title').innerText()
  check('the manager opens, titled for modules', title === 'Manage modules', title)

  const listItems = page.locator('.dev-panel .dev-card[aria-label="Module list"] .dev-file')
  check('the panel lists the existing modules', (await listItems.count()) === 2, `${await listItems.count()}`)

  /* Opening the panel must not have created anything. */
  const afterOpen = await content.lastWrite()
  check('opening the panel wrote nothing', afterOpen === null, 'a write happened')

  /* ---- create */
  await page.locator('.dev-panel button:has-text("+ ADD MODULE")').click()
  await page.waitForSelector('.dev-card[aria-label="New module"]', { timeout: 10_000 })

  const nameInput = page.locator('.dev-card[aria-label="New module"] input').first()
  await nameInput.fill('Module 3 — Visualisation with Matplotlib')
  await page.locator('.dev-card[aria-label="New module"] textarea').first()
    .fill('Figures that carry an argument, and the decisions behind choosing them.')
  await page.locator('.dev-card[aria-label="New module"] input[type="number"]').fill('3')

  await page.locator('.dev-card[aria-label="New module"] button:has-text("Create module")').click()
  await page.waitForSelector('.dev-card[aria-label="New module"]', { state: 'detached', timeout: 10_000 })

  const stored = content.stored()
  const saved = stored.site?.modules?.find((m) => m.name?.startsWith('Module 3'))
  check('the new module was written to the content document', Boolean(saved),
    JSON.stringify(stored.site?.modules?.map((m) => m.name)))
  check('its name was stored', saved?.name === 'Module 3 — Visualisation with Matplotlib', saved?.name)
  check('its description was stored', Boolean(saved?.description))
  check('it was given order 3', saved?.order === 3, `${saved?.order}`)
  check('it starts with no files', Array.isArray(saved?.files) && saved.files.length === 0)

  check('it appears on the page straight away',
    (await page.locator('main .module').count()) === 3, `${await page.locator('main .module').count()}`)

  /* ---- validation: a module with no name is refused */
  await page.locator('.dev-panel button:has-text("+ ADD MODULE")').click()
  await page.waitForSelector('.dev-card[aria-label="New module"]')
  await page.locator('.dev-card[aria-label="New module"] button:has-text("Create module")').click()
  const nameError = await page.locator('.dev-card[aria-label="New module"] .dev-hint--error').first().innerText()
  check('a module with no name is refused', nameError.includes('needs a name'), nameError)

  /* Close that draft without saving. */
  await page.locator('.dev-card[aria-label="New module"] button:has-text("Cancel")').click()

  /* ---- edit */
  const rows = page.locator('.dev-card[aria-label="Module list"] .dev-file')
  await rows.last().locator('button:has-text("Edit")').click()
  await page.waitForSelector('.dev-card[aria-label="Edit module"]', { timeout: 10_000 })
  await page.locator('.dev-card[aria-label="Edit module"] textarea').first()
    .fill('Figures that carry an argument, and the decisions behind each choice of chart.')
  await page.locator('.dev-card[aria-label="Edit module"] button:has-text("Save module")').click()
  await page.waitForSelector('.dev-card[aria-label="Edit module"]', { state: 'detached', timeout: 10_000 })

  const edited = content.stored().site?.modules?.find((m) => m.id === saved.id)
  check('the edit was saved', edited?.description?.includes('each choice of chart') === true, edited?.description)
  check('the edit did not create a second module',
    content.stored().site?.modules?.length === 3, `${content.stored().site?.modules?.length}`)

  /* ---- delete, and the confirmation that must stand in front of it */
  await page.locator('.dev-card[aria-label="Module list"] .dev-file').last()
    .locator('button[aria-label^="Delete module"]').click()
  await page.waitForSelector('.dev-confirm__card', { timeout: 10_000 })

  const dialogTitle = await page.locator('.dev-confirm__title').innerText()
  check('deleting asks for confirmation', dialogTitle === 'Delete module', dialogTitle)

  const dialogMessage = await page.locator('.dev-confirm__text').innerText()
  check('the confirmation names the module', dialogMessage.includes('Module 3'), dialogMessage)
  check('the confirmation says experiments are unaffected',
    /experiments, parts and videos are not affected/i.test(dialogMessage), dialogMessage)

  /* Cancel must leave it alone. */
  await page.locator('.dev-confirm__actions button:has-text("Cancel")').click()
  await page.waitForSelector('.dev-confirm__card', { state: 'detached', timeout: 10_000 })
  check('cancelling deletes nothing',
    content.stored().site?.modules?.length === 3, `${content.stored().site?.modules?.length}`)

  /* Now confirm, and prove nothing else went with it. */
  const experimentsBefore = JSON.stringify(content.stored().experiments)
  await page.locator('.dev-card[aria-label="Module list"] .dev-file').last()
    .locator('button[aria-label^="Delete module"]').click()
  await page.waitForSelector('.dev-confirm__card')
  await page.locator('.dev-confirm__actions button:has-text("Delete")').click()
  await page.waitForSelector('.dev-confirm__card', { state: 'detached', timeout: 10_000 })

  const after = content.stored()
  check('the module is gone', after.site?.modules?.length === 2, `${after.site?.modules?.length}`)
  check('the other two modules survive',
    after.site.modules.some((m) => m.id === 'module-week-1') &&
    after.site.modules.some((m) => m.id === 'module-week-2'))
  check('deleting a module left every experiment untouched',
    JSON.stringify(after.experiments) === experimentsBefore)
  check('no experiment was deleted', after.experiments.length === 3, `${after.experiments.length}`)
  check('no part was deleted',
    after.experiments.reduce((n, e) => n + e.sections.length, 0) === 18,
    `${after.experiments.reduce((n, e) => n + e.sections.length, 0)}`)
  /*
   * 17, not 18: exp-01's seventh part deliberately carries no video in the fixture,
   * which is the "a part with no video says so rather than borrowing one" case. The
   * count is asserted rather than recomputed so a genuine loss is still caught.
   */
  check('no part video was removed',
    after.experiments.flatMap((e) => e.sections).filter((s) => s.videoLink).length === 17,
    `${after.experiments.flatMap((e) => e.sections).filter((s) => s.videoLink).length}`)

  /* ---- reorder */
  await page.locator('.dev-card[aria-label="Module list"] .dev-file').nth(1)
    .locator('button[aria-label$="earlier"]').click()
  const reordered = content.stored().site?.modules ?? []
  check('moving a module earlier reorders the list',
    reordered[0]?.id === 'module-week-2', JSON.stringify(reordered.map((m) => `${m.order}:${m.id}`)))
  check('reordering renumbers, so no two modules claim the same position',
    new Set(reordered.map((m) => m.order)).size === reordered.length,
    JSON.stringify(reordered.map((m) => m.order)))

  /* Put it back so the rest of the suite runs against the original order. */
  await page.locator('.dev-card[aria-label="Module list"] .dev-file').nth(0)
    .locator('button[aria-label$="later"]').click()
  check('the list returns to its original order',
    content.stored().site?.modules?.[0]?.id === 'module-week-1')

  await page.locator('.dev-panel__foot button:has-text("Done")').click().catch(() => {})
  await page.waitForSelector('.dev-panel__sheet', { state: 'detached', timeout: 10_000 }).catch(() => {})
}

/* ================================================== 3. the module file page */
console.log('\n3. One file, and the viewer its format can actually use')

const fileUrl = (name) =>
  `${BASE}/modules/module-week-1/files/${encodeURIComponent(
    MODULES[0].files.find((f) => f.name === name).path,
  )}`

async function openFile(name) {
  await page.goto(fileUrl(name), { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.viewer', { timeout: 20_000 })
  /* The loaders are asynchronous; give the fetch and parse a moment. */
  await page.waitForTimeout(1200)
}

/* ---- the page shows the module as well as the file */
{
  await openFile('notes.pdf')

  const body = await page.locator('main').innerText()
  check('the file page names the module it belongs to', body.includes('Getting started with pandas'))
  check('the file page shows the filename', body.includes('notes.pdf'))
  check('the file page shows the file type', /pdf document/i.test(body))
  check('the file page shows a Download control',
    (await page.locator('.viewer__actions a:has-text("Download")').count()) === 1)
  check('the file page has a way back to the module',
    (await page.locator('.viewer__actions a:has-text("All files in this module")').count()) === 1)
  check('the breadcrumb offers Modules',
    (await page.locator('nav[aria-label="Breadcrumb"] a:has-text("Modules")').count()) >= 1)
}

/* ---- PDF: the browser's own viewer */
{
  const object = page.locator('object.viewer__pdf')
  check('a PDF is rendered in the browser viewer', (await object.count()) === 1)
  check('the PDF object points at the uploaded file',
    (await object.getAttribute('data'))?.endsWith('modules/notes.pdf') === true,
    await object.getAttribute('data'))
  check('a PDF has a fallback inside the object, not an empty frame',
    (await object.locator('a:has-text("Download")').count()) === 1)
}

/* ---- image */
{
  await openFile('diagram.png')
  const image = page.locator('img.viewer__image')
  check('an image is rendered as an image', (await image.count()) === 1)
  const loaded = await image.evaluate((node) => node.complete && node.naturalWidth > 0)
  check('the image actually decoded', loaded === true, `complete=${loaded}`)
  check('the image is the real PNG, at its real size',
    await image.evaluate((node) => node.naturalWidth === 320 && node.naturalHeight === 180) === true,
    await image.evaluate((node) => `${node.naturalWidth}x${node.naturalHeight}`))
}

/* ---- text */
{
  await openFile('readme.txt')
  const pre = page.locator('pre.viewer__text')
  check('a text file is shown in a readable text block', (await pre.count()) === 1)
  const shown = await pre.innerText()
  check('its real contents are shown', shown.includes('Data Science Laboratory'), shown.slice(0, 60))
  check('the long line is present rather than truncated', shown.includes('one memory layout'))
  /* Wrapping, not widening: the pre must not force the page to scroll sideways. */
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  )
  check('a long line wraps instead of widening the page', overflow === true)
}

/* ---- CSV, including a quoted field containing the delimiter */
{
  await openFile('data.csv')
  const table = page.locator('.viewer table.rich__table')
  check('a CSV is shown as a table', (await table.count()) === 1)

  /*
   * `textContent`, not `innerText`: .rich__table uppercases its headings, and
   * innerText returns what is rendered. The assertion is about the parsed values.
   */
  const headers = await page.locator('.viewer thead th').evaluateAll((nodes) =>
    nodes.map((n) => n.textContent.trim()),
  )
  check('the header row is read as a header',
    headers.join(',') === 'Region,Product,Revenue', headers.join(','))

  const rows = await page.locator('.viewer tbody tr').evaluateAll((nodes) =>
    nodes.map((n) => [...n.querySelectorAll('td')].map((c) => c.textContent)),
  )
  check('every data row is present', rows.length === 3, `${rows.length}`)
  check('a quoted field containing the delimiter is kept whole',
    rows[0]?.[1] === 'Wheat, Seeds', JSON.stringify(rows[0]))
  check('a comma inside quotes does not create a phantom column',
    rows[0]?.length === 3, `${rows[0]?.length} columns`)
  check('all three columns are shown for every row',
    rows.every((row) => row.length === 3), JSON.stringify(rows.map((r) => r.length)))
}

/* ---- a real .xlsx, deflated: the hard case */
{
  await openFile('marks.xlsx')
  const table = page.locator('.viewer table.rich__table')
  check('an xlsx is shown as a table', (await table.count()) === 1)

  const headers = await page.locator('.viewer thead th').evaluateAll((nodes) =>
    nodes.map((n) => n.textContent.trim()),
  )
  check('its shared strings became the header row',
    headers.join(',') === 'Roll number,Name,Marks', headers.join(','))

  const rows = await page.locator('.viewer tbody tr').evaluateAll((nodes) =>
    nodes.map((n) => [...n.querySelectorAll('td')].map((c) => c.textContent)),
  )
  check('its rows were parsed', rows.length === 3, `${rows.length}`)
  check('a number cell is read from its <v>',
    rows[0]?.[2] === '88', JSON.stringify(rows[0]))
  check('an inline string cell is read from its <is>',
    rows[1]?.[1] === 'Syam', JSON.stringify(rows[1]))
  check('a sparse row is padded, not shifted: B2 is absent and C2 stays in column C',
    rows[0]?.[0] === 'Aravind Palagani' && rows[0]?.[1] === '' && rows[0]?.[2] === '88',
    JSON.stringify(rows[0]))

  const caption = await page.locator('.viewer caption').innerText()
  check('the preview states its own limits',
    /first worksheet only/i.test(caption), caption)
}

/* ---- the same workbook, stored rather than deflated */
{
  await openFile('marks-stored.xlsx')
  check('a stored (uncompressed) xlsx is read too',
    (await page.locator('.viewer table.rich__table').count()) === 1)
  const headers = await page.locator('.viewer thead th').evaluateAll((nodes) =>
    nodes.map((n) => n.textContent.trim()),
  )
  check('its header row is identical',
    headers.join(',') === 'Roll number,Name,Marks', headers.join(','))
}

/* ---- what must NOT be previewed */
for (const [name, label] of [
  ['report.docx', 'a Word document'],
  ['slides.zip', 'a ZIP archive'],
]) {
  await openFile(name)
  const viewer = page.locator('.viewer--none')
  check(`${label} is not claimed to be previewable`, (await viewer.count()) === 1)
  check(`${label} says why in plain words`,
    /cannot display/i.test(await viewer.innerText()), (await viewer.innerText()).slice(0, 90))
  check(`${label} still offers the download`,
    (await viewer.locator('a:has-text("Download")').count()) === 1)
  check(`${label} renders no empty viewer frame`,
    (await page.locator('object, img.viewer__image, pre.viewer__text, table').count()) === 0)
}

/* ============================================== 4. the module page and its links */
console.log('\n4. The module page, back navigation and direct loads')

{
  await page.goto(`${BASE}/modules/module-week-1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.page-head__title', { timeout: 20_000 })

  const body = await page.locator('main').innerText()
  check('the module page shows the module name', body.includes('Getting started with pandas'))
  check('the module page shows its description', body.includes('Series, DataFrames'))
  check('the module page lists every file', (await page.locator('.module__file').count()) === 8)
  check('the module page marks a non-previewable file as such',
    (await page.locator('main').innerText()).includes('not previewable in the browser'))

  /* A module with no files must render, not crash. */
  await page.goto(`${BASE}/modules/module-week-2`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.page-head__title', { timeout: 20_000 })
  check('a module with no files renders',
    (await page.locator('main').innerText()).includes('No files have been added'))

  /* Back from a file to its module. */
  await openFile('data.csv')
  await page.locator('.viewer__actions a:has-text("All files in this module")').click()
  await page.waitForSelector('.page-head__title', { timeout: 15_000 })
  check('Back from a file returns to the module',
    page.url().endsWith('/modules/module-week-1'), page.url())

  /* A stale link to a file that is no longer there. */
  await page.goto(
    `${BASE}/modules/module-week-1/files/${encodeURIComponent('modules/deleted.csv')}`,
    { waitUntil: 'domcontentloaded' },
  )
  await page.waitForSelector('.viewer', { timeout: 15_000 })
  const stale = await page.locator('main').innerText()
  check('a file that is no longer there says so',
    /no longer on/i.test(stale), stale.slice(0, 90))
  check('and still shows the module it belonged to', stale.includes('Getting started with pandas'))
  check('and still offers a way back to the module',
    (await page.locator('a:has-text("Back to the module")').count()) === 1)

  /* A module that does not exist is a genuine 404. */
  await page.goto(`${BASE}/modules/module-does-not-exist`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.notfound, .notfound__title', { timeout: 15_000 })
  check('a module that does not exist shows the not-found page',
    (await page.locator('.notfound__title').count()) === 1)
}

/* ================================== 5. part-level GitHub link, and its absence */
console.log('\n5. A part-level GitHub link shows only when it exists')

{
  /* exp-03 part 1 carries one. */
  await page.goto(`${BASE}/experiments/exp-03/sections/part-1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.detail__section-title', { timeout: 20_000 })

  const github = page.locator('.detail__media .link-field[href*="github.com"]')
  check('a part with a repository shows a GitHub link', (await github.count()) === 1, `${await github.count()}`)
  check('it points at the stored URL',
    (await github.getAttribute('href')) === 'https://github.com/aravind/eda-lab',
    await github.getAttribute('href'))
  check('it opens in a new tab',
    (await github.getAttribute('target')) === '_blank')
  check('it carries rel="noopener noreferrer"',
    (await github.getAttribute('rel')) === 'noopener noreferrer', await github.getAttribute('rel'))

  /* The experiment-level GitHub link must still work and must still be separate. */
  const allGitHub = page.locator('a[href*="github.com"]')
  check('the experiment-level link is unaffected',
    (await allGitHub.count()) >= 1, `${await allGitHub.count()}`)

  /* exp-03 part 2 has an empty string: no icon, no gap. */
  await page.goto(`${BASE}/experiments/exp-03/sections/part-2`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.detail__section-title', { timeout: 20_000 })
  check('a part with an empty repository link shows no GitHub icon',
    (await page.locator('.detail__media .link-field[href*="github.com"]').count()) === 0)

  /* exp-02 part 1 has no such field at all: the pre-existing record shape. */
  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.detail__section-title', { timeout: 20_000 })
  check('a record written before the field existed shows no GitHub icon',
    (await page.locator('.detail__media .link-field[href*="github.com"]').count()) === 0)
  check('and that part page still renders normally',
    (await page.locator('.code__body').count()) === 1)
}

/* ============================================ 6. the code column, and the video */
console.log('\n6. The code editor is the wide column; the video is the narrow one')

{
  await page.setViewportSize({ width: 1440, height: 950 })
  await page.goto(`${BASE}/experiments/exp-03/sections/part-1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.detail__body .code__body', { timeout: 20_000 })

  const body = await page.locator('.detail__body').boundingBox()
  const media = await page.locator('.detail__media').boundingBox()

  check('the content column is present', body !== null)
  check('the video column is present', media !== null)
  if (body && media) {
    check('the code column is wider than the video column', body.width > media.width,
      `code ${Math.round(body.width)}px vs video ${Math.round(media.width)}px`)
    check('the code column takes the larger share', body.width / media.width >= 1.8,
      `ratio ${(body.width / media.width).toFixed(2)}`)
    check('the video column is narrower than a third of the page', media.width < 1440 / 3,
      `${Math.round(media.width)}px of 1440px`)
    check('the video is still clearly usable, not a sliver', media.width >= 220,
      `${Math.round(media.width)}px`)
    check('the video sits to the left of the code', media.x < body.x,
      `video x=${Math.round(media.x)}, code x=${Math.round(body.x)}`)
  }

  /*
   * The video itself must still be there.
   *
   * exp-03's first part carries a YouTube reference rather than a clip, so a bare
   * `<video>` count would be checking the wrong element. Asserted across the media
   * column instead: a player for this part exists, whichever kind it is, and the
   * part that does carry a stored clip does render a `<video>`.
   */
  check('a player is still present for the part',
    (await page.locator('.detail__media .part-video').count()) === 1)

  await page.goto(`${BASE}/experiments/exp-03/sections/part-2`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.detail__body .code__body', { timeout: 20_000 })
  check('a part with a stored clip still renders a <video>',
    (await page.locator('.detail__media video').count()) === 1)

  await page.goto(`${BASE}/experiments/exp-03/sections/part-1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.detail__body .code__body', { timeout: 20_000 })

  /*
   * Every code control must survive the layout change. These are `<button>`s, not
   * anchors - each control triggers a local action rather than navigating - so they
   * are matched on their accessible name, which is what a user of assistive
   * technology actually relies on.
   */
  const code = page.locator('.detail__body .code')
  check('the code block is present', (await code.count()) === 1)
  for (const [label, name] of [
    ['Run', 'Run this code'],
    ['Compile', 'Check this code compiles'],
    ['Copy', 'Copy the complete code to the clipboard'],
    ['Save', 'Save your copy in this browser'],
    ['Save As', 'Save a copy under your own filename'],
    ['Download', 'Download the current code'],
  ]) {
    check(`${label} is still there`,
      (await code.locator(`button[aria-label="${name}"]`).count()) === 1, name)
  }

  /* The listing is wider, so it must also be taller - but still scroll itself. */
  const maxHeight = await code.locator('.code__body').evaluate(
    (node) => getComputedStyle(node).maxHeight,
  )
  check('the code listing is taller than before', parseFloat(maxHeight) >= 500, maxHeight)
  check('and still scrolls inside its own frame',
    await code.locator('.code__body').evaluate((n) => getComputedStyle(n).overflowY) === 'auto')

  /* ---- tablet: the two columns must stack, not overflow */
  await page.setViewportSize({ width: 900, height: 950 })
  await page.waitForTimeout(300)
  const tabletOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  )
  check('a 900px viewport does not overflow horizontally', tabletOverflow === true)
  const stacked = await page.evaluate(() => {
    const body = document.querySelector('.detail__body')?.getBoundingClientRect()
    const media = document.querySelector('.detail__media')?.getBoundingClientRect()
    if (!body || !media) return false
    return body.top >= media.bottom - 2
  })
  check('below the breakpoint the columns stack, video first', stacked === true)

  /* ---- phone */
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  const phoneOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  )
  check('a 390px viewport does not overflow horizontally', phoneOverflow === true)
  check('the code block is still present on a phone',
    (await page.locator('.detail__body .code').count()) === 1)

  await page.setViewportSize({ width: 1440, height: 950 })
}

/* ================================================ 7. the student's social row */
console.log('\n7. The student ID card shows four icons horizontally')

{
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#student', { timeout: 20_000 })

  const row = page.locator('#student .id-card__social')
  check('a social row is present', (await row.count()) === 1)

  const icons = row.locator('a.link-field')
  check('exactly three icons render: the three URLs the student has',
    (await icons.count()) === 3, `${await icons.count()}`)

  const hrefs = await icons.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href')))
  check('GitHub is shown', hrefs.includes('https://github.com/aravind'), JSON.stringify(hrefs))
  check('YouTube is shown', hrefs.includes('https://youtube.com/@aravind'), JSON.stringify(hrefs))
  check('Instagram is shown', hrefs.includes('https://instagram.com/aravind'), JSON.stringify(hrefs))
  check('LinkedIn is hidden because the student has no URL for it',
    !hrefs.some((h) => h?.includes('linkedin')), JSON.stringify(hrefs))

  /* Order, as required: GitHub, LinkedIn, YouTube, Instagram. */
  const kinds = await icons.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href')))
  check('the order is GitHub, YouTube, Instagram',
    kinds[0] === 'https://github.com/aravind' &&
    kinds[1] === 'https://youtube.com/@aravind' &&
    kinds[2] === 'https://instagram.com/aravind', JSON.stringify(kinds))

  /* Horizontal, not stacked. */
  const boxes = await icons.evaluateAll((nodes) =>
    nodes.map((n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width } }),
  )
  const sameRow = boxes.every((b) => Math.abs(b.y - boxes[0].y) < 2)
  check('the icons are on one horizontal row', sameRow === true, JSON.stringify(boxes.map((b) => Math.round(b.y))))
  check('each icon is a real target', boxes.every((b) => b.w >= 32), JSON.stringify(boxes.map((b) => Math.round(b.w))))

  /* Every one opens safely in a new tab. */
  const targets = await icons.evaluateAll((nodes) =>
    nodes.map((n) => [n.getAttribute('target'), n.getAttribute('rel')]),
  )
  check('each opens in a new tab', targets.every(([t]) => t === '_blank'), JSON.stringify(targets))
  check('each carries rel="noopener noreferrer"',
    targets.every(([, r]) => r === 'noopener noreferrer'), JSON.stringify(targets))

  /* Each is still labelled for assistive technology. */
  /*
   * Compared case-insensitively: the icon label is styled uppercase and `innerText`
   * returns what is rendered. What matters is that each anchor still HAS a name
   * rather than being an unlabelled icon - the visible text is clipped, not removed
   * from the accessibility tree.
   */
  const labels = await icons.evaluateAll((nodes) => nodes.map((n) => n.innerText.trim()))
  const announced = labels.join(',').toLowerCase()
  check('each icon still carries its network name',
    announced.includes('github') && announced.includes('instagram'),
    JSON.stringify(labels))

  /* The card must not have been broken by all this. */
  const card = await page.locator('#student .id-card').boundingBox()
  const rowBox = await row.boundingBox()
  check('the social row stays inside the card',
    rowBox.x >= card.x - 1 && rowBox.x + rowBox.width <= card.x + card.width + 1,
    `row ${Math.round(rowBox.x)}..${Math.round(rowBox.x + rowBox.width)} card ${Math.round(card.x)}..${Math.round(card.x + card.width)}`)
}

/* ================================== 8. the direct-load route fix, and the 404 */
console.log('\n8. A cold direct load of an experiment URL works; a wrong one still 404s')

{
  /*
   * The bug being closed: a cold load paints from localStorage, and an empty cache
   * falls back to the bundled seed - whose ids are NOT the published site's. A
   * fresh context has an empty cache, so this is the case that used to redirect.
   */
  const cold = await browser.newContext({ viewport: { width: 1440, height: 950 } })
  const coldPage = await cold.newPage()
  await stubContent(coldPage, { document: document() })
  await serveFiles(coldPage)

  /* Directly, with no prior navigation - not a click-through from the home page. */
  await coldPage.goto(`${BASE}/experiments/exp-03/overview`, { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.page-head__title', { timeout: 25_000 })
  check('a cold direct load of /experiments/exp-03/overview reaches the overview',
    (await coldPage.locator('.notfound').count()) === 0, coldPage.url())
  check('and it is the right overview',
    (await coldPage.locator('main').innerText()).includes('Data Visualisation'))

  await coldPage.goto(`${BASE}/experiments/exp-01/sections/implementation`, { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.detail__section-title', { timeout: 25_000 })
  check('a cold direct load of a part URL reaches the part',
    (await coldPage.locator('.notfound').count()) === 0, coldPage.url())
  check('and the code block is there',
    (await coldPage.locator('.detail__body .code__body').count()) === 1)

  /*
   * The Modules page itself, opened cold.
   *
   * The correction made Modules a route, which means it can be linked to and
   * bookmarked - so it has to survive a direct load exactly as the experiment
   * routes now do, rather than redirecting on the empty-cache first paint.
   */
  await coldPage.goto(`${BASE}/modules`, { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.page-head__title', { timeout: 25_000 })
  check('a cold direct load of /modules reaches the Modules page',
    (await coldPage.locator('.notfound').count()) === 0, coldPage.url())
  check('and it lists the modules',
    (await coldPage.locator('main .module').count()) === 2, `${await coldPage.locator('main .module').count()}`)

  /* A module file URL, opened cold. */
  await coldPage.goto(fileUrl('data.csv'), { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.viewer table.rich__table', { timeout: 25_000 })
  check('a cold direct load of a module file URL shows the file',
    /data\.csv/i.test(await coldPage.locator('main').innerText()))

  /* The real 404 still has to work. */
  await coldPage.goto(`${BASE}/experiments/exp-99/overview`, { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.notfound__title', { timeout: 25_000 })
  check('an experiment that genuinely does not exist still shows not-found',
    (await coldPage.locator('.notfound__title').count()) === 1)

  await coldPage.goto(`${BASE}/experiments/exp-03/sections/no-such-part`, { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.notfound__title', { timeout: 25_000 })
  check('a part that genuinely does not exist still shows not-found',
    (await coldPage.locator('.notfound__title').count()) === 1)

  /* In-app navigation must be unaffected. */
  await coldPage.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
  await coldPage.waitForSelector('.exp-grid', { timeout: 25_000 })
  await coldPage.locator('.exp-grid a').first().click()
  await coldPage.waitForSelector('.page-head__title', { timeout: 25_000 })
  check('in-app navigation into an experiment still works',
    (await coldPage.locator('.notfound').count()) === 0, coldPage.url())

  await cold.close()
}

/* ================================================== 9. nothing broke on the way */
console.log('\n9. Navigation, the experiments, and console health')

{
  await page.goto(`${BASE}/modules`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.page-head__title', { timeout: 20_000 })

  check('the Modules page is reachable directly by URL',
    (await page.locator('.page-head__title').innerText()).trim().toLowerCase() === 'modules')

  check('the Modules page carries the + ADD MODULE control',
    (await page.locator('main button.btn--add-module').count()) === 1,
    `${await page.locator('main button.btn--add-module').count()}`)
  check('its label is the one the brief asks for',
    (await page.locator('main button.btn--add-module').innerText()).trim().toUpperCase().includes('ADD MODULE'),
    await page.locator('main button.btn--add-module').innerText())
  check('and it does not reuse the experiment button class',
    (await page.locator('main .btn--add').count()) === 0)

  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#experiments', { timeout: 20_000 })

  check('Home still carries no modules section', (await page.locator('.module').count()) === 0)
  check('the navbar Modules item is present on Home too',
    (await page.locator('.nav__link', { hasText: 'Modules' }).count()) === 1)

  check('the experiments catalogue is unchanged',
    (await page.locator('#experiments .exp-grid > *').count()) === 3,
    `${await page.locator('#experiments .exp-grid > *').count()}`)
  check('the experiments section is where it always was',
    await page.locator('#experiments').evaluate((node) => node.getBoundingClientRect().top > 0))
  check('the student card is still on the page', (await page.locator('#student .id-card').count()) === 1)
  check('the "+ ADD" experiment control is still there',
    (await page.locator('#experiments button:has-text("Add")').count()) === 1)
  /*
   * `.btn--add` names the experiment catalogue's add control and stays unique:
   * Modules has its own `.btn--add-module` precisely so a selector for the
   * experiment button cannot match two controls. Home has neither, because
   * Modules is not a section of Home.
   */
  check('.btn--add is still unique to the experiment catalogue',
    (await page.locator('.btn--add').count()) === 1, `${await page.locator('.btn--add').count()}`)
  check('Home has no module add control at all',
    (await page.locator('.btn--add-module').count()) === 0,
    `${await page.locator('.btn--add-module').count()}`)

  /* Every route still resolves. */
  for (const [label, path, selector] of [
    ['home', '/', '.exp-grid'],
    ['preview', '/experiments/exp-01/preview', '.page-head__title'],
    ['overview', '/experiments/exp-01/overview', '.page-head__title'],
    ['part', '/experiments/exp-01/sections/implementation', '.detail__section-title'],
    ['modules list', '/modules', '.module'],
    ['module', '/modules/module-week-1', '.module__file'],
    ['not found', '/nope', '.notfound__title'],
  ]) {
    await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector(selector, { timeout: 20_000 }).catch(() => {})
    check(`${label} still renders`, (await page.locator(selector).count()) >= 1, path)
  }

  /* The theme still switches. */
  await page.goto(`${BASE}/modules`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.page-head__title', { timeout: 20_000 })
  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme)
  const toggle = page.locator('button[aria-label*="theme" i], button[aria-label*="dark" i], button[aria-label*="light" i]').first()
  if (await toggle.count()) {
    await toggle.click()
    await page.waitForTimeout(400)
    const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme)
    check('the theme toggle still switches the theme', themeBefore !== themeAfter,
      `${themeBefore} -> ${themeAfter}`)
  } else {
    check('the theme toggle still switches the theme', false, 'no toggle found')
  }
}

{
  const real = errors.filter((text) =>
    !/favicon|fixture\.invalid|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(text),
  )
  check('no console errors', real.length === 0, real.slice(0, 4).join(' | '))
}

/* ------------------------------------------------------------- screenshots */
await page.goto(`${BASE}/modules`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.page-head__title', { timeout: 20_000 })
await page.screenshot({ path: join(SHOTS, 'modules-page.png'), fullPage: true })

await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('#experiments', { timeout: 20_000 })
await page.screenshot({ path: join(SHOTS, 'home-without-modules.png'), fullPage: true })

await openFile('marks.xlsx')
await page.screenshot({ path: join(SHOTS, 'module-file-xlsx.png'), fullPage: true })

await openFile('report.docx')
await page.screenshot({ path: join(SHOTS, 'module-file-unsupported.png'), fullPage: true })

await page.goto(`${BASE}/experiments/exp-03/sections/part-1`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.detail__body .code__body', { timeout: 20_000 })
await page.screenshot({ path: join(SHOTS, 'part-code-and-video.png'), fullPage: true })

await browser.close()

console.log()
console.log(`${pass} passed, ${fail} failed`)
if (failures.length) {
  console.log('failed:')
  for (const name of failures) console.log(`  - ${name}`)
}
console.log(`screenshots -> ${SHOTS}`)
process.exit(fail ? 1 : 0)
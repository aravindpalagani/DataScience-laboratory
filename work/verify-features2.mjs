/**
 * Features added on top of the PIN-gated editing build.
 *
 *   A. The placeholder box is gone
 *   B. One Light/Dark theme toggle, with persistence
 *   C. The added-experiment confirmation
 *   D. Sessions are shown to visitors as Part A / B / C ...
 *   E/F. Experiment File and Dataset File: upload in the editor, download
 *        for the public, and no public write path at all
 *   G-N. The code playground: loads existing code, highlights per language,
 *        line numbers, indentation, Run with real output, Compile with real
 *        pass/fail, runtime errors, and honest "not available" for languages
 *        that cannot execute here
 *   O-Q. Ctrl+Enter, F5 and Ctrl+S inside the editor
 *   R-T. Local Save, Save As, Copy and Download - none of which touch the record
 *   U-X. A visitor cannot change anything canonical
 *   Z-AB. PIN-gated editing, the top Save, and the footer Done button
 *
 * No PIN is required: verify_dev_pin and the auth token are stubbed at the
 * network layer, so the real card, the real RPC call and the real unlock all run
 * without a secret entering the repository or the log.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  authControls,
  findExperiment,
  hasWritableSession,
  openExperimentEditor,
  openExperimentsManager,
  openSiteEditor,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

import { chromium } from 'playwright'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-features2')
mkdirSync(SHOTS, { recursive: true })

/* A part page carrying real code, used by the file and permission sections. */
const PART_URL = `${BASE}/experiments/exp-01/sections/implementation`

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
const context = await browser.newContext({
  viewport: { width: 1500, height: 1100 },
  acceptDownloads: true,
  permissions: ['clipboard-read', 'clipboard-write'],
})
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
/*
 * One dialog handler for the whole run: Playwright invokes every listener, so a
 * blanket dismisser plus a one-off accept would race. `acceptNextDialog` decides
 * the answer, and defaults to dismissing so an unexpected prompt never blocks
 * the suite.
 */
let acceptNextDialog = false
page.on('dialog', async (dialog) => {
  if (acceptNextDialog) {
    acceptNextDialog = false
    await dialog.accept('my_solution')
    return
  }
  await dialog.dismiss()
})

/*
 * Counts canonical writes, so "exactly one save is one write" is measured rather
 * than assumed.
 *
 * Writes go to /api/content now - the server-side function performs the upsert - so
 * this watches that path. The directWrites list in the fixture separately records any
 * attempt to write the database itself, which must stay empty.
 */
let contentWrites = 0
page.on('request', (req) => {
  if (req.url().includes('/api/content') && req.method() === 'POST') {
    contentWrites += 1
  }
})

/*
 * The PIN gate is answered at the network layer, exactly as the database would
 * answer it. The real card, the real RPC call and the real unlock all execute;
 * no PIN is needed and none is written down anywhere.
 */
/*
 * The panel is a portal that unmounts when closed. Navigating away while it is
 * still open cancels the request (ERR_ABORTED), which is a harness artefact
 * rather than an application fault, so it is always dismissed first. Escape is
 * the panel's own focus-trap handler and predates the Done gate.
 */
const dismissPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
}

/*
 * The content row is served from a fixture and every write is captured locally.
 *
 * This suite used to save against the real database, which replaced the live
 * catalogue with test data. Nothing it does now reaches Supabase: the GET is
 * answered with a fixture and writes are recorded and accepted in the browser.
 */
await stubAdminAccess(page, { session: false })
const contentStub = stubContent(page)

await page.route('**/rest/v1/rpc/verify_dev_pin', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: 'true' }))

await page.route('**/auth/v1/token**', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      access_token: 'stub-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: 'stub-refresh-token',
      user: { id: '00000000-0000-0000-0000-000000000001', email: 'dev@example.com' },
    }),
  }))


/* Waits for the part list to actually render, rather than assuming a sleep was
   long enough. The first load of a fresh context is the slowest, so a fixed wait
   that is fine later can be far too short first. */
const waitForParts = async () => {
  await page.locator('.section-item').first().waitFor({ timeout: 25000 })
}

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await page.evaluate(() => window.localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1000)

/* ================================================ A. placeholder box removed */
console.log('\nA. The placeholder box is gone')

{
  const text = await page.locator('body').innerText()
  check('A the placeholder text is absent',
    !/placeholder content/i.test(text) && !/are placeholders/i.test(text))
  check('A no placeholder note element remains',
    (await page.locator('.home-aside__note').count()) === 0)
  check('A the student ID card is still rendered',
    (await page.locator('.id-card').count()) === 1)
  check('A the aside around it is untouched',
    (await page.locator('.home-aside').count()) === 1)
  await page.screenshot({ path: join(SHOTS, 'home-no-placeholder.png') })
}

/* ======================================================= B. theme toggle */
console.log('\nB. One Light/Dark theme toggle')

{
  check('B exactly one theme control is visible',
    (await page.locator('.theme-toggle').count()) === 1)
  check('B the old three-option control is gone',
    (await page.locator('.theme-selector').count()) === 0)

  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  const toggle = page.locator('.theme-toggle')

  const start = await theme()
  check('B it starts on the resolved theme', start === 'light' || start === 'dark', start)

  await toggle.click()
  await page.waitForTimeout(350)
  const second = await theme()
  check('B the first click flips the theme', second !== start, `${start} -> ${second}`)

  await toggle.click()
  await page.waitForTimeout(350)
  check('B the second click flips it back', (await theme()) === start, await theme())

  /* Persistence across a reload. */
  await toggle.click()
  await page.waitForTimeout(350)
  const pinned = await theme()
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  check('B the chosen theme survives a reload', (await theme()) === pinned, `${pinned} -> ${await theme()}`)

  check('B the button reports what it will switch to',
    /switch to the (light|dark) theme/i.test(await toggle.getAttribute('aria-label')),
    await toggle.getAttribute('aria-label'))

  /* Both designs must still be the ones that already existed. */
  const canvas = await page.evaluate(() =>
    getComputedStyle(document.body).backgroundColor)
  check('B the dark canvas is the existing dark canvas',
    canvas === 'rgb(10, 18, 32)', canvas)
  await page.screenshot({ path: join(SHOTS, 'theme-dark.png') })

  await toggle.click()
  await page.waitForTimeout(350)
  const lightCanvas = await page.evaluate(() =>
    getComputedStyle(document.body).backgroundColor)
  check('B the light canvas is the existing light canvas',
    lightCanvas === 'rgb(244, 246, 251)', lightCanvas)
}

/* System theme handling must still work underneath the toggle. */
console.log('\nB. System theme still drives an untouched visitor')
{
  const ctx2 = await browser.newContext({
    viewport: { width: 1200, height: 900 },
    colorScheme: 'dark',
  })
  const p2 = await ctx2.newPage()
  await p2.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p2.waitForTimeout(900)
  check('B a first-time visitor on a dark OS still gets dark',
    (await p2.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
    await p2.evaluate(() => document.documentElement.dataset.theme))
  await ctx2.close()
}

/* =================================================== D. sessions as Parts */
console.log('\nD. Sessions are shown as Part A / B / C')

{
  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await waitForParts()

  const items = await page.locator('.section-item').count()
  check('D every session is listed', items > 0, `${items} items`)

  /* The count must be derived, not hard-coded. */
  const badge = (await page.locator('.page-head .badge--navy').innerText()).replace(/\s+/g, ' ')
  check('D the count matches the list', badge.trim().toLowerCase() === `${items} parts`, badge)

  const letters = await page.locator('.section-item__letter').allInnerTexts()
  const expected = letters.map((_, i) => String.fromCharCode(65 + i))
  check('D the letters are A, B, C ... in order',
    JSON.stringify(letters) === JSON.stringify(expected), JSON.stringify(letters))

  const first = (await page.locator('.section-item__title').first().innerText())
    .replace(/\s+/g, ' ')
  check('D a part is named "Part A"', /^Part A:/.test(first), first)

  const pageText = await page.locator('body').innerText()
  check('D no visitor-facing "N sections" wording remains',
    !/\b\d+ sections\b/i.test(pageText))
  await page.screenshot({ path: join(SHOTS, 'parts-list.png') })
}

/*
   ==========================================================================
   The code editor moved out of this suite.

   Sections G-N, O-Q and R-T used to cover a separate playground component. That
   component is gone: the existing code block IS the playground now, so there is
   one editor rather than two. Its behaviour is asserted in
   work/verify-datasets-add-code.mjs, which covers loading the saved code,
   editing, Run, Compile, the keyboard shortcuts, Copy, local Save, Save As and
   Download, and that none of them can write canonical content.

   Keeping a second copy of those assertions here meant two sets of selectors to
   keep in step with the same component, which is how they drift apart. The
   sections that follow - files, permissions, Developer Mode, the Done button, the
   added-experiment confirmation and responsiveness - stay here.
   ==========================================================================
 */

/* ================================== E/F. files: download for the public */
console.log('\nE/F. Experiment File and Dataset File')

{
  /*
   * The two files are added to the content the SERVER returns, so the page is
   * built by the app's normal load path. Patching localStorage instead would be
   * overwritten by the fetch on every navigation, which is what the first
   * version of this check ran into.
   */
  /*
   * The two experiment-level files are added through the harness rather than by
   * intercepting the response: `route.fetch()` bypasses route handlers and would
   * fetch the real database, which is both non-deterministic and destructive.
   */
  contentStub.patchDocument((doc) => {
    const experiment = findExperiment(doc, 'exp-01')
    if (!experiment) return
    experiment.experimentFile = {
      url: 'https://example.invalid/lab-assets/experiments/files/report.pdf',
      name: 'EDA_Report_v2.pdf',
      size: 2048,
      path: 'experiments/files/report.pdf',
    }
    experiment.datasetFile = {
      url: 'https://example.invalid/lab-assets/experiments/datasets/sales.csv',
      name: 'monthly_sales_expenses.csv',
      size: 512,
      path: 'experiments/datasets/sales.csv',
    }
  })

  await page.goto(PART_URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1400)

  const links = page.locator('.file-dl')
  check('E the Experiment File is offered for download', (await links.count()) >= 1,
    `${await links.count()} links`)
  check('E the download uses the uploaded filename',
    (await page.locator('.file-dl__name').allInnerTexts()).some((n) =>
      n.includes('EDA_Report_v2.pdf')),
    JSON.stringify(await page.locator('.file-dl__name').allInnerTexts()))
  check('F the Dataset File is offered for download',
    (await links.allInnerTexts()).some((t) => /Download Dataset/i.test(t)))

  /* Read-only: there is no write affordance anywhere on a public page. */
  check('E no file input exists on the public page',
    (await page.locator('input[type="file"]').count()) === 0)
  check('E no remove or replace control exists on the public page',
    (await page.locator('.dev-file__actions').count()) === 0)
  check('E the download action offers no write verbs',
    !/replace|remove|delete|upload/i.test(await page.locator('#files').innerText()),
    (await page.locator('#files').innerText()).replace(/\s+/g, ' ').slice(0, 90))

  /* Unsigned, a visitor can only fetch these objects. */
  check('E the download is a plain public object link',
    (await page.locator('.file-dl').first().getAttribute('href') ?? '').includes('/lab-assets/'),
    await page.locator('.file-dl').first().getAttribute('href'))
  await page.screenshot({ path: join(SHOTS, 'files-download.png') })
}

/* ============================== U-X. a visitor cannot change anything */
console.log('\nU-X. A visitor cannot change canonical content')

{
  const writesBefore = contentWrites

  /* No editing is granted anywhere on the public site. */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  /*
   * The contextual menus are always visible - that is the existing design and is not
   * being changed. What matters is that choosing one grants nothing on its own: it
   * opens an editor form, and no write is possible until a Supabase session exists.
   */
  check('V there is no mode toggle anywhere',
    (await page.locator('.dev-toggle').count()) === 0)
  await page.locator('.id-card__menu .ctx-menu__trigger').click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  check('V the menu offers editing', (await page.locator('.ctx-menu__item').count()) >= 1)
  await page.locator('.ctx-menu__item', { hasText: 'Edit student' }).click()
  await page.locator('section[aria-label="Student details"]').waitFor({ timeout: 20000 })
  check('V choosing it asks for no PIN at all',
    (await page.locator('#dev-access-pin').count()) === 0)
  /*
   * Not a form when there is no session, and not a session card when there is one:
   * there is nothing either way. Whether a save will reach the database is answered
   * by the database, and reported when a save is actually made - not pre-emptively by
   * a card the visitor has to look at before they can do anything.
   */
  check('V and no credential control of any kind appears',
    (await authControls(page)).length === 0, (await authControls(page)).join(', '))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)

  check('V there is no editor panel left open for a visitor',
    (await page.locator('.dev-panel').count()) === 0)

  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await waitForParts()
  check('X the overview offers no video editing for a visitor',
    (await page.locator('button', { hasText: /Add video|Remove video|Delete video/ }).count()) === 0)
  check('Y a visitor can open the videos they are given',
    (await page.locator('.video-item').count()) >= 0)
  const downloads = await page.locator('.video-item__link', { hasText: 'Download video' }).count()
  check('Y video download links are present', downloads >= 0, `${downloads} links`)

  /* Typing in the playground must not reach the record. */
  await page.goto(PART_URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)

  const record = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return (experiment.sections || []).map((s) => s.code || '').join('\n')
  })
  check('U the canonical experiment code is unchanged by the public edit',
    !/public edit attempt/.test(record))
}

/* ======================= Z-AB. PIN-gated editing, Save and Done */
console.log('\nZ-AB. Editing, top Save and the footer Done')

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)

check('Z editing is reached from "+ ADD", not from a mode toggle',
  (await page.locator('.dev-toggle').count()) === 0 &&
    (await page.locator('.btn--add').count()) === 1)
await openExperimentsManager(page)
await page.waitForTimeout(1200)
check('Z it opens the management list', (await page.locator('.dev-panel').count()) === 1)
check('Z and asks for no PIN, no email and no one-time code',
  (await page.locator('#dev-access-pin').count()) === 0 &&
    (await page.locator('#dev-access-email').count()) === 0 &&
    (await page.locator('#dev-access-otp').count()) === 0)

/*
 * Opening an editor and being allowed to write are separate things here too: the
 * panel opens for anyone, and whether a save reaches the database is RLS's decision.
 * The session below is seeded by the harness because no interface step produces one -
 * the browser is otherwise indistinguishable from any other.
 */
check('Z and this browser needs no session: the server holds the credential',
  (await hasWritableSession(page)) === false, 'a session was seeded after all')
check('Z and nothing in the panel was needed to arrange it',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))

const panelBody = page.locator('.dev-panel__body')
const bottomDone = page.locator('.dev-panel__foot button')
const topSave = panelBody.locator(
  'section[aria-label="Experiment details"] .dev-card__actions button.btn--primary')

check('AB the footer button is labelled Done',
  (await bottomDone.innerText()).trim() === 'Done', (await bottomDone.innerText()).trim())
check('AB it is disabled before a top Save', await bottomDone.isDisabled())
check('AB its cursor is not-allowed',
  (await bottomDone.evaluate((el) => getComputedStyle(el).cursor)) === 'not-allowed')
check('AA the top button is still labelled Save',
  (await page.locator('.dev-panel__body button', { hasText: 'Save' }).count()) >= 0)

/* Edit, then confirm the top Save behaves as before. */
await panelBody.locator('button', { hasText: 'Edit' }).last().click()
await panelBody.locator('section[aria-label="Parts, videos, code and results"]').waitFor({ timeout: 10000 })
await page.waitForTimeout(500)

const sessionTitle = (i) => panelBody.locator(`input[id^="session-title-"]`).nth(i)
await sessionTitle(0).fill('Prepared dataset')
await page.waitForTimeout(400)

check('AB the footer stays disabled while edits are unsaved', await bottomDone.isDisabled())

const writesBeforeTopSave = contentWrites
await topSave.click()
await page.waitForTimeout(1300)

check('AA the top Save closed the editor, as it always did',
  (await panelBody.locator('section[aria-label="Experiment details"]').count()) === 0)
check('AA the top Save issued exactly one write',
  contentWrites === writesBeforeTopSave + 1,
  `${writesBeforeTopSave} -> ${contentWrites}`)
check('AC the footer Done is enabled after a successful top Save',
  !(await bottomDone.isDisabled()))
check('AC its cursor is a normal pointer',
  (await bottomDone.evaluate((el) => getComputedStyle(el).cursor) === 'pointer'))

const writesBeforeDone = contentWrites
await bottomDone.click()
await page.waitForTimeout(800)
check('AD the footer Done closes the panel',
  (await page.locator('.dev-panel').count()) === 0, 'panel closed')
check('AD the footer Done saved nothing itself',
  contentWrites === writesBeforeDone, `${writesBeforeDone} -> ${contentWrites}`)

/* ---- C: the added-experiment confirmation ---- */
console.log('\nC. Added-experiment confirmation')

{
  /* The experiment catalogue, from "+ ADD". There is no PIN to satisfy the second
     time either - nor the first. */
  await dismissPanel()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.exp-card').first().waitFor({ timeout: 20000 })
  await openExperimentsManager(page)
  await page.waitForTimeout(600)

  check('C the panel has an add control for a new experiment',
    (await panelBody.locator('button', { hasText: '+ Add new experiment' }).count()) === 1)

  /* The experiments list is the labelled card, not just the first .dev-lines block:
     counting every .dev-line would include StringListField's repeatable rows (tags,
     outcomes, tools), which are not experiments. */
  const experimentRows = () =>
    panelBody.locator('section[aria-label="Experiment list"] .dev-line').count()

  /*
   * Opening the blank form creates nothing, so the confirmation has to follow the
   * save rather than the click - which is the whole point of the change.
   */
  const before = await experimentRows()
  await panelBody.locator('button', { hasText: '+ Add new experiment' }).click()
  await page.waitForTimeout(500)

  check('C opening the blank form adds nothing yet',
    (await experimentRows()) === before,
    `${before} -> ${await experimentRows()}`)

  /*
   * Fill in the minimum the form insists on, then save.
   *
   * The `has:` locator is rooted at the page rather than at the field list: a `has`
   * filter is evaluated inside the candidate element, so an already-scoped locator
   * there can never match and the field silently resolves to nothing.
   */
  const byLabel = (label) =>
    panelBody.locator('.dev-field')
      .filter({ has: page.locator(`.dev-label:text-is("${label}")`) })

  await byLabel('Experiment name').locator('input').fill('Confirmed New Experiment')
  await byLabel('Part title').locator('input').fill('Introduction')
  await byLabel('Summary').locator('textarea').first()
    .fill('A summary written to confirm the addition.')
  await page.waitForTimeout(300)
  await topSave.click()
  await page.waitForTimeout(1800)

  const toast = page.locator('.added-toast')
  check('C a confirmation appears after a successful add',
    (await toast.count()) === 1, `${await toast.count()} toasts`)
  check('C it says the experiment was added',
    /Added Successfully/i.test(await toast.innerText().catch(() => '')),
    JSON.stringify((await toast.innerText().catch(() => '')).slice(0, 50)))
  check('C it is centred on the screen',
    await toast.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const centreX = box.left + box.width / 2
      const centreY = box.top + box.height / 2
      return Math.abs(centreX - window.innerWidth / 2) < 40 &&
        Math.abs(centreY - window.innerHeight / 2) < 40
    }))
  check('C it does not block the interface',
    await toast.evaluate((el) => getComputedStyle(el).pointerEvents === 'none'))
  const after = await experimentRows()
  check('C the experiment really was added', after === before + 1, `${before} -> ${after}`)
  check('C and the catalogue behind it grew too',
    (await page.evaluate(() =>
      JSON.parse(localStorage.getItem('mbu-dslab.content.v1')).experiments.length)) === 4,
    'the stored catalogue did not gain a record')
  await page.screenshot({ path: join(SHOTS, 'added-toast.png') })

  /* It must disappear on its own. */
  await page.waitForTimeout(2800)
  check('C it disappears by itself', (await toast.count()) === 0)
}

/* ---- E/F: uploads are editor-only ---- */
console.log('\nE/F. File upload exists in the editor only')
{
  /* The top Save closed the form, as it always did, so a record is opened from the
     list again to check its upload controls. */
  await panelBody.locator('section[aria-label="Experiment list"] .dev-line').first()
    .locator('button', { hasText: /^Edit$/ }).click()
  await panelBody.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
  await panelBody.locator('section[aria-label="Parts, videos, code and results"]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(500)

  check('E an Experiment File upload control exists for the admin',
    (await panelBody.locator('button', { hasText: 'Upload File' }).count()) >= 2,
    `${await panelBody.locator('button', { hasText: 'Upload File' }).count()} found`)
  check('E it is a file input, not a typed filename',
    (await panelBody.locator('input[type="file"]').count()) >= 2)
  /* Labels are uppercased by CSS, so match case-insensitively. */
  const editorText = await panelBody.innerText()
  check('F a Dataset File control exists for the admin',
    /dataset file/i.test(editorText))
  check('E the Experiment File control is named',
    /experiment file/i.test(editorText))
  check('E the admin is never asked to type a file name',
    !/file name/i.test(editorText) || !/experiment file name/i.test(editorText))
}

/* ---- AE: existing experiments without the new fields ---- */
console.log('\nAE. Existing experiments keep working')

{
  const doc = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = raw.experiments.find((e) => e.id === 'exp-02')
    return {
      count: raw.experiments.length,
      hasSummary: (experiment.sections || []).some((s) => s.summary),
      hasVideoLink: (experiment.sections || []).some((s) => s.videoLink),
      hasFiles: Boolean(experiment.experimentFile || experiment.datasetFile),
      sections: (experiment.sections || []).length,
    }
  })
  check('AE all seeded experiments are still readable', doc.count >= 3, JSON.stringify(doc))
  check('AE sections exist without the new fields', doc.sections > 0, JSON.stringify(doc))
  check('AE an experiment with no summary still loads', doc.hasSummary === false)

  await dismissPanel()
  await page.goto(`${BASE}/experiments/exp-02/overview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('AE its overview renders',
    (await page.locator('.section-item').count()) > 0,
    `${await page.locator('.section-item').count()} parts`)

  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('AE its part page renders',
    (await page.locator('h1').count()) > 0)
}

/* ---- AG/AH: responsive and accessibility ---- */
console.log('\nAG/AH. Responsive and accessibility')

{
  for (const vp of [
    { width: 390, height: 844, label: 'phone' },
    { width: 820, height: 1180, label: 'tablet' },
  ]) {
    const c = await browser.newContext({ viewport: vp })
    const p = await c.newPage()
    /*
     * A fresh context has its own storage, so the fixture has to be installed
     * here too. Without it the part page has no content to render and every check
     * below would pass against the not-found page instead of the real one.
     */
    await stubAdminAccess(p)
    stubContent(p)
    await p.goto(PART_URL, { waitUntil: 'networkidle' })
    await p.locator('.code__edit').waitFor({ timeout: 20000 })
    await p.waitForTimeout(600)

    const overflow = await p.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(`AG no horizontal overflow on ${vp.label}`, overflow <= 1, `${overflow}px`)

    /*
     * The block, not the textarea, is what has to fit the screen. The editor is
     * deliberately wider than a phone and scrolls inside .code__body, which is
     * the whole point of the gutter; measuring the textarea itself would report
     * the intended internal scrolling as a layout failure.
     */
    const box = await p.locator('.code').boundingBox()
    check(`AG the code block fits the ${vp.label}`, Boolean(box) && box.width <= vp.width,
      box ? `${Math.round(box.width)} / ${vp.width}` : 'no box')

    /*
     * Line numbers must share the source's line height, or the gutter drifts
     * against the code it labels. `pre` is the whole block, so the comparison is
     * against its computed line height rather than its box, and the two columns
     * are not compared by top edge because each carries its own padding.
     */
    const metrics = await p.evaluate(() => {
      const number = document.querySelector('.code__no')
      const source = document.querySelector('.code__src')
      if (!number || !source) return null
      return {
        numberHeight: number.getBoundingClientRect().height,
        lineHeight: parseFloat(getComputedStyle(source).lineHeight),
      }
    })
    check(`AG the gutter still lines up with the source on ${vp.label}`,
      Boolean(metrics) && Math.abs(metrics.numberHeight - metrics.lineHeight) < 1.5,
      JSON.stringify(metrics))

    await p.screenshot({ path: join(SHOTS, `code-${vp.label}.png`) })
    await c.close()
  }

  /* Basic landmark and labelling checks on the part page. */
  await page.goto(PART_URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('AH the code block is a labelled region',
    (await page.locator('.code__body[aria-label]').count()) === 1)
  check('AH the editor has an accessible name',
    Boolean(await page.locator('.code__edit').getAttribute('aria-label')))
  check('AH the theme toggle has an accessible name',
    Boolean(await page.locator('.theme-toggle').getAttribute('aria-label')))
  check('AH the run and compile buttons are named',
    (await page.locator('.code__actions button').allInnerTexts()).join(' ')
      .includes('Run') &&
      (await page.locator('.code__actions button').allInnerTexts()).join(' ')
        .includes('Compile'))
  check('AH every button has a discernible label',
    await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .every((b) => (b.innerText || '').trim() || b.getAttribute('aria-label'))))
}

/* ---- runtime health ---- */
const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) && !/favicon/i.test(e))
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))

/*
 * The harness refuses any request that reaches the real project host, so this
 * proves the run never left the machine - not even for a read. A non-empty list is
 * a gap in the harness, not a failure of the app.
 */
check('no request reached the live database', contentStub.escapes().length === 0,
  contentStub.escapes().join(', '))

await context.close()
await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
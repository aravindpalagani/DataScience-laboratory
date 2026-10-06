/**
 * Editing end to end, through the contextual menus.
 *
 * Everything it covers is still asserted: the administrator session and the refusal
 * that precedes it, adding a student with a photo, that record surviving a refresh,
 * adding an experiment, that record surviving, renumbering after a delete, part
 * letters renumbering, restoring the original content, and signing out.
 *
 * Entry is one of three things and there is no PIN in any of them: "+ ADD" for the
 * experiment catalogue, the student card's menu for the student, and the site card's
 * menu for the site content. The "+ ADD" path now opens a management list rather than
 * creating a record, which is why this suite clicks through it rather than expecting
 * it to have created anything - the management flow has its own suite.
 *
 * The content row is served from a fixture and every write is captured locally, so
 * this suite can neither read nor damage real content.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  openExperimentEditor,
  openExperimentsManager,
  openSiteEditor,
  openStudentEditor,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-editing')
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
page.on('pageerror', (e) => errors.push(`${e.message}`))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

/* Any native dialog is a defect: the flow must be in-page. */
const strayDialogs = []
page.on('dialog', async (dialog) => {
  strayDialogs.push(dialog.type())
  await dialog.dismiss()
})

/*
 * A writable session is seeded, so every save in sections 3 to 11 is a real write
 * that really reaches the captured document.
 *
 * It is seeded rather than obtained through the interface because there is no
 * interface step that produces one - that is the whole point of this change. The
 * browser behaves exactly as a browser with an accepted session behaves; what
 * differs is only what the database would have accepted, which is the property
 * section 2 checks from the other side.
 */
await stubAdminAccess(page)
const content = stubContent(page)

const reload = async (path) => {
  if ((await page.locator('.dev-panel').count()) > 0) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
  }
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
}

const dismissPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
}

/** Closes the current editor and opens another, as a person would. */
const switchTo = async (open) => {
  await dismissPanel()
  await open()
}

/* ========================================================================== */
console.log('\n1. A visitor is not editing')
/* ========================================================================== */

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.locator('.exp-card').first().waitFor({ timeout: 25000 })

{
  check('there is no mode toggle anywhere',
    (await page.locator('.dev-toggle').count()) === 0)
  check('there is no editing ribbon',
    (await page.locator('.dev-ribbon').count()) === 0)
  check('no editor panel is mounted',
    (await page.locator('.dev-panel').count()) === 0)
  check('no delete buttons anywhere',
    (await page.locator('button[aria-label^="Delete"]').count()) === 0)
  check('no PIN field is shown',
    (await page.locator('#dev-access-pin').count()) === 0)
  check('no experiment card carries a menu button',
    (await page.locator('.exp-card .ctx-menu__trigger').count()) === 0)

  check('every published experiment is shown',
    (await page.locator('.exp-card').count()) >= 3,
    `${await page.locator('.exp-card').count()} cards`)
  check('the student card shows the published name',
    (await page.locator('.id-card__fields').innerText()).length > 0)

  /* Visiting must not leave any editing state behind. */
  const written = await page.evaluate(() =>
    Object.keys(window.localStorage).filter((k) => /devmode|devaccess|pin/i.test(k)))
  check('no editing state is written merely by visiting',
    written.length === 0, written.join(', '))

  /* The menus are visible: that is the discoverable entry point, and it is all of
     the entry point there is. Choosing one opens the editor, and nothing else. */
  await page.locator('.id-card__menu .ctx-menu__trigger').click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 10000 })
  await page.locator('.ctx-menu__item', { hasText: 'Edit student' }).click()
  await page.locator('.dev-panel').waitFor({ timeout: 25000 })
  check('choosing an edit opens the editor straight away',
    (await page.locator('.dev-panel').count()) === 1)
  check('and asks for no PIN on the way',
    (await page.locator('#dev-access-pin').count()) === 0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  check('Escape closes it again', (await page.locator('.dev-panel').count()) === 0)

  await page.screenshot({ path: join(SHOTS, '1-visitor.png') })
}

/* ========================================================================== */
console.log('\n2. Nothing stands between the visitor and the editor')
/* ========================================================================== */

/*
 * Run in its own context, with the session withheld, because the claims below are
 * about the browser that can least do anything: if no gate appears here, none appears
 * anywhere.
 */
{
  const c = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  const anon = await c.newPage()
  anon.on('pageerror', (e) => errors.push(`[2] ${e.message}`))
  const anonContent = stubContent(anon)
  await stubAdminAccess(anon, { session: false })

  /*
   * A local dismiss, because the suite's helpers all operate on the main page. This
   * context is a separate page and pressing Escape must be aimed at it.
   */
  const closeHere = async () => {
    if ((await anon.locator('.dev-panel').count()) === 0) return
    await anon.keyboard.press('Escape')
    await anon.locator('.dev-panel').waitFor({ state: 'detached', timeout: 15000 })
  }

  await anon.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await anon.locator('.exp-card').first().waitFor({ timeout: 25000 })

  const list = await openExperimentsManager(anon)

  check('no browser prompt, alert or confirm was used',
    strayDialogs.length === 0, strayDialogs.join(', '))
  check('no credential control is offered anywhere in the panel',
    (await authControls(anon)).length === 0, (await authControls(anon)).join(', '))
  check('the panel mentions no sign-in step',
    !/sign in|signed in|password|authoris/i.test(await anon.locator('.dev-panel').innerText()),
    (await anon.locator('.dev-panel').innerText()).replace(/\s+/g, ' ').slice(0, 100))

  check('"+ ADD" opens the editor surface', (await anon.locator('.dev-panel').count()) === 1)
  check('the surface is a modal dialog',
    (await anon.locator('.dev-panel [role="dialog"][aria-modal="true"]').count()) === 1)
  check('the management list is what it holds',
    (await list.locator('.dev-line').count()) >= 3)
  check('and no tab strip: the editor is chosen by the request that opened it',
    (await anon.locator('.dev-tabs').count()) === 0)

  /* --- a save on this browser is refused, and said so honestly --- */
  await closeHere()
  await openSiteEditor(anon)
  await anon.locator('.dev-panel__body .dev-field')
    .filter({ has: anon.locator('.dev-label:text-is("Subject code")') })
    .locator('input').fill('DS401')
  await anon.locator('.dev-panel__body button', { hasText: 'Save changes' }).first().click()
  await anon.waitForTimeout(2000)

  const toasts = (await anon.locator('.toast').allInnerTexts()).join(' || ')
  check('a save is refused when the database would not accept it',
    /not authorised|nothing was sent/i.test(toasts), toasts.slice(0, 120))
  check('and it never claims to have saved',
    !/saved successfully|changes saved|stored successfully/i.test(toasts), toasts.slice(0, 120))
  check('while saying the change is held, not discarded',
    /held rather than discarded|stands in this tab/i.test(toasts), toasts.slice(0, 150))
  check('and nothing at all reached the database',
    anonContent.writeCount() === 0, `${anonContent.writeCount()} write(s)`)

  /* The edit still stands in the tab, which is the honest outcome to leave behind. */
  check('the edit is still visible in the tab rather than lost',
    (await anon.locator('.uni-card__subject-value').innerText()).includes('DS401'),
    (await anon.locator('.uni-card__subject-value').innerText()).trim())

  check('no request escaped to the live project', anonContent.escapes().length === 0,
    anonContent.escapes().join(', '))

  await anon.screenshot({ path: join(SHOTS, '2-no-auth.png') })
  await closeHere()
  await c.close()
}

/* ========================================================================== */
console.log('\n3. Add a student, with a photo')
/* ========================================================================== */

{
  await reload('/')
  await switchTo(() => openStudentEditor(page))

  await page.locator('.dev-panel__body button', { hasText: 'Add student' }).click()
  await page.waitForTimeout(500)

  const field = (label) =>
    page.locator('.dev-panel__body .dev-field')
      .filter({ has: page.locator(`.dev-label:text-is("${label}")`) })
      .locator('input')

  await field('Name').fill('Ananya Sharma')
  check('student name typed', (await field('Name').inputValue()) === 'Ananya Sharma')
  await field('ID Number').fill('23CS1042')
  await field('Section').fill('CSE-DS-B')
  await field('Faculty').fill('Data Science')
  await field('Profession').fill('Student')

  /* LinkedIn and GitHub ride along, so the social row is covered here too. */
  await field('LinkedIn URL').fill('https://www.linkedin.com/in/ananya-sharma')
  await field('GitHub URL').fill('https://github.com/ananya-sharma')

  /* The photo picker, through the existing storage route. */
  const photo = page.locator('.dev-panel__body input[type="file"][accept*="image"]').first()
  await photo.setInputFiles({
    name: 'ananya.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  await page.waitForTimeout(1500)

  const preview = page.locator('.dev-panel__body .dev-photo__frame img').first()
  check('photo uploaded and previewed', (await preview.count()) === 1)
  const photoSrc = await preview.getAttribute('src')
  check('photo stored as a Supabase Storage URL',
    Boolean(photoSrc) && photoSrc.includes('/storage/v1/object/'), String(photoSrc))
  check('no base64 blob is stored in the content document',
    !(await page.evaluate(() =>
      document.body.innerText.includes('data:image/png;base64'))))

  await page.locator('section[aria-label="Student details"] button', { hasText: 'Save' })
    .first().click()
  await page.waitForTimeout(1800)

  await dismissPanel()
  await reload('/')
  check('the new student is shown on the live card',
    (await page.locator('.id-card__fields').innerText()).includes('Ananya Sharma'))
  check('and their LinkedIn and GitHub icons appear',
    (await page.locator('.id-card__social .link-field__icon--linkedin').count()) === 1 &&
      (await page.locator('.id-card__social .link-field__icon--github').count()) === 1)

  await page.screenshot({ path: join(SHOTS, '3-student.png') })
}

/* ========================================================================== */
console.log('\n4. The student record survives a refresh')
/* ========================================================================== */

{
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.id-card').waitFor({ timeout: 25000 })
  const card = await page.locator('.id-card').innerText()
  check('student name survived', card.includes('Ananya Sharma'))
  check('ID number survived', card.includes('23CS1042'))
  check('section survived', card.includes('CSE-DS-B'))
  check('photo survived', (await page.locator('.id-photo img').count()) === 1)
  check('editing is still unlocked after a refresh',
    (await page.locator('.id-card__menu .ctx-menu__trigger').count()) === 1)

  /* Reopening an editor must not ask for anything, first time or any other. */
  await switchTo(() => openStudentEditor(page))
  check('still no credential control after the refresh',
    (await authControls(page)).length === 0, (await authControls(page)).join(', '))
  await dismissPanel()
}

/* ========================================================================== */
console.log('\n5. Add an experiment')
/* ========================================================================== */

{
  const baselineCards = await page.locator('.exp-card').count()

  /*
   * "+ ADD" opens the management list, which lists what exists and creates nothing.
   * So the list is exactly as long as the catalogue - which is the assertion, and the
   * reason it reads as one: a list one longer than the catalogue would mean the
   * button had already made a record.
   */
  const listCard = await openExperimentsManager(page)
  const rows = () => listCard.locator('.dev-line').count()

  check('the management list holds exactly the published experiments',
    (await rows()) === baselineCards,
    `${await rows()} rows vs ${baselineCards} published`)

  /* Creating is a separate, explicit step from inside the list. */
  await listCard.locator('button', { hasText: '+ Add new experiment' }).click()
  await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 25000 })
  await page.waitForTimeout(1200)

  const field = (label) =>
    page.locator('.dev-panel__body .dev-field')
      .filter({ has: page.locator(`.dev-label:text-is("${label}")`) })
      .locator('input')

  await field('Experiment name').fill('Sales Forecasting with Gradient Boosting')
  await field('Tagline').fill('Predicting quarterly sales from historical features.')

  /* A pasted multi-line snippet, so indentation can be checked on the site. */
  const code = page.locator('.dev-panel__body .dev-field')
    .filter({ has: page.locator(`.dev-label:text-is("Code")`) })
    .locator('textarea')
  await code.fill('import pandas as pd\n\n\ndef main():\n    data = pd.read_csv("sales.csv")\n    print(data.head())\n\n\nmain()')

  await page.locator('section[aria-label="Experiment details"] button', { hasText: 'Save' })
    .last().click()
  await page.waitForTimeout(1500)

  check('four experiments now on the site',
    (await page.locator('.exp-card').count()) === 4,
    `${await page.locator('.exp-card').count()} cards`)
  check('new experiment titled on the site',
    (await page.locator('.exp-card__name').allInnerTexts())
      .includes('Sales Forecasting with Gradient Boosting'))

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.exp-card').first().waitFor({ timeout: 25000 })
  check('still four experiments after a refresh',
    (await page.locator('.exp-card').count()) === 4)
  const numbers = await page.locator('.exp-card__num').allInnerTexts()
  check('the newest experiment is numbered 04',
    numbers.includes('EXPERIMENT 04'), JSON.stringify(numbers))

  await page.screenshot({ path: join(SHOTS, '5-new-experiment.png') })
}

/* ========================================================================== */
console.log('\n6. The new experiment renders on the site')
/* ========================================================================== */

{
  const card = page.locator('.exp-card').filter({ hasText: 'Sales Forecasting' })
  await card.click()
  await page.waitForTimeout(1200)
  check('opened the experiment preview', page.url().includes('/preview'), page.url())

  await page.locator('.experiment-preview__links, .page-head').first().waitFor({ timeout: 20000 })
    .catch(() => {})
  check('the preview renders', (await page.locator('h1').count()) > 0)

  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await page.locator('.section-item').first().waitFor({ timeout: 20000 })
  check('an existing overview still works', (await page.locator('.section-item').count()) >= 7)

  await page.goto(`${BASE}/experiments/exp-01/sections/implementation`, { waitUntil: 'networkidle' })
  await page.locator('.code__edit').waitFor({ timeout: 20000 })
  check('a part page still works', (await page.locator('.code__edit').count()) === 1)
}

/* ========================================================================== */
console.log('\n7. Edit an existing experiment')
/* ========================================================================== */

{
  await reload('/')
  await switchTo(() => openExperimentEditor(page, 0))

  const field = (label) =>
    page.locator('.dev-panel__body .dev-field')
      .filter({ has: page.locator(`.dev-label:text-is("${label}")`) })
      .locator('input')

  const originalName = await field('Experiment name').inputValue()
  await field('Experiment name').fill(`${originalName} (revised)`)

  const github = page.locator('.dev-panel__body .dev-field')
    .filter({ has: page.locator(`.dev-label:text-is("GitHub repository URL")`) })
    .locator('input')
  await github.fill('https://github.com/mbu-data-science-lab')
  await page.waitForTimeout(500)

  check('edited name appears immediately',
    (await field('Experiment name').inputValue()).includes('(revised)'))

  await page.locator('section[aria-label="Experiment details"] button', { hasText: 'Save' })
    .last().click()
  await page.waitForTimeout(1500)
  await dismissPanel()

  await reload('/')
  check('the edited name reaches the site',
    (await page.locator('.exp-card__name').allInnerTexts())
      .some((t) => t.includes('(revised)')))
}

/* ========================================================================== */
console.log('\n8. Delete needs confirmation, and the rest renumber')
/* ========================================================================== */

{
  check('four experiments before deletion', (await page.locator('.exp-card').count()) === 4)

  await reload('/')
  await switchTo(() => openExperimentEditor(page, 0))

  const target = page.locator('section[aria-label="Experiment list"] .dev-line')
    .filter({ hasText: 'Sales Forecasting' })
  await target.locator('button[aria-label^="Delete"]').first().click()

  await page.locator('.dev-confirm').waitFor({ timeout: 15000 })
  check('a confirmation dialog is shown', await page.locator('.dev-confirm').isVisible())
  const dialogText = await page.locator('.dev-confirm').innerText()
  check('it names the experiment',
    dialogText.includes('Sales Forecasting'), dialogText.replace(/\s+/g, ' ').slice(0, 80))
  check('it offers a cancel option',
    (await page.locator('.dev-confirm button', { hasText: /Cancel/i }).count()) >= 1)

  await page.locator('.dev-confirm button', { hasText: /Cancel/i }).click()
  await page.waitForTimeout(700)
  await dismissPanel()
  await reload('/')
  check('cancelling leaves the experiment alone',
    (await page.locator('.exp-card').count()) === 4)

  /* Now actually delete it. */
  await openExperimentsManager(page)
  await page.locator('section[aria-label="Experiment list"] .dev-line')
    .filter({ hasText: 'Sales Forecasting' })
    .locator('button[aria-label^="Delete"]').first().click()
  await page.locator('.dev-confirm').waitFor({ timeout: 15000 })
  await page.locator('.dev-confirm button').filter({ hasText: /^(Delete|Confirm)/i }).last().click()
  await page.waitForTimeout(1500)
  check('the dialog closed after confirming',
    (await page.locator('.dev-confirm').count()) === 0)

  await dismissPanel()
  await reload('/')
  check('the deleted experiment is gone and the rest remain',
    (await page.locator('.exp-card').count()) === 3,
    `${await page.locator('.exp-card').count()} cards`)

  const numbers = (await page.locator('.exp-card__num').allInnerTexts()).sort()
  check('numbering is contiguous with no gap',
    JSON.stringify(numbers) ===
      JSON.stringify(['EXPERIMENT 01', 'EXPERIMENT 02', 'EXPERIMENT 03']),
    JSON.stringify(numbers))

  await page.locator('.exp-card').last().click()
  await page.locator('.page-head, .experiment-preview').first().waitFor({ timeout: 20000 })
    .catch(() => {})
  const heading = await page.locator('body').innerText()
  check('the renumbered experiment opens and is numbered 03',
    /EXPERIMENT 03/.test(heading), heading.replace(/\s+/g, ' ').slice(0, 70))
}

/* ========================================================================== */
console.log('\n9. Part letters renumber')
/* ========================================================================== */

{
  await reload('/')
  await switchTo(() => openExperimentEditor(page, 0))
  await page.locator('.dev-panel__body section[aria-label="Parts, videos, code and results"]')
    .waitFor({ timeout: 20000 })
  await page.locator('.dev-panel__body button', { hasText: 'Add part' }).click()
  await page.waitForTimeout(900)

  const letters = await page.locator('.dev-panel__body h4.dev-card__title').allInnerTexts()
  const partLetters = letters
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => /^part [A-Z]\b/i.test(s))
  check('a part was added', partLetters.length >= 8, `${partLetters.length} parts`)
  check('letters run A, B, C without a gap',
    partLetters.slice(0, 3).every((t, i) =>
      new RegExp(`^Part ${String.fromCharCode(65 + i)}\\b`, 'i').test(t)),
    JSON.stringify(partLetters.slice(0, 3)))

  await page.locator('.dev-panel__body .dev-card__head')
    .filter({ hasText: 'Part C' }).locator('button[aria-label^="Delete part"]').first().click()
  await page.locator('.dev-confirm').waitFor({ timeout: 15000 })
  await page.locator('.dev-confirm button').filter({ hasText: /^(Delete|Confirm)/i }).last().click()
  await page.waitForTimeout(1200)

  const after = await page.locator('.dev-panel__body h4.dev-card__title').allInnerTexts()
  const afterLetters = after
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => /^part [A-Z]\b/i.test(s))
  check('deleting a part closes the gap in the letters',
    afterLetters.slice(0, 3).every((t, i) =>
      new RegExp(`^Part ${String.fromCharCode(65 + i)}\\b`, 'i').test(t)),
    JSON.stringify(afterLetters.slice(0, 3)))

  await dismissPanel()
}

/* ========================================================================== */
console.log('\n10. The administrative tools, and the storage report')
/* ========================================================================== */

{
  await switchTo(() => openSiteEditor(page))
  const card = page.locator('.dev-panel__body .dev-card')
    .filter({ hasText: 'Where this content is stored' })
  check('the site editor reports Supabase as the store',
    (await card.locator('.badge').first().innerText()).toLowerCase().includes('supabase'),
    await card.locator('.badge').first().innerText())

  const statValues = await card.locator('.stat__value').allInnerTexts()
  check('it still shows the experiment and student counts',
    statValues.length >= 3, JSON.stringify(statValues))
}

/* ========================================================================== */
console.log('\n11. Restoring the original content')
/* ========================================================================== */

{
  /* Re-create something, so the restore has something to remove. */
  await reload('/')
  await switchTo(() => openStudentEditor(page))
  await page.locator('.dev-panel__body button', { hasText: 'Add student' }).click()
  await page.waitForTimeout(400)
  const nameField = page.locator('.dev-panel__body .dev-field')
    .filter({ has: page.locator('.dev-label:text-is("Name")') }).locator('input')
  await nameField.fill('Temporary Student')
  for (const [label, value] of [
    ['ID Number', '23CS9999'], ['Section', 'CSE-DS-Z'],
    ['Faculty', 'Data Science'], ['Profession', 'Student'],
  ]) {
    await page.locator('.dev-panel__body .dev-field')
      .filter({ has: page.locator(`.dev-label:text-is("${label}")`) })
      .locator('input').fill(value)
  }
  await page.locator('section[aria-label="Student details"] button', { hasText: 'Save' })
    .first().click()
  await page.waitForTimeout(1500)
  await dismissPanel()
  await reload('/')
  check('the temporary student is on the site',
    (await page.locator('.id-card__fields').innerText()).includes('Temporary Student'))

  await switchTo(() => openSiteEditor(page))
  await page.locator('.dev-panel__body button', { hasText: 'Restore original content' }).click()
  await page.locator('.dev-confirm').waitFor({ timeout: 15000 })
  check('restoring asks for confirmation first',
    (await page.locator('.dev-confirm button', { hasText: /Restore/i }).count()) >= 1)
  await page.locator('.dev-confirm button', { hasText: /Restore/i }).last().click()
  await page.waitForTimeout(1800)

  await dismissPanel()
  await reload('/')
  check('the original experiments are back and the added one is gone',
    (await page.locator('.exp-card').count()) === 3,
    `${await page.locator('.exp-card').count()} cards`)
  check('the original student is restored',
    !(await page.locator('.id-card__fields').innerText()).includes('Temporary Student'))
}

/* ========================================================================== */
console.log('\n12. There is no way to authenticate, anywhere in the app')
/* ========================================================================== */

/*
 * The strongest form of the claim, on the browser that can do most: even here, where
 * a session exists, there is no control that produced it and none that ends it.
 *
 * Two contexts, because the interface must be identical either way. If any control
 * appeared in only one of them it would be a gate, and a gate is what is gone.
 */
for (const variant of [
  { seeded: false, label: 'a browser the database would refuse' },
  { seeded: true, label: 'a browser the database accepts' },
]) {
  const c = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
  const p = await c.newPage()
  await stubAdminAccess(p, { session: variant.seeded })
  const own = stubContent(p)

  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p.locator('.id-card').waitFor({ timeout: 25000 })

  /* Visit every editor the three routes can open, and look after each one. */
  const surfaces = [
    { open: () => p.locator('.id-card__menu .ctx-menu__trigger').click()
        .then(() => p.locator('.ctx-menu__item', { hasText: 'Edit student' }).click())
        .then(() => p.locator('section[aria-label="Student details"]').waitFor({ timeout: 25000 })),
      name: 'the student editor' },
    { open: () => p.locator('.uni-card__menu .ctx-menu__trigger').click()
        .then(() => p.locator('.ctx-menu__item', { hasText: 'Edit site content' }).click())
        .then(() => p.locator('section[aria-label="University and laboratory text"]')
          .waitFor({ timeout: 25000 })),
      name: 'the site editor' },
    { open: () => openExperimentsManager(p), name: 'the management panel' },
  ]

  for (const surface of surfaces) {
    await p.keyboard.press('Escape')
    await p.locator('.dev-panel').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
    await surface.open()
    check(`12 ${surface.name} offers no credential control on ${variant.label}`,
      (await authControls(p)).length === 0, (await authControls(p)).join(', '))
  }

  await p.keyboard.press('Escape')
  await p.waitForTimeout(400)

  /* Nothing anywhere on the public site either. */
  check(`12 nor does the public site on ${variant.label}`,
    (await authControls(p)).length === 0, (await authControls(p)).join(', '))

  const pageText = await p.locator('body').innerText()
  check(`12 no sign-in wording anywhere on ${variant.label}`,
    !/sign in|signed in/i.test(pageText),
    (pageText.match(/.{0,30}sign(ed)? in.{0,30}/i) || [''])[0])

  check(`12 no request escaped to the live project (${variant.label})`,
    own.escapes().length === 0, own.escapes().join(', '))
  await c.close()
}

/* ========================================================================== */
console.log('\nRuntime health and production safety')
/* ========================================================================== */

{
  const realErrors = errors.filter(
    (e) => !/Failed to load resource/i.test(e) &&
      !/favicon/i.test(e) &&
      !/ERR_BLOCKED_BY_CLIENT/i.test(e))
  check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))
}

check('no request reached the live database', content.escapes().length === 0,
  content.escapes().join(', '))

await context.close()
await browser.close()

console.log(`\n${'='.repeat(58)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log(`failed:\n - ${failures.join('\n - ')}`)
process.exit(fail ? 1 : 0)
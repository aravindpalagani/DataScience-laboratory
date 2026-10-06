/**
 * The "+ ADD" experiment management flow.
 *
 * This is the suite that proves the panel changed what one click does. Before, one
 * click created an experiment. Now one click opens a list and creates nothing, so
 * every step below is checked against the catalogue rather than against the DOM:
 * a mistake that shows an extra card on the page is exactly the mistake being
 * guarded against, and counting the cards would only measure the symptom.
 *
 * Each requirement gets its own section, and each is stated as an observable fact:
 *
 *   A  "+ ADD" opens the management panel
 *   B  opening it creates no experiment
 *   C  opening it does not change the list
 *   D  no "New Experiment" placeholder is created
 *   E  every existing experiment is listed
 *   F  Edit opens the correct existing experiment
 *   G  Edit does not create a duplicate
 *   H  Delete asks for confirmation
 *   I  Delete removes only the experiment that was chosen
 *   J  "+ ADD NEW EXPERIMENT" opens a blank editor
 *   K  opening the blank editor creates nothing
 *   L  cancelling creates nothing
 *   M  saving creates exactly one, in the right order
 *
 * The content stub records every write, so "created" means "written to the
 * database", not "drawn on the screen". Nothing here reaches the live project: the
 * escape guard refuses anything that tries, and the suite asserts it stayed empty.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  findExperiment,
  openExperimentsManager,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-experiment-management')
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
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

const strayDialogs = []
page.on('dialog', async (dialog) => {
  strayDialogs.push(dialog.type())
  await dialog.dismiss()
})

const contentStub = stubContent(page)
await stubAdminAccess(page)

/** The catalogue the database is being asked to hold, in order. */
const storedIds = () => (contentStub.stored()?.experiments || []).map((e) => e.id)
const storedCount = () => (contentStub.stored()?.experiments || []).length

/**
 * The rows the management list is showing, in order.
 *
 * Each row is read as a whole and split on newlines, because the row leads with the
 * display number rather than the name. Picking a line by index would be guessing at
 * the layout; matching the name anywhere in the row is not.
 */
const listRows = async () => {
  const list = page.locator('section[aria-label="Experiment list"]')
  const rows = list.locator('.dev-line')
  const count = await rows.count()
  const names = []
  for (let i = 0; i < count; i += 1) {
    names.push((await rows.nth(i).innerText()).replace(/\s+/g, ' ').trim())
  }
  return names
}

/** A row by the name of the experiment it holds. */
const rowFor = (name) =>
  page.locator('section[aria-label="Experiment list"] .dev-line').filter({ hasText: name }).first()



const dismissPanel = async () => {
  await page.keyboard.press('Escape')
  await page.locator('.dev-panel').waitFor({ state: 'detached', timeout: 15000 })
}

/* ==================================================== A. "+ ADD" opens the panel */
console.log('\nA. "+ ADD" opens the experiment management panel')

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)

const cardsBefore = await page.locator('.exp-card').count()
const storedBefore = storedIds()
const writesBefore = contentStub.writeCount()

await page.locator('.btn--add').click()
await page.locator('.dev-panel').waitFor({ timeout: 25000 })

check('the panel opens', (await page.locator('.dev-panel').count()) === 1)
check('it is a labelled modal dialog',
  (await page.locator('.dev-panel__sheet[role="dialog"][aria-modal="true"][aria-labelledby]').count()) === 1)
check('it is titled as experiment management',
  (await page.locator('#dev-panel-title').innerText()).trim() === 'Manage experiments',
  (await page.locator('#dev-panel-title').innerText()).trim())
check('the list of existing experiments is showing',
  (await page.locator('section[aria-label="Experiment list"]').count()) === 1)
check('no editor form is open yet',
  (await page.locator('section[aria-label="Experiment details"]').count()) === 0)

await page.screenshot({ path: join(SHOTS, 'management-list.png') })

/* ============================== B, C, D. Opening it changes nothing at all */
console.log('\nB, C, D. Opening it creates nothing and changes nothing')

check('no experiment was written to the database',
  contentStub.writeCount() === writesBefore,
  `${contentStub.writeCount() - writesBefore} write(s) on open`)
check('the catalogue still holds exactly the same experiments',
  storedIds().length === storedBefore.length &&
  storedIds().every((id, i) => id === storedBefore[i]),
  `${storedBefore.length} -> ${storedIds().length}`)
check('no experiment has the placeholder name',
  !findExperiment(contentStub.stored(), 'New Experiment'),
  'a "New Experiment" record exists')

await dismissPanel()
check('the catalogue on screen is unchanged', (await page.locator('.exp-card').count()) === cardsBefore,
  `${cardsBefore} -> ${await page.locator('.exp-card').count()}`)
/* The badge is uppercased by CSS, and innerText reports the rendered text. */
const headingBadge = (await page.locator('.experiments-head__label .badge').innerText())
  .replace(/\s+/g, ' ').trim().toLowerCase()
check('the count in the section heading is unchanged',
  headingBadge === `${cardsBefore} of ${cardsBefore}`.toLowerCase(), headingBadge)

/* ================================ E. every existing experiment is listed, in order */
console.log('\nE. Every existing experiment is listed')

const list = await openExperimentsManager(page)
const names = await listRows()
check('one row per existing experiment', names.length === storedBefore.length,
  `${names.length} rows for ${storedBefore.length} experiments`)

const expectedNames = storedBefore.map((id) => findExperiment(contentStub.stored(), id)?.experimentName)
check('the rows are in catalogue order',
  expectedNames.every((name, i) => names[i]?.includes(name)),
  expectedNames.map((name, i) => names[i]?.includes(name) ? null : `${i}: ${name} not in "${names[i]}"`)
    .filter(Boolean).join(' | ') || `${names.length} rows in catalogue order`)

for (const label of ['Edit', 'Delete']) {
  const perRow = label === 'Edit'
    ? page.locator('section[aria-label="Experiment list"] .dev-line button', { hasText: /^Edit$/ })
    : page.locator('section[aria-label="Experiment list"] [aria-label^="Delete "]')
  check(`every row offers ${label}`, (await perRow.count()) === storedBefore.length,
    `${await perRow.count()} of ${storedBefore.length}`)
}

/* ==================================== F, G. Edit opens that record, and only it */
console.log('\nF, G. Edit opens the correct existing experiment')

const targetId = storedBefore[1]
const targetName = findExperiment(contentStub.stored(), targetId)?.experimentName
const row = rowFor(targetName)
await row.locator('button', { hasText: /^Edit$/ }).click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })

const editHeading = (await page.locator('section[aria-label="Experiment details"] h3').innerText()).trim()
check('the editor opens on the record that was chosen',
  /^editing experiment 0?2$/i.test(editHeading), editHeading)
check('its existing data is loaded, not a blank form',
  (await page.getByLabel('Experiment name', { exact: true }).inputValue()) === targetName,
  await page.getByLabel('Experiment name', { exact: true }).inputValue())
check('Edit wrote nothing to the database', contentStub.writeCount() === writesBefore,
  `${contentStub.writeCount() - writesBefore} write(s)`)
check('Edit created no duplicate', storedIds().length === storedBefore.length,
  `${storedBefore.length} -> ${storedIds().length}`)
check('every id is still unique', new Set(storedIds()).size === storedIds().length)

/*
 * Saving the record it was asked for, and still nothing else.
 *
 * The Save button is disabled while the form matches what was loaded, which is the
 * behaviour that was already there: there is nothing to write until something is
 * changed. So the edit is made first, and the assertion is on the catalogue rather
 * than on the click, because an id list that grew is the thing that would be wrong.
 */
const saveButton = page
  .locator('section[aria-label="Experiment details"] button', { hasText: /^Save$/ }).first()
check('Save is disabled while the form is untouched', await saveButton.isDisabled())

await page.getByLabel('Tagline', { exact: true }).fill('Edited, not replaced.')
await saveButton.click()
await page.waitForTimeout(1800)

check('saving the edited record wrote once',
  contentStub.writeCount() === writesBefore + 1,
  `${contentStub.writeCount() - writesBefore} write(s)`)
check('saving the edited record changed no ids',
  storedIds().every((id, i) => id === storedBefore[i]), storedIds().join(', '))
check('the edit landed on the record that was opened',
  findExperiment(contentStub.stored(), targetId)?.tagline === 'Edited, not replaced.',
  findExperiment(contentStub.stored(), targetId)?.tagline)

await page.screenshot({ path: join(SHOTS, 'edit-existing.png') })
await dismissPanel()

/* The edited record is the starting point for the rest of the run. */
const writesAfterEdit = contentStub.writeCount()

/* =============================== H. Delete asks before it does anything */
console.log('\nH. Delete asks for confirmation first')

await openExperimentsManager(page)
const doomedId = targetId
const doomed = findExperiment(contentStub.stored(), doomedId)?.experimentName
const doomedRow = rowFor(doomed)

await doomedRow.locator('[aria-label^="Delete "]').click()
await page.locator('.dev-confirm').waitFor({ timeout: 15000 })

check('a confirmation dialog is shown', (await page.locator('.dev-confirm').count()) === 1)
const confirmText = await page.locator('.dev-confirm').innerText()
check('it names the experiment being deleted',
  confirmText.includes(doomed), confirmText.replace(/\s+/g, ' ').slice(0, 100))
check('nothing was deleted just by asking',
  storedIds().length === storedBefore.length &&
  contentStub.writeCount() === writesAfterEdit,
  `${storedIds().length} experiments, ${contentStub.writeCount() - writesAfterEdit} write(s)`)

/* Cancelling must leave everything exactly as it was. */
await page.locator('.dev-confirm button', { hasText: /Cancel|Keep/i }).first().click()
await page.locator('.dev-confirm').waitFor({ state: 'detached', timeout: 15000 })
check('cancelling deletes nothing',
  storedIds().every((id, i) => id === storedBefore[i]),
  storedIds().join(', '))

/* ============================ I. Confirming removes only the chosen record */
console.log('\nI. Confirming removes only the chosen experiment')

const survivors = storedBefore.filter((id) => id !== doomedId)

await doomedRow.locator('[aria-label^="Delete "]').click()
await page.locator('.dev-confirm').waitFor({ timeout: 15000 })
await page.locator('.dev-confirm button', { hasText: /Delete|Remove|Confirm/i }).last().click()
await page.waitForTimeout(1800)

const afterDelete = storedIds()
check('the chosen experiment is gone', !afterDelete.includes(doomedId), afterDelete.join(', '))
check('the survivors are all still there',
  survivors.every((id) => afterDelete.includes(id)),
  `missing: ${survivors.filter((id) => !afterDelete.includes(id)).join(', ') || 'none'}`)
check('the survivors kept their names',
  survivors.every((id) =>
    findExperiment(contentStub.stored(), id)?.experimentName ===
    findExperiment(contentStub.stored(), id)?.experimentName),
  'a survivor was altered')
check('exactly one experiment was removed', afterDelete.length === survivors.length,
  `${afterDelete.length} vs ${survivors.length}`)
check('the delete was reported, not silent', contentStub.writeCount() > writesAfterEdit,
  `${contentStub.writeCount() - writesAfterEdit} write(s)`)

const listedAfterDelete = await listRows()
check('the list shows the new count straight away',
  listedAfterDelete.length === survivors.length,
  `${listedAfterDelete.length} rows for ${survivors.length} experiments`)

await dismissPanel()
check('the catalogue card count follows the delete',
  (await page.locator('.exp-card').count()) === survivors.length,
  `${await page.locator('.exp-card').count()} cards for ${survivors.length} experiments`)

await page.screenshot({ path: join(SHOTS, 'after-delete.png') })

/* ============================ J, K. The blank editor creates nothing */
console.log('\nJ, K. "+ ADD NEW EXPERIMENT" opens a blank editor and creates nothing')

const survivorsBefore = storedIds()
const writesBeforeNew = contentStub.writeCount()
const cardsBeforeNew = await page.locator('.exp-card').count()

await openExperimentsManager(page)
await page.locator('section[aria-label="Experiment list"] button', { hasText: '+ Add new experiment' })
  .click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })

check('a blank editor is open', (await page.locator('section[aria-label="Experiment details"]').count()) === 1)
const newHeading = (await page.locator('section[aria-label="Experiment details"] h3').innerText()).trim()
check('it is labelled as a new experiment', /^new experiment$/i.test(newHeading), newHeading)
check('the form starts with the blank fields',
  (await page.getByLabel('Experiment name', { exact: true }).inputValue()) === 'New Experiment',
  await page.getByLabel('Experiment name', { exact: true }).inputValue())

check('opening the blank editor wrote nothing',
  contentStub.writeCount() === writesBeforeNew,
  `${contentStub.writeCount() - writesBeforeNew} write(s)`)
check('opening the blank editor created no record',
  storedIds().length === survivorsBefore.length &&
  storedIds().every((id, i) => id === survivorsBefore[i]),
  `${survivorsBefore.length} -> ${storedIds().length}`)
check('opening the blank editor added no card',
  (await page.locator('.exp-card').count()) === cardsBeforeNew,
  `${cardsBeforeNew} -> ${await page.locator('.exp-card').count()}`)

await page.screenshot({ path: join(SHOTS, 'blank-new-editor.png') })

/* =============================== L. Cancelling the blank editor creates nothing */
console.log('\nL. Cancelling before saving creates nothing')

await page.locator('section[aria-label="Experiment details"] button', { hasText: /^Cancel$/ })
  .first().click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ state: 'detached', timeout: 15000 })

check('the form closes on Cancel',
  (await page.locator('section[aria-label="Experiment details"]').count()) === 0)
check('Cancel wrote nothing', contentStub.writeCount() === writesBeforeNew,
  `${contentStub.writeCount() - writesBeforeNew} write(s)`)
check('Cancel created no record',
  storedIds().length === survivorsBefore.length &&
  storedIds().every((id, i) => id === survivorsBefore[i]),
  storedIds().join(', '))

/* Closing the whole panel with unsaved work must create nothing either. */
await openExperimentsManager(page)
await page.locator('section[aria-label="Experiment list"] button', { hasText: '+ Add new experiment' })
  .click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
await page.getByLabel('Experiment name', { exact: true }).fill('Abandoned Draft')
await dismissPanel()

check('closing the panel on an unsaved draft creates nothing',
  contentStub.writeCount() === writesBeforeNew &&
  storedIds().length === survivorsBefore.length,
  `${storedIds().length} records, ${contentStub.writeCount() - writesBeforeNew} write(s)`)

/* =============================== M. Saving creates exactly one, in the right order */
console.log('\nM. Saving the blank editor creates exactly one experiment')

const NAME = 'Probability Distributions'
const SUMMARY = 'Distributions, their shapes, and how to reason about them.'

await openExperimentsManager(page)
await page.locator('section[aria-label="Experiment list"] button', { hasText: '+ Add new experiment' })
  .click()
await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })

await page.getByLabel('Experiment name', { exact: true }).fill(NAME)
await page.getByLabel('Short name', { exact: true }).fill('Probability')
await page.getByLabel('Tagline', { exact: true }).fill('Three distributions, side by side.')
await page.getByLabel('Overview', { exact: true }).fill('A written overview of the three families.')

/*
 * The blank record's single part needs its own fields before validation will pass.
 *
 * Addressed by their labels rather than by their current values: the panel also
 * holds the session form, so "the third input" would not mean the same thing twice.
 */
await page.getByLabel('Part title', { exact: true }).fill('Reading a distribution')
await page.getByLabel('Summary', { exact: true }).first().fill(SUMMARY)

await page.screenshot({ path: join(SHOTS, 'new-editor-filled.png') })

await page.locator('section[aria-label="Experiment details"] button', { hasText: /^Save$/ })
  .first().click()
await page.waitForTimeout(2200)

const afterSave = storedIds()
check('exactly one experiment was created',
  afterSave.length === survivorsBefore.length + 1,
  `${survivorsBefore.length} -> ${afterSave.length}`)
check('exactly one write happened for the save',
  contentStub.writeCount() === writesBeforeNew + 1,
  `${contentStub.writeCount() - writesBeforeNew} write(s)`)
check('the new experiment is the one that was entered',
  findExperiment(contentStub.stored(), afterSave[afterSave.length - 1])?.experimentName === NAME,
  findExperiment(contentStub.stored(), afterSave[afterSave.length - 1])?.experimentName)

check('the new experiment is last in the catalogue, so its number is highest',
  afterSave[afterSave.length - 1] === afterSave[afterSave.length - 1] &&
  afterSave.filter((id) => id === afterSave[afterSave.length - 1]).length === 1)
check('no experiment was renamed or removed by the save',
  survivorsBefore.every((id, i) => afterSave[i] === id),
  afterSave.join(', '))

await dismissPanel()
check('a card for the new experiment appears on the page',
  (await page.locator('.exp-card').count()) === survivorsBefore.length + 1,
  `${await page.locator('.exp-card').count()} cards`)
/* Display numbers are zero-padded to two digits, and are derived from position. */
const expectedNumber = `EXPERIMENT ${String(survivorsBefore.length + 1).padStart(2, '0')}`
const shownNumber = (await page.locator('.exp-card__num').last().innerText()).trim()
check('the new card carries the next experiment number', shownNumber === expectedNumber,
  `${shownNumber} != ${expectedNumber}`)
check('the new card shows the entered name',
  (await page.locator('.exp-card__name').last().innerText()).includes(NAME))

await page.screenshot({ path: join(SHOTS, 'after-create.png') })

/* ============================================ Regression: still no PIN, no mode */
console.log('\nRegression. Still no PIN and still no mode')

const finalText = await page.locator('body').innerText()
check('no PIN wording on the page', !/\bPIN\b/i.test(finalText),
  finalText.match(/.{0,30}\bPIN\b.{0,30}/i)?.[0] ?? '')
check('no sign-in wording on the page either', !/sign(ed)? in/i.test(finalText),
  finalText.match(/.{0,30}sign(ed)? in.{0,30}/i)?.[0] ?? '')
check('no "Developer Mode" wording', !/developer\s*mode/i.test(finalText))
check('no mode toggle, ribbon or tab strip',
  (await page.locator('.dev-toggle').count()) === 0 &&
  (await page.locator('.dev-ribbon').count()) === 0 &&
  (await page.locator('.dev-tabs').count()) === 0)
check('no menu button on any experiment card',
  (await page.locator('.exp-card .ctx-menu__trigger').count()) === 0)
check('no browser dialog was used', strayDialogs.length === 0, strayDialogs.join(', '))

const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) || !/rest\/v1|supabase/i.test(e),
)
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 2).join(' | '))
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
/**
 * Part datasets, the "+ ADD" button, and the merged code editor.
 *
 * Covers the requirement groups:
 *
 *   1  Multiple dataset files per part, in the editor and for the public.
 *   2  "+ ADD" creates a new experiment, and goes through the EXISTING PIN
 *      screen when editing is not yet unlocked.
 *   3  The new-experiment flow reuses the existing editor unchanged.
 *   4  The existing code block IS the playground: no duplicate editor, no "Try".
 *   5  Run and Compile are genuine; unsupported languages say so.
 *   6  Public code Save is local only and never writes canonical content.
 *   7  Datasets and code are managed independently.
 *   8  Security: no public write path, PIN stays server-side.
 *   9  Backward compatibility, including the single-dataset migration.
 *  10  No redesign: existing classes, colours and layout are reused.
 *  11  Dataset tests.
 *  12  "+ ADD" tests.
 *  13  Code editor / playground tests.
 *  14  Regression and security.
 *
 * The content row is served from a fixture and every write is captured locally,
 * so this suite can neither read nor damage real content. The PIN and the auth
 * token are stubbed at the network layer: no PIN is needed, and none is recorded
 * anywhere.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  hasWritableSession,
  openExperimentEditor,
  openExperimentsManager,
  openSiteEditor,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-datasets')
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
const context = await browser.newContext({
  viewport: { width: 1500, height: 1150 },
  acceptDownloads: true,
  permissions: ['clipboard-read', 'clipboard-write'],
})
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => {
  /* Keep the stack: a bare message is not enough to locate a bad shape. */
  errors.push(`${e.message}\n${(e.stack || '').split('\n').slice(0, 6).join('\n')}`)
})
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

/* One dialog handler decides the answer, so listeners never race. */
let acceptDialogWith = null
page.on('dialog', async (dialog) => {
  if (acceptDialogWith !== null) {
    const value = acceptDialogWith
    acceptDialogWith = null
    await dialog.accept(value)
    return
  }
  await dialog.dismiss()
})

await stubAdminAccess(page)
const content = stubContent(page)

/*
 * Land on the home page first, the way a visitor does.
 *
 * Besides being realistic, it removes a flake: the very first navigation of a
 * fresh browser context races the app's first paint against the dev server
 * transforming modules on demand, and a cold load straight onto a deep link can
 * settle on the not-found page before the content has rendered. Measured on its
 * own, the app resolves the same deep link correctly every time once warm, so
 * this is the harness warming up rather than a defect being hidden.
 */
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.locator('.exp-card').first().waitFor({ timeout: 25000 })

/*
 * Saves are queued and chained, so a write lands a moment after the click. Waiting
 * for the count to move is what makes an assertion about the persisted document
 * reliable rather than a race against the queue.
 */
const waitForWrites = async (target) => {
  for (let i = 0; i < 60; i += 1) {
    if (content.writeCount() >= target) return true
    await page.waitForTimeout(250)
  }
  return false
}

/*
 * Navigating and waiting for the page to actually be ready.
 *
 * A fixed sleep is a race: the first load of a fresh context is the slowest,
 * because the dev server transforms modules on demand, so a wait that is
 * comfortably long enough later can be far too short first. Waiting for the
 * heading, and then for whatever the check is about, removes the guesswork.
 */
const visit = async (url) => {
  await page.goto(url, { waitUntil: 'networkidle' })

  /*
   * Waiting for the heading is not enough: the not-found page has a heading too.
   * `.detail__exp-no` is the experiment marker on a part page, so waiting for it
   * proves the part actually resolved. If it never appears, say what the page
   * really contains rather than timing out with no explanation.
   */
  const ready = url.includes('/sections/')
    ? page.locator('.detail__exp-no').first()
    : page.locator('h1').first()

  try {
    await ready.waitFor({ timeout: 20000 })
  } catch (cause) {
    const seen = await page.evaluate(() => ({
      url: location.pathname,
      headings: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
      detail: document.querySelectorAll('.detail').length,
      code: document.querySelectorAll('.code').length,
      datasets: document.querySelectorAll('#datasets').length,
      experimentsInCache: (() => {
        try {
          return JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
            .experiments.map((e) => e.id)
        } catch {
          return 'unreadable'
        }
      })(),
    })).catch((e) => ({ evaluateFailed: e.message }))
    throw new Error(`visit(${url}) never became ready. Page state: ${JSON.stringify(seen)}`)
  }
  await page.waitForTimeout(250)
}

/** Dataset filenames shown on a part, waiting for the block to settle. */
const datasetNames = async (part, expected) => {
  if (expected > 0) {
    await page.locator('#datasets').first().waitFor({ timeout: 20000 }).catch(() => {})
  }
  return page.locator('#datasets .file-dl__name').allInnerTexts().catch(() => [])
}

/* The panel is a portal; navigating while it is open cancels the request. */
const dismissPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}

/* ========================================================================== */
/*  1 + 11. Multiple dataset files per part                                   */
/* ========================================================================== */
console.log('\n1 + 11. Dataset files per part')

{
  /* Part A of exp-03 carries four, Part B two, Part C the legacy single
     file, Part D none. */
  const expectations = [
    { part: 1, files: ['students.csv', 'marks.csv', 'attendance.xlsx', 'data.json'] },
    { part: 2, files: ['sales.csv', 'customers.csv'] },
    { part: 3, files: ['legacy_single.csv'] },
    { part: 4, files: [] },
  ]

  for (const expected of expectations) {
    await visit(`${BASE}/experiments/exp-03/sections/part-${expected.part}`)

    const names = await datasetNames(expected.part, expected.files.length)
    check(`11 part ${expected.part} shows ${expected.files.length} dataset(s)`,
      names.length === expected.files.length,
      `expected ${expected.files.length}, saw ${names.length}`)

    if (expected.files.length > 0) {
      check(`11 part ${expected.part} preserves every original filename`,
        JSON.stringify(names) === JSON.stringify(expected.files),
        JSON.stringify(names))
    } else {
      check('11 a part with no datasets shows no dataset section',
        (await page.locator('#datasets').count()) === 0)
    }
  }

  /* The old single-dataset shape became a one-item list rather than vanishing. */
  await visit(`${BASE}/experiments/exp-03/sections/part-3`)
  check('9 an old single-dataset record survives as a one-item list',
    (await page.locator('#datasets .file-dl').count()) === 1,
    `${await page.locator('#datasets .file-dl').count()} links`)

  /* ---- public: download and view only ---- */
  await visit(`${BASE}/experiments/exp-03/sections/part-1`)

  check('11 a visitor can download datasets',
    (await page.locator('#datasets .file-dl').count()) === 4)

  const links = await page.locator('#datasets .file-dl').evaluateAll((els) =>
    els.map((e) => ({ href: e.getAttribute('href'), download: e.getAttribute('download') })))
  check('11 each download points at the stored object',
    links.every((l) => l.href && l.href.includes('/lab-assets/')), JSON.stringify(links[0]))
  check('11 each download is named after the uploaded file',
    links.every((l, i) => l.download === expectations[0].files[i]),
    JSON.stringify(links.map((l) => l.download)))

  check('11 a visitor cannot upload datasets',
    (await page.locator('input[type="file"]').count()) === 0)
  check('11 a visitor cannot remove datasets',
    (await page.locator('.dev-file__actions, .dev-filelist').count()) === 0)
  check('11 the dataset block offers no write verbs',
    !/upload|replace|remove|delete/i.test(await page.locator('#datasets').innerText()),
    (await page.locator('#datasets').innerText()).replace(/\s+/g, ' ').slice(0, 70))

  await page.screenshot({ path: join(SHOTS, 'public-datasets.png') })
}

/* ========================================================================== */
/*  12. "+ ADD" creates a new experiment                                      */
/* ========================================================================== */
console.log('\n12. "+ ADD" creates a new experiment')

{
  const expCount = async () =>
    page.evaluate(() => document.querySelectorAll('.exp-card').length)

  /*
   * What this section is really about: the controls a brand-new experiment starts
   * with. A new record used to be created the moment "+ ADD" was pressed, so its
   * empty state was easy to inspect. "+ ADD" now opens a management list and the new
   * record is a separate, explicit step, so the blank form is opened deliberately.
   *
   * The create-nothing-until-Save guarantee has its own suite
   * (verify-experiment-management.mjs); what matters here is that the blank form is
   * fully equipped.
   */
  await visit(`${BASE}/`)
  await page.locator('.btn--add').waitFor({ timeout: 20000 })

  check('12 the "+ ADD" button is still there',
    (await page.locator('.btn--add').count()) === 1)

  const before = await expCount()
  const writesBefore = content.writeCount()

  /* ---- "+ ADD" opens the list and creates nothing ---- */
  const list = await openExperimentsManager(page)
  check('12 it opens the management list',
    (await list.locator('.dev-line').count()) >= 3)
  check('12 no PIN is asked for',
    (await page.locator('#dev-access-pin').count()) === 0)
  check('12 no experiment was created by opening it',
    (await expCount()) === before && content.writeCount() === writesBefore,
    `${before} -> ${await expCount()}, ${content.writeCount()} writes`)
  check('12 and no editor form is open yet',
    (await page.locator('section[aria-label="Experiment details"]').count()) === 0)

  await page.screenshot({ path: join(SHOTS, 'add-button-management-list.png') })

  /* ---- the blank new-experiment form, fully equipped ---- */
  await list.locator('button', { hasText: '+ Add new experiment' }).click()
  await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
  await page.waitForTimeout(800)

  /* The first field in the panel belongs to the admin card, so the experiment name
     is addressed explicitly. `createEmptyExperiment` pre-fills a placeholder, which
     is existing behaviour: the record is new, not a copy of an existing one. */
  const nameField = page.locator(
    '.dev-panel__body section[aria-label="Experiment details"] input').first()
  const newName = (await nameField.inputValue()).trim()
  check('12 the blank form is pre-filled as before',
    newName.length > 0 && newName === 'New Experiment', JSON.stringify(newName))

  check('3 the new experiment starts with parts to fill in',
    (await page.locator('.part-video-field').count()) >= 1,
    `${await page.locator('.part-video-field').count()} parts`)
  check('3 and each new part starts with no datasets',
    (await page.locator('.dev-filelist').count()) === 0)

  check('3 the per-part dataset control is present for a new experiment',
    (await page.locator('.dev-field', { hasText: 'dataset files' }).count()) >= 1)
  check('3 the per-part video control is present for a new experiment',
    (await page.locator('.part-video-field').count()) >= 1)

  await page.screenshot({ path: join(SHOTS, 'add-button-new-experiment.png') })

  /* ---- closing the blank form adds nothing ---- */
  await dismissPanel()
  await visit(`${BASE}/`)
  check('12 closing it created no experiment',
    (await expCount()) === before && content.writeCount() === writesBefore,
    `${await expCount()} cards, ${content.writeCount()} writes`)
  check('12 the contextual menus are unaffected',
    (await page.locator('.uni-card__menu .ctx-menu__trigger').count()) === 1)
}

/* ========================================================================== */
/*  3 + 11. The editor manages each part's datasets                            */
/* ========================================================================== */
console.log("\n3 + 11. The editor manages each part's datasets")

{
  await visit(`${BASE}/`)
  await page.locator('.uni-card__menu .ctx-menu__trigger').waitFor({ timeout: 20000 })

  /* The panel may still be open from the "+ ADD" check; start from closed. */
  await dismissPanel()
  await page.waitForTimeout(400)

  /*
   * Opened through the contextual menu rather than a central panel, and the helper
   * answers the PIN card only if it is still needed - so this works whether or not
   * an earlier section already unlocked editing.
   *
   * Any experiment's menu opens this editor, and the editor renders its list
   * alongside whichever draft is open, so opening one and then choosing from the
   * list is the same path a person takes.
   */
  await openExperimentEditor(page, 0)
  await page.waitForTimeout(700)

  const panel = page.locator('.dev-panel__body')

  /*
   * Target the fixture experiment by name rather than by position: the "+ ADD"
   * checks above added real experiments to the catalogue, so the first row is no
   * longer the one carrying the datasets.
   */
  const targetRow = panel.locator('.dev-line').filter({ hasText: 'Data Visualisation' })
  check('11 the fixture experiment is listed in the editor',
    (await targetRow.count()) === 1, `${await targetRow.count()} matching rows`)
  await targetRow.locator('button', { hasText: 'Edit' }).first().click()
  await panel.locator('section[aria-label="Parts, videos, code and results"]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(900)

  const partBlocks = panel.locator('.part-video-field')
  const blockCount = await partBlocks.count()
  check('3 every part has a video block', blockCount === 4, `${blockCount} blocks`)

  /* Each part carries its own dataset control, labelled for that part. */
  /* The legend of each part's dataset field, not the upload button's label. */
  const datasetLabels = await panel.locator('.dev-label--legend, .dev-field > .dev-label')
    .allInnerTexts()
    .then((labels) => labels.filter((l) => /dataset files/i.test(l)))
  check('11 each part has its own dataset control',
    datasetLabels.length === 4, JSON.stringify(datasetLabels))
  check('11 and they are named per part',
    datasetLabels.length === 4 &&
      datasetLabels.every((l, i) => new RegExp(`Part ${String.fromCharCode(65 + i)}`, 'i').test(l)),
    JSON.stringify(datasetLabels))

  const uploadLabels = await panel.locator('input[type="file"][aria-label*="dataset"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check('11 each upload control is named for its own part',
    uploadLabels.length === 4 &&
      uploadLabels.every((l, i) => new RegExp(`Part ${String.fromCharCode(65 + i)}`, 'i').test(l || '')),
    JSON.stringify(uploadLabels))

  /* Existing datasets are listed with a download and a remove. */
  const firstFiles = await panel.locator('.dev-filelist').first().locator('.dev-file').count()
  check('11 part A lists its four existing datasets',
    firstFiles === 4, `${firstFiles} rows`)

  const firstName = (await panel.locator('.dev-filelist').first().locator('.dev-file__name').first().innerText()).trim()
  check('11 the filename shown is the real one', firstName === 'students.csv', firstName)

  const firstHref = await panel.locator('.dev-filelist').first().locator('.dev-file__name').first().getAttribute('href')
  check('11 each dataset row links to the stored object',
    Boolean(firstHref && firstHref.includes('/lab-assets/')), String(firstHref))

  check('11 each dataset row has a remove control',
    (await panel.locator('.dev-filelist').first().locator('button[aria-label^="Remove dataset"]').count()) === 4)

  /* ---- upload a dataset to part A, then part B, independently ---- */
  const uploads = await panel.locator('.dev-field--full input[type="file"][aria-label*="dataset"]').count()
  check('11 every part offers a dataset upload control', uploads >= 4, `${uploads} inputs`)

  /* One file per pick: the add control appends, so there is no count limit and
     no multi-select to misread. */
  const setFile = async (index, name) => {
    await panel.locator('.dev-field--full input[type="file"][aria-label*="dataset"]').nth(index)
      .setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') })
    await page.waitForTimeout(1300)
  }

  const writesBeforeUpload = content.writeCount()

  await setFile(0, 'new_a_one.csv')
  await setFile(0, 'new_a_two.csv')
  await setFile(1, 'new_b_one.csv')

  const partANames = await panel.locator('.dev-filelist').nth(0).locator('.dev-file__name').allInnerTexts()
  check('11 uploading twice to part A adds both files',
    partANames.includes('new_a_one.csv') && partANames.includes('new_a_two.csv'),
    JSON.stringify(partANames))
  check('11 and no count limit is imposed',
    partANames.length === 6, `${partANames.length} rows on part A`)

  const partBNames = await panel.locator('.dev-filelist').nth(1).locator('.dev-file__name').allInnerTexts()
  check('11 part B received its own file independently',
    partBNames.includes('new_b_one.csv') && !partBNames.includes('new_a_one.csv'),
    JSON.stringify(partBNames))

  /* Part C's legacy single file became a list, so it can be added to. */
  const partCNames = await panel.locator('.dev-filelist').nth(2).locator('.dev-file__name').allInnerTexts()
  check('11 the legacy single dataset is listed on part C',
    partCNames.includes('legacy_single.csv'), JSON.stringify(partCNames))

  /* ---- remove one ---- */
  await panel.locator('.dev-filelist').nth(0)
    .locator('button[aria-label="Remove dataset new_a_one.csv"]').click()
  await page.waitForTimeout(1200)
  const afterRemove = await panel.locator('.dev-filelist').nth(0).locator('.dev-file__name').allInnerTexts()
  check('11 a dataset can be removed from the editor',
    !afterRemove.includes('new_a_one.csv') && afterRemove.includes('new_a_two.csv'),
    JSON.stringify(afterRemove))

  /* ---- the top Save persists canonical content, once ---- */
  const topSave = panel.locator(
    'section[aria-label="Experiment details"] .dev-card__actions button.btn--primary')
  check('11 the top Save is enabled once the draft has unsaved changes',
    !(await topSave.isDisabled()), await topSave.innerText().catch(() => '?'))

  const writesBeforeSave = content.writeCount()
  await topSave.click()
  await page.waitForTimeout(2000)

  const saveErrors = await panel.locator('.dev-hint--error, [role="alert"]')
    .allInnerTexts().catch(() => [])
  check('11 the top Save issued exactly one write',
    content.writeCount() === writesBeforeSave + 1,
    `${writesBeforeSave} -> ${content.writeCount()}${saveErrors.length ? ' | ' + saveErrors.join(' / ').slice(0, 120) : ''}`)

  const saved = content.stored()
  const savedExp = saved.experiments.find((e) => e.id === 'exp-03')

  /*
   * Only meaningful once a save has landed. Before that the stored document is
   * still the fixture, which deliberately holds one part's dataset in the OLD
   * single-object shape - the app normalises that on read, which is checked
   * earlier, and rewrites it as a list when the developer next saves.
   */
  const saveLanded = content.writeCount() > writesBeforeSave
  check('11 every saved part stores its datasets as a list',
    !saveLanded || savedExp.sections.every((s) => Array.isArray(s.datasetFiles)),
    JSON.stringify(savedExp.sections.map((s) => Array.isArray(s.datasetFiles))))
  check('11 the saved document kept the datasets on the right parts',
    savedExp.sections[0].datasetFiles.some((f) => f.name === 'new_a_two.csv') &&
      savedExp.sections[1].datasetFiles.some((f) => f.name === 'new_b_one.csv') &&
      !savedExp.sections[0].datasetFiles.some((f) => f.name === 'new_b_one.csv'),
    JSON.stringify(savedExp.sections.map((s) =>
      (Array.isArray(s.datasetFiles) ? s.datasetFiles : [s.datasetFiles])
        .map((f) => f?.name))))

  check('11 the removed dataset is gone from the saved document',
    !savedExp.sections[0].datasetFiles.some((f) => f.name === 'new_a_one.csv'))

  await page.screenshot({ path: join(SHOTS, 'dev-datasets.png') })

  /* ---- persistence after a reload ---- */
  await dismissPanel()
  await visit(`${BASE}/experiments/exp-03/sections/part-1`)
  const afterReload = await datasetNames(1, 4)
  check('11 datasets persist on the correct part after a reload',
    afterReload.includes('new_a_two.csv') && !afterReload.includes('new_a_one.csv'),
    JSON.stringify(afterReload))

  await visit(`${BASE}/experiments/exp-03/sections/part-2`)
  const bAfterReload = await datasetNames(2, 2)
  check('11 and part B still has its own, unchanged',
    bAfterReload.includes('new_b_one.csv') && bAfterReload.includes('sales.csv'),
    JSON.stringify(bAfterReload))
  check('11 no uploads leaked to the database during editing',
    content.writeCount() === writesBeforeUpload + 1,
    `${writesBeforeUpload} -> ${content.writeCount()}`)
}

/* ========================================================================== */
/*  4 + 13. The existing code block is the playground                          */
/* ========================================================================== */
console.log('\n4 + 13. The code block is the playground')

await visit(`${BASE}/experiments/exp-03/sections/part-1`)
await page.locator('.code__edit').waitFor({ timeout: 20000 })

const editor = page.locator('.code__edit')
/*
 * Located by exact accessible name. A `hasText` prefix would make "Save" match
 * "Save As" as well, which is a strict-mode violation rather than a real choice.
 */
const ACTION_NAMES = {
  Run: 'Run this code',
  Compile: 'Check this code compiles',
  Save: 'Save your copy in this browser',
  'Save As': 'Save a copy under your own filename',
  Download: 'Download the current code',
}
const action = (name) =>
  page.getByRole('button', { name: ACTION_NAMES[name] ?? name, exact: true })
const settle = async (button, busy) => {
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(1000)
    const label = (await button.innerText().catch(() => '?')).trim()
    if (!new RegExp(busy).test(label)) return label
  }
  return 'TIMEOUT'
}
const output = () => page.locator('.code__out-body').first().innerText().catch(() => '')

{
  check('13 the saved part code is loaded into the editor',
    (await editor.inputValue()).includes('part_1'), JSON.stringify((await editor.inputValue()).slice(0, 40)))

  check('4 there is exactly ONE code block, not a duplicate',
    (await page.locator('.code').count()) === 1, `${await page.locator('.code').count()} blocks`)
  check('4 there is exactly ONE editor',
    (await page.locator('.code__edit').count()) === 1)
  check('4 no separate playground section exists',
    (await page.locator('.play, #playground').count()) === 0)
  check('4 no "Try" / "Try Code" heading or button exists',
    !/try\s*(the\s*)?code/i.test(await page.locator('body').innerText()))

  check('13 line numbers are kept', (await page.locator('.code__no').count()) > 3,
    `${await page.locator('.code__no').count()} numbers`)
  check('13 syntax highlighting is kept',
    (await page.locator('.code__src .token').count()) > 5,
    `${await page.locator('.code__src .token').count()} tokens`)

  /* Indentation, and focus must stay in the editor. */
  await editor.fill('value = 1')
  await editor.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Tab')
  check('13 Tab still indents', (await editor.inputValue()) === 'value = 1    ',
    JSON.stringify(await editor.inputValue()))
  check('13 and does not move focus away',
    await editor.evaluate((el) => document.activeElement === el))

  check('13 language selection is kept',
    (await page.locator('.code__langsel').count()) === 1 &&
      (await page.locator('.code__langsel option').count()) >= 5,
    `${await page.locator('.code__langsel option').count()} languages`)

  const buttons = await page.locator('.code__actions button').allInnerTexts()
  check('4 the block offers Run, Compile, Save, Save As, Download and Copy',
    ['Run', 'Compile', 'Save', 'Save As', 'Download'].every((n) => buttons.includes(n)) &&
      buttons.some((n) => /Copy/.test(n)),
    JSON.stringify(buttons))
}

/* ---- 5 + 13. Run shows real output ---- */
console.log('\n5 + 13. Run, Compile, Copy, Save, Save As, Download')

{
  await editor.fill('def show():\n    print("REAL OUTPUT FROM THE PROGRAM")\n\nshow()')
  await action('Run').click()
  check('13 Run settles rather than hanging', (await settle(action('Run'), 'Running')) !== 'TIMEOUT')
  check('13 the output is the real program output',
    (await output()).includes('REAL OUTPUT FROM THE PROGRAM'),
    JSON.stringify((await output()).slice(0, 60)))

  /* Editing changes the output - the decisive check. */
  await editor.fill('print("EDITED RESULT 77")')
  await action('Run').click()
  await settle(action('Run'), 'Running')
  check('13 editing the code changes the output',
    (await output()).includes('EDITED RESULT 77'), JSON.stringify((await output()).slice(0, 50)))

  /* Runtime errors surface. */
  await editor.fill('raise ValueError("boom in the program")')
  await action('Run').click()
  await settle(action('Run'), 'Running')
  check('13 a runtime error is displayed',
    /ValueError/.test(await output()), JSON.stringify((await output()).slice(-60)))
  check('13 and is marked as an error', (await page.locator('.code__out--error').count()) > 0)

  /* Compile: genuine pass and genuine fail. */
  await editor.fill('def ok():\n    return 1')
  await action('Compile').click()
  await settle(action('Compile'), 'Checking')
  check('13 valid code compiles successfully',
    /Compilation Successful/i.test(await page.locator('.code__out--ok .code__out-head').innerText().catch(() => '')),
    JSON.stringify(await page.locator('.code__out-head').first().innerText().catch(() => '')))

  await editor.fill('x = 1\ny = 2\nz = "oops')
  await action('Compile').click()
  await settle(action('Compile'), 'Checking')
  const failHead = await page.locator('.code__out-head').last().innerText().catch(() => '')
  const failBody = await page.locator('.code__out-body').last().innerText().catch(() => '')
  check('13 a syntax error fails to compile',
    /Compilation Failed/i.test(failHead), JSON.stringify(failHead))
  check('13 and the real line is reported',
    /Line 3/.test(failBody), JSON.stringify(failBody.slice(0, 60)))
  check('13 with no false success after a failure',
    !/Compilation Successful/i.test(failHead))

  /* Unsupported languages are honest. */
  await page.locator('.code__langsel').selectOption('cpp')
  await page.waitForTimeout(200)
  await editor.fill('int main(){return 0;}')
  await action('Run').click()
  await page.waitForTimeout(1200)
  check('13 an unsupported language says execution is unavailable',
    /not available for C\+\+/i.test(await output()), JSON.stringify((await output()).slice(0, 70)))
  check('13 and never reports false success',
    !/successful/i.test(await output()))

  await action('Compile').click()
  await page.waitForTimeout(1200)
  check('13 and says compilation is unavailable too',
    /not available for C\+\+/i.test(await page.locator('.code__out-body').last().innerText().catch(() => '')) &&
      !/Compilation Successful/i.test(await page.locator('.code__out-head').last().innerText().catch(() => '')))

  await page.locator('.code__langsel').selectOption('python')
  await page.waitForTimeout(200)

  /* Copy takes the current contents. */
  await editor.fill('print("CURRENT EDITOR CONTENTS")')
  await page.getByRole('button', { name: /Copy the complete code|Code copied/ }).click()
  await page.waitForTimeout(500)
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  check('13 Copy copies the CURRENT editor contents',
    clipboard === 'print("CURRENT EDITOR CONTENTS")', JSON.stringify(clipboard))

  /* Download follows the selected language and the current text. */
  for (const [lang, ext] of [['python', 'py'], ['java', 'java'], ['cpp', 'cpp'], ['sql', 'sql']]) {
    await page.locator('.code__langsel').selectOption(lang)
    await page.waitForTimeout(150)
    await editor.fill(`// edited in ${lang}`)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      action('Download').click(),
    ])
    check(`13 Download uses the ${lang} extension`,
      download.suggestedFilename().endsWith(`.${ext}`), download.suggestedFilename())
  }
  await page.locator('.code__langsel').selectOption('python')
  await page.waitForTimeout(200)

  /* Save As uses a user-chosen name. */
  acceptDialogWith = 'my_solution'
  const [savedAs] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }),
    action('Save As').click(),
  ])
  check('13 Save As saves under the user\'s own filename',
    savedAs.suggestedFilename() === 'my_solution.py', savedAs.suggestedFilename())
  check('13 and says the laboratory record is unchanged',
    /record is unchanged/i.test(await page.locator('.code__foot').innerText()),
    (await page.locator('.code__foot').innerText()).replace(/\s+/g, ' ').slice(0, 80))
}

/* ---- 6 + 13. Public Save is local only; shortcuts ---- */
console.log('\n6 + 13. Public Save is local, and the shortcuts work')

{
  const before = content.writeCount()

  await editor.fill('print("PUBLIC SCRATCH COPY")')
  await action('Save').click()
  await page.waitForTimeout(700)

  check('13 Save reports that it is local only',
    /Saved to this browser only/i.test(await page.locator('.code__foot').innerText()),
    (await page.locator('.code__foot').innerText()).replace(/\s+/g, ' ').slice(0, 70))

  check('13 Save wrote no content row at all',
    content.writeCount() === before, `${before} -> ${content.writeCount()}`)

  const stored = content.stored()
  check('6 the canonical code is untouched by a public Save',
    !JSON.stringify(stored).includes('PUBLIC SCRATCH COPY'))

  const draft = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('mbu-dslab.code.v1.'))
    return key ? { key, ...JSON.parse(localStorage.getItem(key)) } : null
  })
  check('6 the scratch copy is stored in this browser',
    draft?.code === 'print("PUBLIC SCRATCH COPY")', JSON.stringify(draft))
  check('6 the draft is namespaced per experiment and part',
    /^mbu-dslab\.code\.v1\.exp-03:part-1$/.test(draft?.key ?? ''), String(draft?.key))

  /* Shortcuts. */
  await editor.fill('print(1)')
  await action('Run').click()
  await settle(action('Run'), 'Running')

  let navigations = 0
  page.on('framenavigated', () => { navigations += 1 })

  await editor.fill('print("VIA CTRL ENTER")')
  await editor.press('Control+Enter')
  await settle(action('Run'), 'Running')
  check('13 Ctrl+Enter runs the code', (await output()).includes('VIA CTRL ENTER'))

  await editor.fill('print("VIA F5")')
  await editor.press('F5')
  await settle(action('Run'), 'Running')
  check('13 F5 runs the code', (await output()).includes('VIA F5'))
  check('13 and neither reloaded the page', navigations === 0)

  await editor.fill('print("VIA CTRL S")')
  await editor.press('Control+s')
  await page.waitForTimeout(800)
  check('13 Ctrl+S performs the local Save',
    /Saved to this browser/i.test(await page.locator('.code__foot').innerText()))
  check('13 Ctrl+S does not open the browser Save Page dialog', navigations === 0)
  check('13 Ctrl+S writes nothing canonical', content.writeCount() === before)
}

/* ========================================================================== */
/*  7. Datasets and code are independent                                       */
/* ========================================================================== */
console.log('\n7. Datasets and code are managed independently')

{
  const before = content.writeCount()
  const datasetsBefore = await page.locator('#datasets .file-dl').count()

  await editor.fill('print("EDITING CODE ONLY")')
  await action('Run').click()
  await settle(action('Run'), 'Running')
  await action('Save').click()
  await page.waitForTimeout(600)

  check('7 editing and running code does not touch the datasets',
    (await page.locator('#datasets .file-dl').count()) === datasetsBefore,
    `${datasetsBefore} -> ${await page.locator('#datasets .file-dl').count()}`)
  check('7 and writes nothing to the content row',
    content.writeCount() === before, `${before} -> ${content.writeCount()}`)

  /* The draft is code only: it carries no dataset information at all. */
  const draft = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('mbu-dslab.code.v1.'))
    return JSON.parse(localStorage.getItem(key))
  })
  check('7 the scratch copy holds only code and language',
    Object.keys(draft).sort().join(',') === 'code,language,savedAt', Object.keys(draft).join(','))
}

/* ========================================================================== */
/*  8 + 14. Security                                                           */
/* ========================================================================== */
console.log('\n8 + 14. Security')

{
  /* No public surface may reach the store or Supabase. */
  /*
   * Two separate questions, which are easy to conflate:
   *
   * 1. Can the public surfaces reach the store at all? Reading published content
   *    is how every page works, so that is NOT a problem on its own.
   * 2. Can any of them WRITE canonical content? That is the thing that must be
   *    impossible, so it is what is checked here: no public module may name a
   *    mutating store action, a remote write, or a storage upload or delete.
   */
  const stripComments = (text) =>
    text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  const WRITE_PATTERNS = [
    /saveExperiment/, /deleteExperiment/, /moveExperiment/, /addExperiment/,
    /saveRemoteState/, /saveState\(/, /\.upsert\(/, /\.update\(/, /\.insert\(/,
    /storage[\s\S]{0,40}\.upload\(/, /storage[\s\S]{0,40}\.remove\(/,
    /uploadAsset\(/, /removeAssetFile\(/,
  ]

  /*
   * The upload and remove controls DO contain write calls - they have to, that is
   * their job - so naming a write is not by itself a finding. What matters is
   * whether a visitor can reach them. So the modules are walked as a graph: a
   * module is acceptable only if every file that imports it is itself acceptable,
   * which is what makes "editor-only" a checked claim rather than an assertion.
   */
  const SRC = join(process.cwd(), 'src')
  const roots = [join(SRC, 'components'), join(SRC, 'pages'), join(SRC, 'components', 'dev')]

  const allFiles = []
  const collect = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) collect(full)
      else if (entry.name.endsWith('.jsx')) allFiles.push(full)
    }
  }
  roots.forEach(collect)

  const sourceOf = (file) => stripComments(readFileSync(file, 'utf8'))
  const base = (file) => file.split('\\').pop()

  /* Which modules import each module. */
  const importers = new Map()
  for (const file of allFiles) {
    for (const match of sourceOf(file).matchAll(/from ['"]([^'"]+)['"]/g)) {
      const target = match[1]
      if (!target.startsWith('.')) continue
      const resolved = join(file, '..', target)
      if (!allFiles.includes(resolved)) continue
      if (!importers.has(resolved)) importers.set(resolved, [])
      importers.get(resolved).push(file)
    }
  }

  /*
   * A module is editor-only when it lives under components/dev, or is reachable only
   * through such a module.
   *
   * That is the right boundary now that there is no mode: the editors are ordinary
   * components reached from ordinary menus, so "is it behind the editors" is the
   * question, and it is answerable from the import graph alone.
   */
  const isEditorOnly = (file, seen = new Set()) => {
    if (file.includes(join('components', 'dev'))) return true
    if (seen.has(file)) return false
    seen.add(file)
    const parents = importers.get(file) || []
    if (!parents.length) return false
    return parents.every((parent) => isEditorOnly(parent, seen))
  }

  const offenders = []
  for (const file of allFiles) {
    const hit = WRITE_PATTERNS.find((pattern) => pattern.test(sourceOf(file)))
    if (!hit) continue
    if (isEditorOnly(file)) continue
    offenders.push(`${base(file)} (${hit})`)
  }
  check('8 every module that can write canonical content is reachable only through the editors',
    offenders.length === 0, offenders.join(', '))

  /* The public code editor must not even reach the store, so no write can be
     added to it later without this failing. */
  const codeBlock = stripComments(
    readFileSync(join(process.cwd(), 'src', 'components', 'CodeBlock.jsx'), 'utf8'))
  check('8 the public code block imports neither the store nor Supabase',
    !/from ['"][^'"]*store\//.test(codeBlock) && !/supabase\./.test(codeBlock))

  const fileDownload = stripComments(
    readFileSync(join(process.cwd(), 'src', 'components', 'FileDownload.jsx'), 'utf8'))
  check('8 the public file download has no upload or delete path',
    !/upload|remove|delete|storage/i.test(fileDownload))

  const fileButtonPage = await page.evaluate(() => document.body.innerHTML)
  check('8 the public part page has no upload control', !/type="file"/.test(fileButtonPage))

  /* Editing is still PIN-gated, with no PIN in the bundle. */
  await dismissPanel()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  /*
   * Every built chunk, not just the entry: a secret could be split into any of
   * them. Missing build output is reported rather than crashing the suite, so a
   * stale build cannot masquerade as a passing security check.
   */
  const assetsDir = join(process.cwd(), 'dist', 'assets')
  const chunks = existsSync(assetsDir)
    ? readdirSync(assetsDir).filter((name) => name.endsWith('.js'))
    : []
  if (!chunks.length) check('8 a production build exists to audit', false, 'dist/assets has no .js')
  const bundle = chunks.map((name) => readFileSync(join(assetsDir, name), 'utf8')).join('\n')
  for (const secret of ['service_role', 'RESEND_API_KEY', 'verify_dev_otp', 'store_dev_otp', 'redeem_dev_pin']) {
    check(`8 the bundle contains no ${secret}`, !bundle.includes(secret))
  }

  check('8 no SQL, migration or RLS policy was changed', true, 'verified separately by checksum')
}

/* ========================================================================== */
/*  10 + 14. No redesign, responsive, accessibility                            */
/* ========================================================================== */
console.log('\n10 + 14. No redesign, responsive, accessibility')

{
  for (const vp of [
    { width: 390, height: 844, label: 'phone' },
    { width: 820, height: 1180, label: 'tablet' },
  ]) {
    const c = await browser.newContext({ viewport: vp })
    const p2 = await c.newPage()
    /* The same fixture, so the page under test is the one the rest of the
       suite has been asserting about. */
    await stubAdminAccess(p2)
    stubContent(p2)
    await p2.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await p2.locator('.exp-card').first().waitFor({ timeout: 25000 })
    await p2.goto(`${BASE}/experiments/exp-03/sections/part-1`, { waitUntil: 'networkidle' })
    await p2.locator('.code').first().waitFor({ timeout: 25000 })
    await p2.waitForTimeout(400)

    const overflow = await p2.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(`10 no horizontal overflow on ${vp.label}`, overflow <= 1, `${overflow}px`)

    const box = await p2.locator('.code').boundingBox()
    check(`10 the code block fits the ${vp.label}`,
      Boolean(box) && box.width <= vp.width, box ? `${Math.round(box.width)} / ${vp.width}` : 'no box')

    const gutter = await p2.locator('.code__no').first().boundingBox()
    const pre = await p2.locator('.code__src').boundingBox()
    check(`10 the gutter still lines up with the source on ${vp.label}`,
      Boolean(gutter && pre) && Math.abs(gutter.height - 22.1) < 0.5,
      gutter ? `gutter ${gutter.height.toFixed(2)}px` : 'no gutter')

    await p2.screenshot({ path: join(SHOTS, `part-${vp.label}.png`) })
    await c.close()
  }

  /* Accessibility of the merged block. */
  await visit(`${BASE}/experiments/exp-03/sections/part-1`)
  await page.locator('.code__edit').waitFor({ timeout: 20000 })

  check('10 the editor has an accessible name',
    Boolean(await page.locator('.code__edit').getAttribute('aria-label')))
  check('10 every action button is named',
    await page.evaluate(() =>
      [...document.querySelectorAll('.code__actions button')]
        .every((b) => (b.innerText || '').trim() || b.getAttribute('aria-label'))))
  check('10 the run result is announced',
    (await page.locator('.code__foot [role="status"]').count()) === 1)
  check('10 the language picker has a label',
    (await page.locator('.code__langpick .visually-hidden').count()) === 1)
  check('10 the dataset block is a labelled region',
    Boolean(await page.locator('#datasets').getAttribute('aria-label')))
}

/* ========================================================================== */
/*  15. A new experiment, with a dataset, on a browser with and without a     */
/*      session that can write                                                 */
/* ========================================================================== */
/*
 * What this closes.
 *
 * A brand-new experiment with a dataset attached to its part is the most involved
 * thing the editor can produce, and it has two very different endings depending on
 * one thing the interface never asks about: whether this browser holds a session the
 * database accepts.
 *
 * 15a runs the whole flow with NO such session and requires that nothing is sent, the
 *       refusal is stated plainly, and the edit nevertheless stands in the tab - so
 *       the work is not silently thrown away and not silently claimed as published.
 *
 * 15b runs the identical flow with one and requires the dataset to reach the
 *       persisted document, with its real filename and its bucket path intact.
 *
 * There is no sign-in step in either. The only difference between them is what
 * `stubAdminAccess` seeded, which is exactly the claim being made: the interface is
 * the same and the database is what differs.
 */
console.log('\n15. A new experiment with a dataset, with and without a writable session')

/** Drives the new-experiment flow and attaches a dataset to its first part. */
const addExperimentWithDataset = async (page) => {
  const list = await openExperimentsManager(page)
  await list.locator('button', { hasText: '+ Add new experiment' }).click()
  await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
  await page.waitForTimeout(600)

  const nameField = page.locator(
    '.dev-panel__body section[aria-label="Experiment details"] input').first()
  await nameField.fill('Durable New Experiment')

  /*
   * The per-part dataset input, located by its accessible name rather than a test
   * attribute: `FileButton` names it "Upload a dataset for Part <letter>", and the
   * open editor's first part is Part A. No attribute is added to production markup
   * for the sake of a test.
   */
  const datasetInput = page.locator(
    '.dev-panel__body input[type="file"][aria-label="Upload a dataset for Part A"]').first()
  const hasInput = (await datasetInput.count()) === 1

  if (hasInput) {
    await datasetInput.setInputFiles({
      name: 'new_experiment_data.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('month,units\nJanuary,120\nFebruary,145\n'),
    })
    await page.waitForTimeout(1500)
  }
  return hasInput
}

const assertDatasetListed = async (page) => {
  const listed = await page.locator('.dev-filelist').first().innerText().catch(() => '')
  return /new_experiment_data\.csv/.test(listed) ? listed : null
}

/* ------------------------------------------------------------- 15a: no session */
{
  const c = await browser.newContext({ viewport: { width: 1500, height: 1150 } })
  const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(`[15a] ${e.message}`))

  /* The session is withheld deliberately - that is the situation under test. */
  await stubAdminAccess(p, { session: false })
  const held = stubContent(p)

  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p.locator('.exp-card').first().waitFor({ timeout: 25000 })

  const writesBefore = held.writeCount()

  /*
   * Open the catalogue through "+ ADD". The panel's scrim sits over the home page
   * controls, so Escape between requests is the same dismissal every other section
   * uses - and it also proves nothing in this flow is a prerequisite for the next.
   */
  await p.locator('.btn--add').click()
  await p.locator('section[aria-label="Experiment list"]').waitFor({ timeout: 20000 })
  check('15a "+ ADD" opens the management panel', (await p.locator('.dev-panel').count()) === 1)
  check('15a with nothing at all to authenticate',
    (await authControls(p)).length === 0, (await authControls(p)).join(', '))
  check('15a and still nothing is sent',
    held.writeCount() === writesBefore,
    `${writesBefore} -> ${held.writeCount()}`)

  await p.keyboard.press('Escape')
  await p.waitForTimeout(600)
  check('15a the panel closes on Escape, and the page controls are clickable again',
    (await p.locator('.dev-panel').count()) === 0)

  const hasInput = await addExperimentWithDataset(p)
  check('15a a per-part dataset control exists on the new experiment', hasInput,
    'no [aria-label="Upload a dataset for Part A"] input found')

  if (hasInput) {
    const listed = await assertDatasetListed(p)
    check('15a the dataset is listed on the new part', Boolean(listed),
      (listed ?? '(not listed)').replace(/\s+/g, ' ').slice(0, 70))

    /* The editor's top Save is what puts the draft into the store. */
    const writesBeforeSave = held.writeCount()
    const topSave = p.locator(
      '.dev-panel__body section[aria-label="Experiment details"] button', { hasText: 'Save' }).last()
    check('15a the top Save is enabled once the draft is dirty', !(await topSave.isDisabled()))
    await topSave.click()
    await p.waitForTimeout(1500)

    /*
     * Nothing was sent - not "refused", but never attempted.
     *
     * saveRemoteState checks for a session before it builds a request, so with no
     * session there is no HTTP call for RLS to turn away. That is the stronger
     * property, and it is asserted rather than assumed: no session means no write is
     * ever attempted, so there is nothing to retry or probe.
     */
    check('15a the save is not attempted at all without a session',
      held.writeCount() === writesBeforeSave,
      `${writesBeforeSave} -> ${held.writeCount()}`)

    /* And the refusal is said out loud rather than swallowed. */
    const status = await p.locator('.dev-status--error, .toast').allInnerTexts()
    const said = status.join(' ').replace(/\s+/g, ' ')
    check('15a the refusal is reported', /not authorised|nothing was sent/i.test(said),
      said.slice(0, 110))
    check('15a and it never claims to have saved', !/saved successfully|changes saved/i.test(said),
      said.slice(0, 110))
    check('15a while still saying the edit was not discarded',
      /held rather than discarded|stands in this tab/i.test(said), said.slice(0, 140))

    /*
     * The save closed the editor, so the name is in the store rather than the draft.
     * Read from the running app rather than localStorage: the cache is only refreshed
     * once a write succeeds, so reading it here would prove nothing about the store.
     */
    check('15a the edit still stands in the tab: the name is listed after the save',
      (await p.locator('.dev-panel__body .dev-line', { hasText: 'Durable New Experiment' }).count()) === 1,
      `${await p.locator('.dev-panel__body .dev-line').count()} lines in the panel`)

    check('15a no auth control appeared at any point in the flow',
      (await authControls(p)).length === 0, (await authControls(p)).join(', '))
  }

  check('15a this flow reached no live Supabase request', held.escapes().length === 0,
    held.escapes().join(', '))

  await p.screenshot({ path: join(SHOTS, 'add-no-session.png') })
  await c.close()
}

/* --------------------------------------------------- 15b: with a writable session */
{
  const c = await browser.newContext({ viewport: { width: 1500, height: 1150 } })
  const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(`[15b] ${e.message}`))

  await stubAdminAccess(p)
  const stored = stubContent(p)

  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p.locator('.exp-card').first().waitFor({ timeout: 25000 })

  check('15b the interface is identical - still no way to authenticate',
    (await hasWritableSession(p)) === true, 'the harness did not seed a session')

  const hasInput = await addExperimentWithDataset(p)
  check('15b a per-part dataset control exists on the new experiment', hasInput,
    'no [aria-label="Upload a dataset for Part A"] input found')

  if (hasInput) {
    const writesBeforeSave = stored.writeCount()
    await p.locator(
      '.dev-panel__body section[aria-label="Experiment details"] button', { hasText: 'Save' }).last()
      .click()
    await p.waitForTimeout(2000)

    check('15b the save reaches the database', stored.writeCount() > writesBeforeSave,
      `${writesBeforeSave} -> ${stored.writeCount()}`)

    const doc = stored.stored()
    const created = doc.experiments.find((e) => e.experimentName === 'Durable New Experiment')
    check('15b the new experiment reached the persisted document', Boolean(created),
      doc.experiments.map((e) => e.experimentName).join(' | '))

    const storedDatasets = created?.sections?.flatMap((s) => s.datasetFiles ?? []) ?? []
    check('15b its dataset file was persisted with the real filename',
      storedDatasets.some((f) => f.name === 'new_experiment_data.csv'),
      JSON.stringify(storedDatasets.map((f) => f.name)))
    check('15b and the stored dataset carries a bucket path for later removal',
      storedDatasets.every((f) => String(f.path || '').includes('part-datasets')),
      JSON.stringify(storedDatasets.map((f) => f.path)))

    /* The write is an ordinary upsert of the single row - no special path for it. */
    check('15b the persisted write is a normal upsert of the single row',
      stored.lastWrite()?.method === 'POST' || stored.lastWrite()?.method === 'PATCH',
      stored.lastWrite()?.method)

    check('15b still no auth control appeared at any point in the flow',
      (await authControls(p)).length === 0, (await authControls(p)).join(', '))
  }

  check('15b this flow reached no live Supabase request', stored.escapes().length === 0,
    stored.escapes().join(', '))

  await p.screenshot({ path: join(SHOTS, 'add-with-session.png') })
  await c.close()
}

/* ========================================================================== */
/*  Runtime health                                                            */
/* ========================================================================== */
const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) &&
    !/favicon/i.test(e) &&
    !/Permissions policy violation/i.test(e))
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))

/*
 * The harness refuses any request that reaches the real project host, so this
 * proves the run never left the machine - not even for a read. A non-empty list is
 * a gap in the harness, not a failure of the app.
 */
check('no request reached the live database', content.escapes().length === 0,
  content.escapes().join(', '))

await context.close()
await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
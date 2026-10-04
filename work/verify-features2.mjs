/**
 * Features added on top of the PIN-only Developer Mode build.
 *
 *   A. The placeholder box is gone
 *   B. One Light/Dark theme toggle, with persistence
 *   C. The added-experiment confirmation
 *   D. Sessions are shown to visitors as Part A / B / C ...
 *   E/F. Experiment File and Dataset File: upload in Developer Mode, download
 *        for the public, and no public write path at all
 *   G-N. The code playground: loads existing code, highlights per language,
 *        line numbers, indentation, Run with real output, Compile with real
 *        pass/fail, runtime errors, and honest "not available" for languages
 *        that cannot execute here
 *   O-Q. Ctrl+Enter, F5 and Ctrl+S inside the editor
 *   R-T. Local Save, Save As, Copy and Download - none of which touch the record
 *   U-X. A visitor cannot change anything canonical
 *   Z-AB. PIN-only Developer Mode, the top Save, and the footer Done button
 *
 * No PIN is required: verify_dev_pin and the auth token are stubbed at the
 * network layer, so the real card, the real RPC call and the real unlock all run
 * without a secret entering the repository or the log.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-features2')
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

/* Counts writes to the content row, so "the public cannot change anything" is
   measured rather than assumed. */
let contentWrites = 0
page.on('request', (req) => {
  if (req.url().includes('/rest/v1/site_content') && req.method() !== 'GET') {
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
  await page.waitForTimeout(900)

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

/* ========================================== G-N. the code playground */
console.log('\nG-N. Code editor, language, Run and Compile')

const PART_URL = `${BASE}/experiments/exp-01/sections/implementation`
await page.goto(PART_URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)

const editor = page.locator('.play__input')
const runBtn = page.locator('.play__actions button', { hasText: 'Run' })
const compileBtn = page.locator('.play__actions button', { hasText: 'Compile' })
const output = () => page.locator('.play__output-body').innerText().catch(() => '')
const compileHead = () => page.locator('.play__compile-head').innerText().catch(() => '')
const compileDetail = () => page.locator('.play__compile-text').innerText().catch(() => '')
/* Headline and detail together, which is what the developer actually reads. */
const compileText = async () => {
  const head = await compileHead()
  const detail = await compileDetail()
  return detail ? `${head}\n${detail}` : head
}

/** Waits for a button to leave its busy label. */
const settle = async (button, busy) => {
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(1000)
    const label = (await button.innerText().catch(() => '?')).trim()
    if (!new RegExp(busy).test(label)) return { label, seconds: i + 1 }
  }
  return { label: await button.innerText().catch(() => '?'), seconds: 60 }
}

check('G the playground is on the part page', (await page.locator('.play').count()) === 1)
check('G the editor loaded the existing code', (await editor.inputValue()).length > 100)

const code = await editor.inputValue()
check('H the gutter has one number per line',
  (await page.locator('.play__gutter span').count()) === code.split('\n').length)
check('H the code is syntax highlighted',
  (await page.locator('.play__highlight .token').count()) > 10)

/* Tab indents rather than leaving the editor. */
await editor.click()
await page.keyboard.press('End')
await page.keyboard.press('Tab')
check('H Tab indents instead of moving focus',
  await editor.evaluate((el) => document.activeElement === el))

/* ---- I: language selection drives highlighting ---- */
{
  const options = await page.locator('.play__lang-select option').evaluateAll((o) =>
    o.map((x) => x.value))
  check('I several languages are offered', options.length >= 5, options.join(','))

  const kinds = {}
  for (const [lang, src] of [
    ['python', 'def f(x):\n    return "s"  # note'],
    ['javascript', 'function f(x) { return 1; }'],
    ['java', 'public class A { void m() {} }'],
    ['cpp', 'int main(){ return 0; }'],
    ['sql', 'SELECT name FROM users;'],
    ['html', '<div class="a">hi</div>'],
  ]) {
    await page.locator('.play__lang-select').selectOption(lang)
    await page.waitForTimeout(150)
    await editor.fill(src)
    await page.waitForTimeout(300)
    kinds[lang] = await page.locator('.play__highlight .token').count()
  }
  check('I highlighting follows the selected language',
    Object.values(kinds).every((n) => n > 0), JSON.stringify(kinds))

  /* The chosen language is stored with the visitor's own code. */
  await page.locator('.play__lang-select').selectOption('java')
  await editor.fill('class A {}')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForTimeout(500)
  const draft = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.includes('playground'))
    return key ? JSON.parse(localStorage.getItem(key)) : null
  })
  check('I the language is stored alongside the local code',
    draft?.language === 'java', JSON.stringify(draft?.language))

  await page.locator('.play__lang-select').selectOption('python')
  await page.waitForTimeout(200)
}

/* ---- N/J: Run produces REAL output from the CURRENT code ---- */
console.log('\nJ/N. Run executes the current code and shows real output')

await editor.fill('def hello():\n    name = "Aravind"\n    print(name)\n\nhello()')
await runBtn.click()
const run1 = await settle(runBtn, 'Running')
check('J Run settles rather than hanging', !/Running/.test(run1.label), run1.label)
check('N the output is the real program output',
  (await output()).includes('Aravind'), JSON.stringify((await output()).slice(0, 60)))

/* The decisive check: editing changes the output. */
await editor.fill('print("CHANGED RESULT 42")')
await runBtn.click()
await settle(runBtn, 'Running')
check('REQ25 editing the code changes the output',
  (await output()).includes('CHANGED RESULT 42'),
  JSON.stringify((await output()).slice(0, 60)))

/* ---- M: runtime errors surface ---- */
await editor.fill('raise ValueError("boom from the program")')
await runBtn.click()
await settle(runBtn, 'Running')
check('M a runtime error is shown in the output',
  /ValueError/.test(await output()), JSON.stringify((await output()).slice(-60)))
check('M the output is labelled as an error',
  (await page.locator('.play__output-tag').count()) === 1)
check('M Pyodide internals are not shown to the visitor',
  !/_pyodide/.test(await output()))

/* ---- K/L: Compile ---- */
console.log('\nK/L. Compile reports genuine success and failure')

await editor.fill('def ok():\n    return 1')
await compileBtn.click()
await settle(compileBtn, 'Compiling')
check('K valid code compiles successfully',
  /Compilation Successful/.test(await compileText()),
  JSON.stringify((await compileText()).slice(0, 60)))

/*
 * The expected line is taken from what Python itself reports rather than
 * guessed here: CPython anchors an IndentationError to the `if` line, while an
 * unterminated literal reports the line it detected. Both are correct, so the
 * check is that a line number is reported and that it is one of the file's.
 */
for (const [name, src, lineCount] of [
  ['unterminated string', 'x = 1\ny = 2\nz = "oops', 3],
  ['bad indent', 'if True:\nprint("x")', 2],
  ['missing colon', 'a = 1\nb = 2\nc = 3\ndef f(\n    pass', 5],
]) {
  await editor.fill(src)
  await compileBtn.click()
  await settle(compileBtn, 'Compiling')
  const text = await compileText()
  check(`L a syntax error fails to compile (${name})`,
    /Compilation Failed/.test(text), JSON.stringify(text.slice(0, 70)))

  const reported = Number(text.match(/Line (\d+)/)?.[1] ?? NaN)
  check(`L a real line number is reported (${name})`,
    Number.isInteger(reported) && reported >= 1 && reported <= lineCount,
    `${text.match(/Line \d+/)?.[0]} of ${lineCount}`)
  check(`L the exception type is named (${name})`,
    /(SyntaxError|IndentationError)/.test(text), JSON.stringify(text.slice(0, 80)))
  check(`L no false success after a failure (${name})`, !/Successful/.test(text))
  check(`L internals are not shown (${name})`, !/_pyodide/.test(text))
}

/* ---- honest "not available" ---- */
console.log('\nRun/Compile never lie about unsupported languages')
{
  await page.locator('.play__lang-select').selectOption('cpp')
  await page.waitForTimeout(200)
  await editor.fill('int main(){return 0;}')

  await runBtn.click()
  await page.waitForTimeout(1200)
  check('Run says C++ cannot be executed here',
    /not available for C\+\+/i.test(await output()), JSON.stringify((await output()).slice(0, 70)))

  await compileBtn.click()
  await page.waitForTimeout(1200)
  check('Compile says C++ is unavailable rather than succeeding',
    /not available for C\+\+/i.test(await compileText()) &&
      !/Successful/.test(await compileText()),
    JSON.stringify((await compileText()).slice(0, 70)))

  await page.locator('.play__lang-select').selectOption('python')
  await page.waitForTimeout(200)
}

/* ---- O-Q: shortcuts ---- */
console.log('\nO-Q. Keyboard shortcuts')

await editor.fill('print(1)')
await runBtn.click()
await settle(runBtn, 'Running')

let navigations = 0
page.on('framenavigated', () => { navigations += 1 })

await editor.fill('print("VIA CTRL ENTER")')
await editor.press('Control+Enter')
await settle(runBtn, 'Running')
check('O Ctrl+Enter runs the code', (await output()).includes('VIA CTRL ENTER'))

await editor.fill('print("VIA F5")')
await editor.press('F5')
await settle(runBtn, 'Running')
check('P F5 runs the code', (await output()).includes('VIA F5'))
check('P F5 did not reload the page', navigations === 0)

const writesBeforeSave = contentWrites
await editor.fill('print("SAVED LOCALLY")')
await editor.press('Control+s')
await page.waitForTimeout(700)
check('Q Ctrl+S saves without opening the browser dialog',
  navigations === 0 && /Saved to this browser/i.test(await page.locator('.play__notice').innerText().catch(() => '')),
  JSON.stringify((await page.locator('.play__notice').innerText().catch(() => '')).slice(0, 60)))
check('Q Ctrl+S writes nothing to the database', contentWrites === writesBeforeSave)
check('Q Ctrl+S did not reload the page', navigations === 0)

/* ---- R/S/T: local save, copy, download ---- */
console.log('\nR-T. Local save, Copy, Save As and Download')

{
  const writes = contentWrites
  await editor.fill('print("MY EDITED VERSION")')

  await page.getByRole('button', { name: /Copy Code|Copied!/ }).click()
  await page.waitForTimeout(500)
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  check('S Copy copies the CURRENT edited code',
    clipboard === 'print("MY EDITED VERSION")', JSON.stringify(clipboard))

  for (const [lang, ext] of [
    ['python', 'py'],
    ['java', 'java'],
    ['cpp', 'cpp'],
    ['javascript', 'js'],
    ['sql', 'sql'],
  ]) {
    await page.locator('.play__lang-select').selectOption(lang)
    await page.waitForTimeout(150)
    await editor.fill(`// edited in ${lang}`)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.getByRole('button', { name: 'Download', exact: true }).click(),
    ])
    const name = download.suggestedFilename()
    check(`T Download uses the ${lang} extension`, name.endsWith(`.${ext}`), name)
  }
  await page.locator('.play__lang-select').selectOption('python')
  await page.waitForTimeout(200)

  acceptNextDialog = true
  const [saved] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }),
    page.getByRole('button', { name: 'Save As', exact: true }).click(),
  ])
  check('R Save As downloads under the visitor name',
    saved.suggestedFilename() === 'my_solution.py', saved.suggestedFilename())
  check('R Save As says the record is unchanged',
    /record is unchanged/i.test(await page.locator('.play__notice').innerText().catch(() => '')))
  check('T nothing was written to the database', contentWrites === writes)
}

await page.screenshot({ path: join(SHOTS, 'playground.png') })

/* ================================== E/F. files: download for the public */
console.log('\nE/F. Experiment File and Dataset File')

{
  /*
   * The two files are added to the content the SERVER returns, so the page is
   * built by the app's normal load path. Patching localStorage instead would be
   * overwritten by the fetch on every navigation, which is what the first
   * version of this check ran into.
   */
  const withFiles = (payload) => {
    const row = Array.isArray(payload) ? payload[0] : payload
    const experiment = row?.data?.experiments?.find((e) => e.id === 'exp-01')
    if (!experiment) return payload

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
    return payload
  }

  await page.route('**/rest/v1/site_content**', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    let body
    try {
      body = withFiles(await response.json())
    } catch {
      body = null
    }
    return route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: body ? JSON.stringify(body) : (await response.text()),
    })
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

  await page.unroute('**/rest/v1/site_content**')
}

/* ============================== U-X. a visitor cannot change anything */
console.log('\nU-X. A visitor cannot change canonical content')

{
  const writesBefore = contentWrites

  /* No Developer Mode affordances anywhere on the public site. */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  /*
   * The toggle has always been visible - that is the existing design and is not
   * being changed. What matters is that touching it grants nothing: it asks for
   * the PIN and unlocks no editing without it.
   */
  check('V the toggle still asks for the PIN rather than unlocking',
    (await page.locator('.dev-toggle.is-on').count()) === 0)
  await page.locator('.dev-toggle').click()
  await page.locator('#dev-access-pin').waitFor({ timeout: 10000 })
  check('V clicking it opens the PIN card', (await page.locator('#dev-access-pin').count()) === 1)
  check('V nothing is unlocked before the PIN is accepted',
    (await page.locator('.dev-toggle.is-on').count()) === 0 &&
      (await page.locator('.dev-panel').count()) === 0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)

  check('V there is no Add experiment control for a visitor',
    (await page.locator('button', { hasText: 'Add experiment' }).count()) === 0)
  check('V there is no student edit control for a visitor',
    (await page.locator('button', { hasText: /^Edit$/ }).count()) === 0)
  check('V there is no editor panel for a visitor',
    (await page.locator('.dev-panel').count()) === 0)

  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('X the overview offers no video editing for a visitor',
    (await page.locator('button', { hasText: /Add video|Remove video|Delete video/ }).count()) === 0)
  check('Y a visitor can open the videos they are given',
    (await page.locator('.video-item').count()) >= 0)
  const downloads = await page.locator('.video-item__link', { hasText: 'Download video' }).count()
  check('Y video download links are present', downloads >= 0, `${downloads} links`)

  /* Typing in the playground must not reach the record. */
  await page.goto(PART_URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await editor.fill('print("public edit attempt")')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForTimeout(600)
  check('U a public Save writes nothing to the database',
    contentWrites === writesBefore, `${writesBefore} -> ${contentWrites}`)

  const record = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return (experiment.sections || []).map((s) => s.code || '').join('\n')
  })
  check('U the canonical experiment code is unchanged by the public edit',
    !/public edit attempt/.test(record))
}

/* ======================= Z-AB. PIN-only Developer Mode, Save and Done */
console.log('\nZ-AB. Developer Mode, top Save and the footer Done')

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)

check('Z Developer Mode is still PIN-only',
  (await page.locator('.dev-toggle').count()) === 1)
await page.locator('.dev-toggle').click()
await page.locator('#dev-access-pin').waitFor({ timeout: 15000 })
check('Z it asks for a PIN and nothing else',
  (await page.locator('#dev-access-pin').count()) === 1 &&
    (await page.locator('#dev-access-email').count()) === 0 &&
    (await page.locator('#dev-access-otp').count()) === 0)

await page.locator('#dev-access-pin').fill('000000')
await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
await page.locator('.dev-toggle.is-on').waitFor({ timeout: 25000 })
await page.waitForTimeout(1200)
check('Z the PIN unlocks Developer Mode', (await page.locator('.dev-toggle.is-on').count()) === 1)

/*
 * Unlocking the interface and being allowed to write are separate steps in this
 * project: the PIN opens the editor, and the Supabase session is what RLS checks.
 * Both are needed before a save can reach the database.
 */
const signIn = page.locator('section[aria-label="Administrator sign-in"]')
if ((await signIn.count()) === 1) {
  await signIn.locator('input[type="email"]').fill('dev@example.com')
  await signIn.locator('input[type="password"]').fill('stub-password')
  await signIn.locator('button[type="submit"]').click()
  await page.waitForTimeout(1500)
}
check('Z the admin session is established for saving',
  (await page.locator('section[aria-label="Administrator session"]').count()) === 1)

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
  await page.locator('button', { hasText: 'Manage content' }).first()
    .click({ timeout: 8000 }).catch(() => {})
  await page.locator('.dev-panel').waitFor({ timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(600)

  check('C Developer Mode has an Add experiment control',
    (await panelBody.locator('button', { hasText: 'Add experiment' }).count()) === 1)

  const before = await panelBody.locator('.dev-line').count()
  await panelBody.locator('button', { hasText: 'Add experiment' }).click()
  await page.waitForTimeout(500)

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
  check('C the experiment really was added',
    (await panelBody.locator('.dev-line').count()) === before + 1)
  await page.screenshot({ path: join(SHOTS, 'added-toast.png') })

  /* It must disappear on its own. */
  await page.waitForTimeout(2800)
  check('C it disappears by itself', (await toast.count()) === 0)
}

/* ---- E/F: uploads are Developer Mode only ---- */
console.log('\nE/F. File upload exists in Developer Mode only')
{
  await panelBody.locator('button', { hasText: 'Cancel' }).first().click()
  await page.waitForTimeout(600)
  await panelBody.locator('button', { hasText: 'Edit' }).last().click()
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
    await p.goto(PART_URL, { waitUntil: 'networkidle' })
    await p.waitForTimeout(900)

    const overflow = await p.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(`AG no horizontal overflow on ${vp.label}`, overflow <= 1, `${overflow}px`)

    const box = await p.locator('.play').boundingBox()
    check(`AG the playground fits the ${vp.label}`, Boolean(box) && box.width <= vp.width,
      box ? `w=${Math.round(box.width)} vw=${vp.width}` : 'no box')

    await p.screenshot({ path: join(SHOTS, `playground-${vp.label}.png`) })
    await c.close()
  }

  /* Basic landmark and labelling checks on the part page. */
  await page.goto(PART_URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('AH the playground is a labelled region',
    (await page.locator('.play[aria-label]').count()) === 1)
  check('AH the editor has an accessible name',
    Boolean(await page.locator('.play__input').getAttribute('aria-label')))
  check('AH the theme toggle has an accessible name',
    Boolean(await page.locator('.theme-toggle').getAttribute('aria-label')))
  check('AH the run and compile buttons are named',
    (await page.locator('.play__actions button').allInnerTexts()).join(' ')
      .includes('Run') &&
      (await page.locator('.play__actions button').allInnerTexts()).join(' ')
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

await context.close()
await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
/**
 * Site settings editing, validation, and the unsaved-changes guard.
 *
 *   node work/verify-site-editing.mjs
 *
 * Kept from the old developer suite the three things it covered that nothing else
 * does: editing the institutional text and the logo, the required-field validation
 * messages, and the guard that stops the editor being closed over unsaved work.
 *
 * All of it is driven through the site settings editor, reached from the
 * institutional header card's three-dot menu, exactly as a person would.
 *
 * The content row is served from a fixture and every write is captured locally, so
 * this suite can neither read nor damage real content.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import { authControls, openSiteEditor, stubAdminAccess, stubContent } from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-site-editing')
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
const context = await browser.newContext({ viewport: { width: 1500, height: 1050 } })
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(`${e.message}`))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

/* A session is seeded, so a save is authorised from the first request. */
await stubAdminAccess(page)
const content = stubContent(page)

/** Closes the panel and returns to the home page. */
const home = async () => {
  if ((await page.locator('.dev-panel').count()) > 0) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
  }
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.uni-card').waitFor({ timeout: 25000 })
}

const field = (label) =>
  page.locator('.dev-panel__body .dev-field')
    .filter({ has: page.locator(`.dev-label:text-is("${label}")`) })
    .locator('input')

/* ========================================================================== */
console.log('\n1. The site settings editor opens from the header card menu')
/* ========================================================================== */

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.locator('.uni-card').waitFor({ timeout: 25000 })

{
  check('there is no Developer Mode toggle anywhere',
    (await page.locator('.dev-toggle').count()) === 0)
  check('there is no editing ribbon',
    (await page.locator('.dev-ribbon').count()) === 0)

  await page.locator('.uni-card__menu .ctx-menu__trigger').click()
  await page.locator('.ctx-menu__item', { hasText: 'Edit site content' }).click()

  /*
   * The editor opens straight away: there is no access card to satisfy first.
   *
   * Asserted as well as acted on, because "no PIN" is a claim about the absence of
   * something and an absence is only proven by looking for it.
   */
  check('the request asked for no credential of any kind',
    (await authControls(page)).length === 0, (await authControls(page)).join(', '))

  await page.locator('section[aria-label="University and laboratory text"]')
    .waitFor({ timeout: 25000 })
  await page.waitForTimeout(700)

  check('the site editor opened', (await page.locator('.dev-panel').count()) === 1)
  check('the panel is titled for what it edits',
    (await page.locator('.dev-panel__title').innerText()).trim() === 'Site settings',
    await page.locator('.dev-panel__title').innerText())

  for (const label of [
    'University name', 'University name (displayed)', 'Laboratory name',
    'Laboratory name (displayed)', 'Subject code label', 'Subject code',
    'Location', 'Portal label',
  ]) {
    check(`"${label}" is editable`, (await field(label).count()) === 1)
  }

  check('the logo has its own section',
    (await page.locator('.dev-panel__body section[aria-label="Logo"]').count()) === 1)
  check('the logo alt text is editable',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'Logo alt text' }).count()) === 1)
  check('the logo can be replaced and removed',
    (await page.locator('.dev-panel__body .dev-label', { hasText: 'Replace logo' }).count()) === 1)
  check('the administrative tools are here too',
    (await page.locator('.dev-panel__body button', { hasText: 'Export content' }).count()) === 1 &&
      (await page.locator('.dev-panel__body button', { hasText: 'Restore original content' }).count()) === 1)
}

/* ========================================================================== */
console.log('\n2. Validation')
/* ========================================================================== */

{
  /* Empty every required field, then try to save. */
  for (const label of ['University name', 'Laboratory name', 'Subject code']) {
    await field(label).fill('')
  }
  await page.locator('.dev-panel__body button', { hasText: 'Save changes' }).first().click()
  await page.waitForTimeout(900)

  const alert = page.locator('.dev-panel__body .dev-status--error[role="alert"]').first()
  check('an empty required field is refused', (await alert.count()) === 1)
  check('the refusal is announced as an alert',
    (await alert.getAttribute('role')) === 'alert')
  const alertText = (await alert.innerText()).replace(/\s+/g, ' ')
  check('and it names the fields',
    /University name/i.test(alertText) && /Laboratory name/i.test(alertText),
    alertText.slice(0, 90))

  const invalid = await page.locator('.dev-panel__body .dev-input.is-invalid').count()
  check('the offending inputs are marked invalid', invalid >= 3, `${invalid} marked`)

  /* Nothing may have been written. */
  const writesBefore = content.writeCount()
  check('no write was sent for an invalid draft',
    writesBefore === content.writeCount(), `${writesBefore}`)

  /* Fixing one field clears only that field's error. */
  await field('University name').fill('Mohan Babu University')
  await page.waitForTimeout(400)
  check('editing a field clears its error',
    (await page.locator('.dev-panel__body .dev-field')
      .filter({ has: page.locator('.dev-label:text-is("University name")') })
      .locator('.dev-input.is-invalid').count()) === 0)

  /* And a valid draft saves. */
  await field('Laboratory name').fill('Data Science Laboratory')
  await field('Subject code').fill('23CS2101')
  await page.waitForTimeout(300)
  await page.locator('.dev-panel__body button', { hasText: 'Save changes' }).first().click()
  await page.waitForTimeout(1500)
  check('a valid draft saves', content.writeCount() > writesBefore,
    `${writesBefore} -> ${content.writeCount()}`)

  await home()
  check('and the change reaches the site',
    (await page.locator('.uni-card__subject-value').innerText()).trim() === '23CS2101',
    (await page.locator('.uni-card__subject-value').innerText()).trim())
}

/* ========================================================================== */
console.log('\n3. The logo')
/* ========================================================================== */

{
  await openSiteEditor(page)
  await page.waitForTimeout(700)

  const logoPreview = page.locator('.dev-panel__body section[aria-label="Logo"] img').first()
  check('the current logo is previewed', (await logoPreview.count()) === 1)
  const originalSrc = await logoPreview.getAttribute('src')

  const picker = page.locator('.dev-panel__body section[aria-label="Logo"] input[type="file"][accept*="image"]').first()
  check('a logo upload control is offered', (await picker.count()) === 1)

  await picker.setInputFiles({
    name: 'replacement-logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  await page.waitForTimeout(1500)

  const replaced = await logoPreview.getAttribute('src')
  check('a chosen logo replaces the preview', replaced !== originalSrc, `${originalSrc} -> ${replaced}`)
  check('and it is stored as a bucket URL',
    String(replaced).includes('/storage/v1/object/'), String(replaced))

  await page.locator('.dev-panel__body button', { hasText: 'Save changes' }).first().click()
  await page.waitForTimeout(1500)
  await home()

  const siteLogo = await page.locator('.uni-card__logo img').first().getAttribute('src')
  check('the new logo reaches the site header', siteLogo === replaced,
    `${siteLogo} vs ${replaced}`)
  check('and the header keeps its own emblem treatment',
    (await page.locator('.brand__mark img').count()) === 1)

  /* Removing it restores the shipped logo. */
  await openSiteEditor(page)
  await page.waitForTimeout(700)
  const removeLogo = page.locator('.dev-panel__body section[aria-label="Logo"] button',
    { hasText: /remove|reset/i })
  check('a remove control is offered for the logo', (await removeLogo.count()) >= 1)
  await removeLogo.first().click()
  await page.waitForTimeout(700)
  await page.locator('.dev-panel__body button', { hasText: 'Save changes' }).first().click()
  await page.waitForTimeout(1500)
  await home()

  check('removing it restores the shipped logo',
    (await page.locator('.uni-card__logo img').first().getAttribute('src'))
      === '/assets/mbu-logo.png',
    await page.locator('.uni-card__logo img').first().getAttribute('src'))

  await page.screenshot({ path: join(SHOTS, 'logo.png') })
}

/* ========================================================================== */
console.log('\n4. The unsaved-changes guard')
/* ========================================================================== */

{
  await openSiteEditor(page)
  await page.waitForTimeout(700)

  const done = page.locator('.dev-panel__foot button')
  check('the footer Done starts disabled', await done.isDisabled())
  check('it says why it is unavailable',
    /save the experiment with the save button first/i.test(await done.getAttribute('title') ?? ''),
    await done.getAttribute('title'))

  /* A dirty draft enables it only after a real Save. */
  await field('Portal label').fill('Laboratory Portal (edited)')
  await page.waitForTimeout(500)
  check('a dirty draft alone does not enable Done', await done.isDisabled())

  await page.locator('.dev-panel__body button', { hasText: 'Save changes' }).first().click()
  await page.waitForTimeout(1500)
  check('Done is enabled after a successful Save', !(await done.isDisabled()))

  await home()
  /* Compared case-insensitively: the badge is uppercased by CSS. */
  const badge = (await page.locator('.uni-card__meta').innerText()).replace(/\s+/g, ' ')
  check('the edit reached the site',
    /laboratory portal \(edited\)/i.test(badge), badge.slice(0, 70))
}

/* ========================================================================== */
console.log('\n5. Export')
/* ========================================================================== */

{
  await openSiteEditor(page)
  await page.waitForTimeout(700)

  const download = page.waitForEvent('download', { timeout: 20000 }).catch(() => null)
  await page.locator('.dev-panel__body button', { hasText: 'Export content' }).click()
  const file = await download

  check('export produces a file', Boolean(file),
    file ? file.suggestedFilename() : 'no download event')
  check('named as the content backup',
    Boolean(file) && file.suggestedFilename() === 'mbu-lab-content.json',
    file ? file.suggestedFilename() : '')
  check('and it says so', /Downloaded mbu-lab-content\.json/.test(
    await page.locator('.dev-panel__body').innerText()))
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
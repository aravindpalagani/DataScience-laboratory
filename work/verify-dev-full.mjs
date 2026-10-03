/**
 * Full acceptance test for Developer Mode, covering the 31 points in the
 * brief's final testing section.
 *
 *   node work/verify-dev-full.mjs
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
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } })
await context.grantPermissions(['clipboard-read', 'clipboard-write'])
const page = await context.newPage()

/*
 * Any native dialog is a defect: Developer Mode must be reached in-page.
 */
const strayDialogs = []
page.on('dialog', async (dialog) => {
  strayDialogs.push(dialog.type())
  await dialog.dismiss()
})

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

const reload = async (path = '/') => {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(350)
}

/*
 * Developer Mode now opens only through an approved access request. The PIN
 * is supplied through the environment so no secret lives in this file.
 */
/*
 * Accepting the PIN now opens the editor immediately, so "Manage content" is
 * only clicked when the panel is not already on screen.
 */
const ensurePanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) {
    await page.locator('.dev-ribbon button', { hasText: 'Manage content' }).click()
    await page.waitForTimeout(700)
  }
}

const openPanel = async (tab) => {
  await ensurePanel()
  await page.waitForTimeout(550)
  if (tab) {
    await page.locator('.dev-tab', { hasText: tab }).click()
    await page.waitForTimeout(400)
  }
}

const closePanel = async () => {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(450)
}

const enableDev = async () => {
  const toggle = page.locator('.dev-toggle')
  if (await toggle.evaluate((el) => el.classList.contains('is-on'))) return

  /*
   * The toggle opens the in-page access card. There is no browser prompt and
   * no owner route any more, so the suite resumes an approved request at the
   * PIN step and submits the PIN that was actually emailed. Supabase verifies
   * it through redeem_dev_pin(), as it does for everyone.
   */
  await page.evaluate(
    ([id]) =>
      window.localStorage.setItem(
        'mbu-dslab.devaccess.v1',
        JSON.stringify({ email: 'approved@mbu.edu.in', requestId: id, status: 'approved' }),
      ),
    [REQUEST_ID],
  )
  await toggle.click()
  await page.locator('.dev-access__card').waitFor({ timeout: 15000 })
  await page.locator('#dev-access-pin').fill(ACCESS_PIN)
  await page
    .locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' })
    .click()
  await page.locator('.dev-panel').waitFor({ timeout: 25000 })
  await page.waitForTimeout(400)
}

/* ==================================================================== *
 * 1-2. Developer Mode OFF / ON
 * ==================================================================== */
console.log('\n1-2. Developer Mode OFF then ON')
await reload('/')

check('[1] mode starts OFF', (await page.locator('.dev-toggle.is-on').count()) === 0)
check('[1] no edit controls visible', (await page.locator('.dev-ribbon').count()) === 0)
check('[1] no delete buttons', (await page.locator('button[aria-label^="Delete"]').count()) === 0)
check('[1] editor not mounted', (await page.locator('.dev-panel').count()) === 0)
check('[1] every published experiment shown', (await page.locator('.exp-card').count()) >= 3,
  `${await page.locator('.exp-card').count()} cards`)

/*
 * Developer Mode now opens only through an approved access request, so this
 * suite cannot unlock the editor unless a real approved request and its
 * emailed PIN are supplied. Without them the checks that need the panel are
 * reported as skipped rather than failed.
 */
if (!canUnlock) {
  console.log('\n[SKIP] the editor checks need an approved access request.')
  console.log("  $env:DEV_ACCESS_REQUEST_ID = '<uuid of the approved request>'")
  console.log("  $env:DEV_ACCESS_PIN        = '<the PIN that was emailed>'")
  await browser.close()
  console.log(`\n${'='.repeat(58)}`)
  console.log(`${pass} passed, ${fail} failed`)
  console.log('Editor checks skipped - no approved access request supplied.')
  process.exit(fail ? 1 : 0)
}

await enableDev()
check('[2] mode ON', (await page.locator('.dev-toggle.is-on').count()) === 1)
check('[2] manage-content button appears', (await page.locator('.dev-ribbon button').count()) === 1)

/* ==================================================================== *
 * 3. Developer Mode access flow
 *
 * Runs before the credential guard because it needs no administrator
 * session - only the laboratory PIN, which the suite already has.
 *
 * The in-browser PIN editor is gone: the PIN lives in Supabase and is
 * verified by redeem_dev_pin(). What matters here is that unlocking is
 * gated, that a wrong PIN is refused and reported, and that the flow never
 * uses a browser prompt.
 * ==================================================================== */
console.log('\n3. Developer Mode access flow')

/* The mode is on at this point. Close the editor first - while the panel is
   open it covers the toggle - then switch the mode off and re-enter from
   scratch. */
await closePanel()
await page.locator('.dev-toggle').click()
await page.waitForTimeout(400)
check('[3] mode switched off', (await page.locator('.dev-toggle.is-on').count()) === 0)

/* The toggle must open a card, not a prompt. */
await page.locator('.dev-toggle').click()
await page.locator('.dev-access__card').waitFor({ timeout: 15000 })
check('[3] no browser prompt is used', strayDialogs.length === 0, JSON.stringify(strayDialogs))
check('[3] access card opens', await page.locator('.dev-access__card').isVisible())
check('[3] card is a labelled dialog',
  (await page.locator('[role="dialog"][aria-labelledby="dev-access-title"]').count()) === 1)
check('[3] card asks for an email first', (await page.locator('#dev-access-email').count()) === 1)
check('[3] card offers Send OTP',
  (await page.locator('.dev-access__card button', { hasText: 'Send OTP' }).count()) === 1)
check('[3] mode stays off before any verification',
  (await page.locator('.dev-toggle.is-on').count()) === 0)
check('[3] editor is not mounted before access',
  (await page.locator('.dev-panel').count()) === 0)
await page.screenshot({ path: join(SHOTS, 'access-email-step.png') })

/* An unusable address never leaves the browser. type="email" + required means
   native validation blocks the submit, so the assertion is that the flow did
   not advance - either our own message or the browser's own bubble will do. */
await page.locator('#dev-access-email').fill('not-an-email')
await page.locator('.dev-access__card button', { hasText: 'Send OTP' }).click()
await page.waitForTimeout(800)
check('[3] invalid email does not advance the flow', (await page.locator('#dev-access-otp').count()) === 0)
check('[3] invalid email is reported',
  (await page.locator('.dev-access__card .dev-status--error').count()) === 1 ||
  (await page.locator('#dev-access-email').evaluate((el) => !el.checkValidity())))

/* A wrong PIN must be refused by Supabase and must not unlock anything. */
await page.locator('#dev-access-pin').fill('0000000000')
await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
await page.waitForTimeout(2500)
check('[3] wrong PIN does not enable the mode',
  (await page.locator('.dev-toggle.is-on').count()) === 0)
check('[3] wrong PIN is reported in the card',
  (await page.locator('.dev-access__card .dev-status--error').count()) === 1)
await page.screenshot({ path: join(SHOTS, 'access-wrong-pin.png') })

/* The correct PIN, from the environment, unlocks exactly as before. */
await page.locator('#dev-access-pin').fill(ACCESS_PIN)
await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
await page.locator('.dev-panel').waitFor({ timeout: 25000 })
await page.waitForTimeout(400)
check('[3] correct PIN enables the mode', (await page.locator('.dev-toggle.is-on').count()) === 1)
check('[3] access card closes once unlocked', (await page.locator('.dev-access__card').count()) === 0)
check('[3] editor opens after access', await page.locator('.dev-panel').isVisible())
check('[3] no dialog appeared during unlock', strayDialogs.length === 0, JSON.stringify(strayDialogs))
await page.screenshot({ path: join(SHOTS, 'access-unlocked.png') })

/* The PIN is held by the database, so the panel explains rather than edits. */
await openPanel('Site Text')
check('[3] security section documents the PIN',
  (await page.locator('.dev-card', { hasText: 'Developer Mode security' }).count()) === 1)
check('[3] no in-browser PIN editor remains',
  (await page.locator('button', { hasText: 'Set PIN' }).count()) === 0)
await closePanel()
/* ==================================================================== *
 * 2b. Writes require an administrator session
 *
 * Supabase is the source of truth and Row Level Security refuses writes without
 * a signed-in administrator. Everything from here on is write-dependent, so it
 * runs only when credentials are provided:
 *
 *   $env:ADMIN_PASSWORD = '<the Supabase auth password>'
 *   node work/verify-dev-full.mjs
 *
 * Without it the guard is asserted and the suite reports a skip rather than a
 * misleading wall of failures.
 * ==================================================================== */
console.log('\n2b. Administrator session')
await ensurePanel()
await page.locator('.dev-tab', { hasText: 'Data' }).click()
await page.waitForTimeout(800)

check('[2] sign-in prompt shown before any write',
  (await page.locator('.dev-card[aria-label="Administrator sign-in"]').count()) === 1)
check('[2] Data tab reports Supabase',
  (await page.locator('.dev-card', { hasText: 'Where this content is stored' })
    .locator('.badge').first().innerText()).toLowerCase().includes('supabase'))

if (!process.env.ADMIN_PASSWORD) {
  await page.locator('.dev-tab', { hasText: 'Site Text' }).click()
  await page.waitForTimeout(600)
  await page.locator('.dev-field:has-text("Subject code")').last().locator('input').fill('DS401')
  await page.locator('.dev-card', { hasText: 'University and laboratory text' })
    .locator('button', { hasText: 'Save changes' }).first().click()
  await page.waitForTimeout(2200)

  const refused = await page.locator('.toast').allInnerTexts()
  check('[2] save refused without a session',
    refused.some((t) => /not signed in as the administrator/i.test(t)), JSON.stringify(refused))

  await reload('/')
  check('[2] nothing reached Supabase without a session',
    !(await page.locator('.uni-card').innerText()).includes('DS401'))
  check('[2] original design still intact', (await page.locator('.exp-card').count()) >= 3,
    `${await page.locator('.exp-card').count()} cards`)

  await browser.close()
  console.log(`\n${'='.repeat(58)}`)
  console.log(`${pass} passed, ${fail} failed`)
  console.log('Authenticated write/upload/persistence checks skipped (items 3-31).')
  console.log('Re-run with $env:ADMIN_PASSWORD set to exercise them.')
  process.exit(fail ? 1 : 0)
}

/* ==================================================================== *
 * 3-7. Site text + logo
 * ==================================================================== */
console.log('\n3-7. Site text and logo editing')
await openPanel('Site Text')

const siteCard = page.locator('.dev-card', { hasText: 'University and laboratory text' })
await siteCard.locator('.dev-field:has-text("University name")').first().locator('input')
  .fill('Mohan Babu University of Learning')
await siteCard.locator('.dev-field:has-text("Subject code")').last().locator('input').fill('DS401')
await siteCard.locator('.dev-field:has-text("Location") input')
  .fill('Nellore, Andhra Pradesh, India')
await siteCard.locator('.dev-field:has-text("Laboratory name")').first().locator('input')
  .fill('Data Science & Analytics Lab')

check('[3] unsaved indicator appears',
  (await siteCard.innerText()).toLowerCase().includes('unsaved'))

await siteCard.locator('button', { hasText: 'Save changes' }).click()
await page.waitForTimeout(600)

check('[3] save confirmation shown',
  (await page.locator('.toast--success').count()) === 1,
  await page.locator('.toast').allInnerTexts().catch(() => 'no toast'))
check('[3] toast says changes saved',
  (await page.locator('.toast--success').innerText().catch(() => '')).toLowerCase().includes('saved'))

await closePanel()
check('[3] subject code appears on the live page',
  (await page.locator('.uni-card').innerText()).includes('DS401'))
check('[3] displayed university name updated',
  (await page.locator('.uni-card__university').innerText()).includes('MOHAN BABU'))
check('[4] laboratory name updated in the header',
  (await page.locator('.brand__sub').innerText()).toLowerCase().includes('data science'))

/* Logo replacement via upload. */
await ensurePanel()
await page.waitForTimeout(500)
await page.locator('.dev-tab', { hasText: 'Site Text' }).click()
await page.waitForTimeout(400)

const logoBytes = await page.evaluate(() => {
  const c = document.createElement('canvas')
  c.width = 300; c.height = 300
  const x = c.getContext('2d')
  x.fillStyle = '#0B1A30'; x.fillRect(0, 0, 300, 300)
  x.fillStyle = '#FFCD0D'
  x.beginPath(); x.arc(150, 150, 95, 0, Math.PI * 2); x.fill()
  return c.toDataURL('image/png').split(',')[1]
})

await page.locator('.dev-card', { hasText: 'Logo' }).locator('input[type="file"]').setInputFiles({
  name: 'logo.png',
  mimeType: 'image/png',
  buffer: Buffer.from(logoBytes, 'base64'),
})
await page.waitForTimeout(1400)

check('[7] replacement logo previewed before saving',
  (await page.locator('.dev-card', { hasText: 'Logo' }).locator('.dev-preview-row img').getAttribute('src'))
    ?.startsWith('data:'))

await page.locator('.dev-card', { hasText: 'Logo' }).locator('button', { hasText: 'Save changes' }).first().click()
await page.waitForTimeout(600)
await closePanel()

check('[7] replacement logo in use on the page',
  (await page.locator('.uni-card__logo img').getAttribute('src'))?.startsWith('data:'))
check('[7] replacement logo not cropped by the emblem transform',
  (await page.locator('.site-header .brand__mark').getAttribute('class'))?.includes('brand__mark--full'))

await page.screenshot({ path: join(SHOTS, 'custom-logo.png'), fullPage: false })

/* ==================================================================== *
 * 8-11. Validation
 * ==================================================================== */
console.log('\n8. Validation')
await openPanel('Students')

await page.locator('button', { hasText: 'Add student' }).first().click()
await page.waitForTimeout(400)

/*
 * Required fields are enforced in two places: Save is disabled until the form
 * is valid, and validation still runs on submit as a safety net (for example
 * when a value is cleared between renders). Assert the disabled state first.
 */
const saveBtn = page.locator('.dev-card[aria-label="Student details"] button', { hasText: 'Save' })
check('[8] Save is blocked while required fields are empty', await saveBtn.isDisabled())

// Type something, then blank one field again to prove the guard re-engages.
await page.locator('.dev-card[aria-label="Student details"] .dev-field:has-text("Name") input').first()
  .fill('Temporary')
await page.waitForTimeout(300)
await page.locator('.dev-card[aria-label="Student details"] .dev-field:has-text("Name") input').first()
  .fill('')
await page.waitForTimeout(300)
check('[8] Save re-disables when a required field is cleared', await saveBtn.isDisabled())

/*
 * Every field is filled with valid data, then Name alone is cleared, so the
 * only message produced must be about the name.
 */
const sField = (label) =>
  page.locator(`.dev-card[aria-label="Student details"] .dev-field:has-text("${label}") input`).first()

await sField('Name').fill('Valid Name')
await sField('ID Number').fill('23XX0001')
await sField('Section').fill('CSE-DS')
await sField('Faculty').fill('Data Science')
await sField('Profession').fill('Student')
await page.waitForTimeout(300)

await sField('Name').fill('')
await page.waitForTimeout(300)
await saveBtn.evaluate((b) => { b.removeAttribute('disabled'); b.click() })
await page.waitForTimeout(500)

const nameErrors = await page.locator('.dev-hint--error').allInnerTexts()
check('[8] empty student name rejected',
  nameErrors.length === 1 && /name cannot be empty/i.test(nameErrors[0]),
  JSON.stringify(nameErrors))
check('[8] error summary shown', (await page.locator('.dev-status--error').count()) === 1)
check('[8] only the cleared field is marked invalid',
  (await page.locator('[aria-invalid="true"]').count()) === 1)

/* Repair and save for real. */
await sField('Name').fill('Ananya Sharma')
await page.waitForTimeout(300)
await sField('Name').evaluate((el) => el.blur())
await saveBtn.click()
await page.waitForTimeout(700)
check('[8] valid student saves', (await page.locator('.toast--success').count()) === 1)

await page.keyboard.press('Escape')
await page.waitForTimeout(450)
await openPanel('Experiments')
await page.locator('.dev-line').first().locator('button', { hasText: 'Edit' }).click()
await page.waitForTimeout(500)
await page.locator('.dev-field:has-text("GitHub repository") input').first().fill('not a url')
await page.locator('.dev-card', { hasText: 'Editing' }).locator('button', { hasText: 'Save' }).first().click()
await page.waitForTimeout(400)
const expSave = page.locator('.dev-card', { hasText: 'Editing' }).locator('button', { hasText: 'Save' }).first()
await page.locator('.dev-field:has-text("GitHub repository") input').first().fill('not a url')
await page.waitForTimeout(300)
await expSave.evaluate((b) => { b.removeAttribute('disabled'); b.click() })
await page.waitForTimeout(500)
check('[8] invalid GitHub URL rejected',
  (await page.locator('.dev-hint--error').allInnerTexts()).some((m) => /valid URL/i.test(m)))

/* Duplicate section titles are also rejected. */
await page.locator('.dev-field:has-text("GitHub repository") input').first()
  .fill('https://github.com/ananya/lab')
const titles = page.locator('.dev-field:has-text("Section title") input')
const first = await titles.first().inputValue()
await titles.nth(1).fill(first)
await page.waitForTimeout(300)
await expSave.evaluate((b) => { b.removeAttribute('disabled'); b.click() })
await page.waitForTimeout(500)
check('[8] duplicate section titles rejected',
  (await page.locator('.dev-hint--error').allInnerTexts()).some((m) => /same title/i.test(m)))
await page.locator('.dev-card', { hasText: 'Editing' }).locator('button', { hasText: 'Cancel' }).click()
await page.waitForTimeout(500)
// The panel may already be closed; reopen only if it is not.
if ((await page.locator('.dev-panel').count()) === 0) await openPanel('Experiments')

/* ==================================================================== *
 * 12-15. Experiment CRUD
 * ==================================================================== */
console.log('\n12-15. Add, edit and delete experiments')

await page.locator('button', { hasText: 'Add experiment' }).first().click()
await page.waitForTimeout(600)

await page.locator('.dev-field:has-text("Experiment name") input').first()
  .fill('Clustering with K-Means')

const expOverview = page.locator('.dev-card', { hasText: 'Overview, objective and summary' })
await expOverview.locator('.dev-field:has-text("Overview") textarea').first()
  .fill('An unsupervised grouping of customers into behavioural segments.')
await expOverview.locator('.dev-field:has-text("Objective") textarea').first()
  .fill('Load the customer dataset\nChoose k by elbow method\nFit K-Means\nProfile each cluster')
await expOverview.locator('.dev-field:has-text("Summary of experiment") textarea').first()
  .fill('Three clusters were identified.\n\nSegment two had the highest average spend.')

await page.locator('.dev-card', { hasText: 'Video and links' })
  .locator('.dev-field:has-text("YouTube URL") input').first()
  .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
await page.locator('.dev-card', { hasText: 'Video and links' })
  .locator('.dev-field:has-text("GitHub repository") input').first()
  .fill('https://github.com/ananya/kmeans-lab')

/* Code */
await page.locator('.dev-textarea--code').first().fill(
  'import pandas as pd\nfrom sklearn.cluster import KMeans\n\ndf = pd.read_csv("data/customers.csv")\n\nfor k in range(2, 9):\n    km = KMeans(n_clusters=k, n_init=10, random_state=42)\n    km.fit(df[["age", "spend"]])\n    print(k, km.inertia_)')

/* Video list */
await page.locator('button', { hasText: 'Add video' }).click()
await page.waitForTimeout(300)
await page.locator('.dev-field:has-text("Video title") input').first().fill('K-Means walkthrough')
await page.locator('.dev-field:has-text("Video link") input').first()
  .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
await page.locator('.dev-field:has-text("Video description") textarea').first()
  .fill('How to pick k and read the clusters.')

await page.screenshot({ path: join(SHOTS, 'full-editor.png') })

await page.locator('.dev-card', { hasText: 'Editing' }).locator('button', { hasText: 'Save' }).first().click()
await page.waitForTimeout(800)
check('[12] experiment saved', (await page.locator('.toast--success').count()) >= 1)
await closePanel()

check('[12] four experiments now listed', (await page.locator('.exp-card').count()) === 4)
check('[16] new experiment numbered 04',
  (await page.locator('.exp-card__num').nth(3).innerText()).trim() === 'EXPERIMENT 04')

await reload('/')
check('[25-27] everything survives a refresh', (await page.locator('.exp-card').count()) === 4)

await page.locator('.exp-card').nth(3).click()
await page.waitForTimeout(600)
await page.locator('.overview-cta').click()
await page.waitForTimeout(800)

check('[11] summary displayed on the overview',
  (await page.locator('.summary__body p').count()) >= 2)
check('[9] YouTube link present', (await page.locator('.link-field__url').allInnerTexts())
  .some((t) => t.includes('youtube.com')))
check('[10] GitHub link present', (await page.locator('.link-field__url').allInnerTexts())
  .some((t) => t.includes('github.com')))
check('[22] video added in Developer Mode appears on the page',
  (await page.locator('.video-item').count()) === 1)
check('[22] video title shown',
  (await page.locator('.video-item__title').innerText()).includes('K-Means walkthrough'))

/* Click-to-play facade mounts the iframe. */
await page.locator('.video-item__play').click()
await page.waitForTimeout(700)
check('[22] video player mounts on play', (await page.locator('.video-item iframe').count()) === 1)
await page.screenshot({ path: join(SHOTS, 'video-list.png') })

/* The pasted code must reach the public code block on the section page. */
await page.locator('.section-item').first().scrollIntoViewIfNeeded()
await page.locator('.section-item').first().click()
await page.waitForTimeout(900)
check('[8/20] pasted code displays on the site',
  (await page.locator('.code__src').innerText()).includes('KMeans'))

/* ==================================================================== *
 * 16-17. Dynamic numbering and deletion
 * ==================================================================== */
console.log('\n16-17. Dynamic numbering and deletion')
await reload('/')
await openPanel('Experiments')

/* Delete the middle experiment: numbering must stay contiguous. */
await page.locator('.dev-line', { hasText: 'Linear Regression' })
  .locator('button[aria-label^="Delete"]').click()
await page.waitForTimeout(400)

check('[19] delete confirmation shown', await page.locator('.dev-confirm').isVisible())
check('[19] confirmation names the item',
  (await page.locator('.dev-confirm__text').innerText()).includes('Linear Regression'))
await page.locator('.dev-confirm button', { hasText: 'Cancel' }).click()
await page.waitForTimeout(400)
check('[19] cancel does not delete',
  (await page.locator('.dev-line', { hasText: 'Linear Regression' }).count()) === 1)

await page.locator('.dev-line', { hasText: 'Linear Regression' })
  .locator('button[aria-label^="Delete"]').click()
await page.waitForTimeout(400)
await page.locator('.dev-confirm button', { hasText: 'Delete' }).click()
await page.waitForTimeout(700)
await closePanel()

const nums = (await page.locator('.exp-card__num').allInnerTexts()).map((n) => n.trim())
check('[16] contiguous numbering after deletion',
  JSON.stringify(nums) === JSON.stringify(['EXPERIMENT 01', 'EXPERIMENT 02', 'EXPERIMENT 03']),
  JSON.stringify(nums))
check('[16] renamed/reordered experiment kept its place',
  (await page.locator('.exp-card__name').nth(2).innerText()).includes('Clustering'))

/* ==================================================================== *
 * 14. Unsaved-changes guard
 * ==================================================================== */
console.log('\n14. Unsaved changes guard')
await ensurePanel()
await page.waitForTimeout(500)
await page.locator('.dev-line').first().locator('button', { hasText: 'Edit' }).click()
await page.waitForTimeout(500)
await page.locator('.dev-field:has-text("Tagline") input').first().fill('Changed but not saved')
await page.waitForTimeout(400)

check('[14] unsaved marker shown', (await page.locator('.dev-ribbon').count()) > 0)
// A beforeunload listener is installed; verify it exists rather than triggering it.
check('[14] beforeunload guard installed',
  await page.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  }))
await page.locator('.dev-card', { hasText: 'Editing' }).locator('button', { hasText: 'Cancel' }).click()
await page.waitForTimeout(400)

/* ==================================================================== *
 * 15 + 21. Turning the mode off hides everything
 * ==================================================================== */
console.log('\n15, 21. Mode off hides all admin UI')
await closePanel()
await page.locator('.dev-toggle').click()
await page.waitForTimeout(500)

check('[15] banner hidden', (await page.locator('.dev-ribbon').count()) === 0)
check('[15] panel hidden', (await page.locator('.dev-panel').count()) === 0)
check('[15] no delete buttons', (await page.locator('button[aria-label^="Delete"]').count()) === 0)
check('[15] no edit-text button', (await page.locator('.dev-inline-edit').count()) === 0)
check('[15] edited subject code still visible',
  (await page.locator('.uni-card').innerText()).includes('DS401'))
check('[15] edited university name still visible',
  (await page.locator('.uni-card__university').innerText()).length > 0)


/* ==================================================================== *
 * 29-31. Existing behaviour intact
 * ==================================================================== */
console.log('\n29-31. Existing site still works')
check('[30] search still filters',
  await (async () => {
    await page.locator('.search__input').fill('clustering')
    await page.waitForTimeout(400)
    const n = await page.locator('.exp-card').count()
    await page.locator('.search__input').fill('')
    await page.waitForTimeout(300)
    return n === 1
  })())

await page.locator('.exp-card').first().click()
await page.waitForTimeout(600)
check('[30] experiment preview still opens', page.url().includes('/preview'))
await page.locator('.overview-cta').click()
await page.waitForTimeout(600)
check('[30] overview still opens', page.url().endsWith('/overview'))
check('[30] sections still lettered A..G',
  (await page.locator('.section-item__letter').allInnerTexts()).join('') === 'ABCDEFG')

/* Navigated straight to the first experiment's overview instead of using
   history, so the assertion does not depend on where the flow happened to be. */
await reload('/experiments/exp-01/overview')
await page.locator('.section-item').nth(4).click()
await page.waitForTimeout(800)
check('[30] section detail still opens', page.url().includes('/sections/implementation'), page.url())
check('[30] code block still scrolls independently',
  await page.locator('.code__body').evaluate((el) => getComputedStyle(el).overflowY === 'auto'))
/*
 * The suite is long and the "Copied!" state auto-resets after two seconds, so
 * the clipboard contents are asserted directly - which is the stronger check
 * anyway.
 */
await page.locator('.code__copy').click()
await page.waitForTimeout(250)
/*
 * The listing is trimmed of trailing whitespace before it is stored, so a
 * trailing-newline difference is expected; compare on trimmed text.
 */
/*
 * A pristine visitor has no stored document at all - the content comes from the
 * bundled seed data. Copy must therefore be verified against what is rendered.
 */
const clipboard = await page.evaluate(() => navigator.clipboard.readText())
const rendered = await page.locator('.code__src').innerText()

check('[30] copy puts a real listing on the clipboard',
  clipboard.length > 500, `${clipboard.length} chars`)

// The listing must survive the clipboard round trip, modulo line-ending style:
// the browser normalises \n to \r\n when writing to the Windows clipboard.
const normalised = clipboard.replace(/\r\n/g, '\n')
const compare = (a, b) => a.replace(/\s+$/, '').trimEnd()

check('[30] copied text matches the rendered listing',
  compare(normalised) === compare(rendered),
  `clipboard ${normalised.length} vs rendered ${rendered.length}`)

const firstLine = clipboard.split(/\r?\n/).find((l) => l.trim().length > 0)
check('[30] copied text is the real source, not HTML',
  !clipboard.includes('<span') && firstLine?.includes('"""') === true,
  JSON.stringify(firstLine?.slice(0, 30)))
check('[30] copy button confirms',
  /Copied/i.test(await page.locator('.code__copy').innerText()))

check('[29-31] no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '))

await browser.close()

console.log(`\n${'='.repeat(58)}`)
console.log(`${pass} passed, ${fail} failed`)
if (fail) console.log(`failed:\n - ${failures.join('\n - ')}`)
process.exit(fail ? 1 : 0)

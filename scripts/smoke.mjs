/**
 * Smoke test for the multi-subject platform.
 *
 * Run against a local dev server:
 *   npm run dev -- --port 5199
 *   node scripts/smoke.mjs
 *
 * It checks every route for a rendered heading, records console errors and
 * uncaught exceptions, and verifies the navigation and no horizontal overflow
 * at desktop and mobile widths.
 */

import { chromium } from 'playwright'

const BASE = process.env.SMOKE_URL || 'http://localhost:5199'

const ROUTES = [
  ['/', 'One campus.'],
  ['/subjects', 'Subject portals'],
  ['/subjects/data-science', 'Data Science'],
  ['/subjects/data-science/experiments', 'Laboratory experiments'],
  ['/subjects/data-science/modules', 'Modules'],
  ['/subjects/data-science/tools', 'Tools'],
  ['/subjects/data-science/projects', 'Data Science projects'],
  ['/subjects/data-science/resources', 'Resources'],
  ['/subjects/data-science/lab', 'Lab'],
  ['/subjects/cloud-computing', 'Cloud Computing'],
  ['/subjects/cloud-computing/experiments', 'No Cloud Computing experiments published yet'],
  ['/subjects/cloud-computing/modules', 'No modules have been added yet'],
  ['/subjects/cloud-computing/tools', 'No tools published yet'],
  ['/subjects/cloud-computing/resources', 'No resources published yet'],
  ['/subjects/cloud-computing/lab', 'No lab published yet'],
  ['/hackathon', 'Hackathon'],
  ['/projects', 'Student projects'],
  ['/projects/skycast', 'SkyCast'],
  ['/skill-learn', 'Skill Learn'],
  ['/skill-learn/python-pandas-foundations', 'Python and pandas Foundations'],
  ['/careers', 'Careers'],
  ['/developer', 'Original laboratory editors'],
  ['/modules', 'Modules'],
  ['/tools', 'Tools'],
  ['/resources', 'Resources'],
  ['/lab', 'Lab'],
  ['/experiments', 'Laboratory experiments'],
  ['/experiments/exp-01', 'EXPERIMENT 01'],
]

const results = []
const pageErrors = []
const consoleErrors = []

function record(route, status, detail = '') {
  results.push({ route, status, detail })
  const marker = status === 'ok' ? 'ok  ' : 'FAIL'
  console.log(`${marker} ${route}${detail ? ` — ${detail}` : ''}`)
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })

page.on('pageerror', (error) => pageErrors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})

for (const [route, expected] of ROUTES) {
  try {
    const response = await page.goto(`${BASE}${route}`, {
      waitUntil: 'networkidle',
      timeout: 20_000,
    })
    if (!response?.ok()) {
      record(route, 'fail', `HTTP ${response?.status()}`)
      continue
    }
    /*
     * Lazy route chunks can finish rendering a moment after network idle. Poll
     * for the expected copy instead of reading the body once, otherwise a slow
     * machine produces a false failure rather than a real one.
     */
    await page.waitForFunction(
      (needle) => document.body.innerText.includes(needle),
      expected,
      { timeout: 8_000 },
    )
    const body = await page.locator('body').innerText()
    if (!body.includes(expected)) {
      record(route, 'fail', `missing "${expected}"`)
    } else if (body.length < 120) {
      record(route, 'fail', 'page is effectively empty')
    } else {
      record(route, 'ok')
    }
  } catch (error) {
    record(route, 'fail', error.message)
  }
}

/* Navigation labels, exactly the five the brief specifies. */
try {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const labels = await page.locator('.site-nav .site-nav__link').allInnerTexts()
  const cleaned = labels.map((label) => label.trim())
  const expected = ['Subjects', 'Hackathon', 'Projects', 'Skill Learn', 'Careers']
  if (JSON.stringify(cleaned) !== JSON.stringify(expected)) {
    record('navigation', 'fail', `got ${JSON.stringify(cleaned)}`)
  } else {
    record('navigation', 'ok')
  }
} catch (error) {
  record('navigation', 'fail', error.message)
}

/* The five removed UI sections must not be rendered anywhere. */
try {
  const selectors = ['.uni-card', '.platform-intro', '.quick-nav', '.site-footer', '.admin-head']

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const home = await page.evaluate((removed) => {
    const text = document.body.innerText
    return {
      containers: removed.filter((selector) => document.querySelector(selector)),
      footers: document.querySelectorAll('footer').length,
      introCopy: /A connected academic platform/i.test(text),
      quickCopy: /Go straight to the work/i.test(text),
    }
  }, selectors)

  await page.goto(`${BASE}/developer`, { waitUntil: 'networkidle' })
  const developer = await page.evaluate(() => {
    const text = document.body.innerText
    return {
      intro: Boolean(document.querySelector('.admin-head')),
      heading: text.includes('Platform management'),
      status: text.includes('Open editing'),
      settings: text.includes('Site settings'),
      viewSite: text.includes('View site'),
    }
  })

  const leftovers = [
    ...home.containers,
    home.footers ? 'footer' : '',
    home.introCopy ? 'platform intro copy' : '',
    home.quickCopy ? 'quick navigation copy' : '',
    developer.intro ? 'developer intro container' : '',
    developer.heading ? 'developer heading' : '',
    developer.status ? 'developer status' : '',
    developer.settings ? 'site settings button' : '',
    developer.viewSite ? 'view site link' : '',
  ].filter(Boolean)

  record(
    'removed sections absent',
    leftovers.length ? 'fail' : 'ok',
    leftovers.length ? leftovers.join(', ') : '',
  )
} catch (error) {
  record('removed sections absent', 'fail', error.message)
}

/* Desktop overflow. */
try {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  record('desktop overflow', overflow ? 'fail' : 'ok')
} catch (error) {
  record('desktop overflow', 'fail', error.message)
}

/* Mobile overflow and drawer. */
try {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/subjects/data-science`, { waitUntil: 'networkidle' })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  record('mobile overflow', overflow ? 'fail' : 'ok')

  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  await page.getByRole('dialog', { name: 'Site navigation' }).waitFor({ timeout: 3000 })
  await page.getByRole('dialog', { name: 'Site navigation' }).getByRole('link', { name: 'Hackathon' }).click()
  await page.waitForURL('**/hackathon', { timeout: 5000 })
  record('mobile drawer', 'ok')
} catch (error) {
  record('mobile drawer', 'fail', error.message)
}

/* Developer Mode opens directly in a fresh browser: no PIN, password or token. */
try {
  const fresh = await browser.newContext()
  const freshPage = await fresh.newPage()
  await freshPage.goto(`${BASE}/developer`, { waitUntil: 'networkidle' })
  const body = await freshPage.locator('body').innerText()
  const pinFields = await freshPage.locator(
    '#dev-access-pin, input[type="password"], input[autocomplete="one-time-code"]',
  ).count()
  const accessKeys = await freshPage.evaluate(() =>
    [...Object.keys(window.sessionStorage), ...Object.keys(window.localStorage)].filter((key) =>
      /dev-token|devaccess|devmode|pin/i.test(key),
    ),
  )
  if (!body.includes('Original laboratory editors')) {
    record('developer direct access', 'fail', 'dashboard did not render')
  } else if (body.includes('Unlock Developer Mode') || pinFields > 0) {
    record('developer direct access', 'fail', 'a PIN or unlock screen is still present')
  } else if (accessKeys.length) {
    record('developer direct access', 'fail', `access state found in storage: ${accessKeys.join(', ')}`)
  } else {
    record('developer direct access', 'ok')
  }
  await fresh.close()
} catch (error) {
  record('developer direct access', 'fail', error.message)
}

/* Developer Mode tabs and a record editor. */
try {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(`${BASE}/developer`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Projects/ }).first().click()
  await page.getByText('SkyCast', { exact: true }).first().waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'Edit' }).first().click()
  await page.getByRole('dialog', { name: /Edit project/i }).waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'Close editor' }).click()
  record('developer editor', 'ok')
} catch (error) {
  record('developer editor', 'fail', error.message)
}

/* A full draft -> publish -> delete lifecycle. It runs against the browser-local
 * store because this checkout has no Supabase credentials, and every step is a
 * real save through ContentContext rather than a mocked success message. */
try {
  const title = 'Smoke Test Opportunity'
  await page.goto(`${BASE}/developer?tab=careers`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'New career' }).click()
  await page.getByRole('dialog', { name: /New opportunity/i }).waitFor({ timeout: 5000 })
  await page.getByLabel(/Role title/).fill(title)
  await page.getByLabel(/Company/).first().fill('MBU Test Company')
  await page.getByLabel(/Location/).fill('Remote')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 8000 })
  await page.locator('.admin-row').filter({ hasText: title }).waitFor({ timeout: 5000 })

  await page.goto(`${BASE}/careers`, { waitUntil: 'networkidle' })
  const hiddenWhileDraft = !(await page.locator('body').innerText()).includes(title)

  await page.goto(`${BASE}/developer?tab=careers`, { waitUntil: 'networkidle' })
  const row = page.locator('.admin-row').filter({ hasText: title })
  await row.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('dialog', { name: /Edit opportunity/i }).waitFor({ timeout: 5000 })
  await page.getByRole('checkbox', { name: /Published/ }).check()
  await page.getByRole('button', { name: 'Save and publish' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 8000 })
  await page.locator('.admin-row').filter({ hasText: title }).getByText('Published').waitFor({ timeout: 5000 })

  await page.goto(`${BASE}/careers`, { waitUntil: 'networkidle' })
  const visibleWhenPublished = (await page.locator('body').innerText()).includes(title)

  await page.goto(`${BASE}/developer?tab=careers`, { waitUntil: 'networkidle' })
  const publishedRow = page.locator('.admin-row').filter({ hasText: title })
  await publishedRow.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await publishedRow.waitFor({ state: 'detached', timeout: 5000 })

  await page.goto(`${BASE}/careers`, { waitUntil: 'networkidle' })
  const removedAfterDelete = !(await page.locator('body').innerText()).includes(title)

  if (!hiddenWhileDraft || !visibleWhenPublished || !removedAfterDelete) {
    record(
      'developer career lifecycle',
      'fail',
      `draft hidden=${hiddenWhileDraft}, published visible=${visibleWhenPublished}, deleted=${removedAfterDelete}`,
    )
  } else {
    record('developer career lifecycle', 'ok')
  }
} catch (error) {
  record('developer career lifecycle', 'fail', error.message)
}

/* Subject create, edit and delete, also through the real content store. */
try {
  const subjectName = 'Smoke Test Subject'
  await page.goto(`${BASE}/developer?tab=subjects`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'New subject' }).click()
  await page.getByRole('dialog', { name: /New subject/i }).waitFor({ timeout: 5000 })
  await page.getByLabel(/Subject name/).fill(subjectName)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 8000 })

  const subjectRow = page.locator('.admin-row').filter({ hasText: subjectName })
  await subjectRow.waitFor({ timeout: 5000 })
  await subjectRow.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('dialog', { name: /Edit subject/i }).waitFor({ timeout: 5000 })
  await page.getByLabel(/Tagline/).fill('Created by the smoke suite, then removed.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 8000 })

  const editedRow = page.locator('.admin-row').filter({ hasText: subjectName })
  await editedRow.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await editedRow.waitFor({ state: 'detached', timeout: 5000 })
  record('developer subject lifecycle', 'ok')
} catch (error) {
  record('developer subject lifecycle', 'fail', error.message)
}

/* The five unchanged Data Science entry points still work. */
for (const route of ['/tools', '/modules', '/projects', '/resources', '/lab']) {
  try {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 20_000 })
    record(`legacy ${route}`, (await page.locator('main h1').count()) ? 'ok' : 'fail')
  } catch (error) {
    record(`legacy ${route}`, 'fail', error.message)
  }
}

await browser.close()

const failures = results.filter((result) => result.status === 'fail')

console.log('\n--- Summary ---')
console.log(`${results.length - failures.length}/${results.length} checks passed`)
console.log(`console errors: ${consoleErrors.length}`)
console.log(`page errors: ${pageErrors.length}`)

if (consoleErrors.length) {
  console.log('\nConsole errors:')
  for (const error of [...new Set(consoleErrors)].slice(0, 20)) console.log(`- ${error}`)
}

if (pageErrors.length) {
  console.log('\nPage errors:')
  for (const error of [...new Set(pageErrors)].slice(0, 20)) console.log(`- ${error}`)
}

if (failures.length || pageErrors.length) process.exitCode = 1

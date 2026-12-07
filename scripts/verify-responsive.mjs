/**
 * Responsive layout check for the platform routes.
 *
 *   node scripts/verify-responsive.mjs
 *
 * Runs against the local dev server by default. Each route is loaded at the four
 * widths named in the brief and checked for:
 *
 *   - no horizontal document overflow;
 *   - a rendered main heading;
 *   - a header that stays inside the viewport.
 *
 * Off-canvas menus and closed dropdowns are translated outside the viewport on
 * purpose, so the document's scrollWidth is the authoritative overflow check.
 *
 * Set SMOKE_URL to check a deployment.
 */

import { chromium } from 'playwright'

const BASE = process.env.SMOKE_URL || 'http://localhost:5199'
const WIDTHS = [
  { name: 'desktop', width: 1440, height: 960 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
]
const ROUTES = [
  '/',
  '/subjects',
  '/subjects/data-science',
  '/subjects/cloud-computing',
  '/hackathon',
  '/projects',
  '/skill-learn',
  '/careers',
  '/developer',
]

const browser = await chromium.launch()
const page = await browser.newPage()
const consoleErrors = []
const pageErrors = []
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})
page.on('pageerror', (error) => pageErrors.push(error.message))

let passed = 0
const failures = []

for (const viewport of WIDTHS) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height })
  for (const route of ROUTES) {
    const label = `${route} @ ${viewport.width}px`
    try {
      const response = await page.goto(`${BASE}${route}`, {
        waitUntil: 'networkidle',
        timeout: 20_000,
      })
      if (!response?.ok()) {
        failures.push(`${label}: HTTP ${response?.status()}`)
        console.log(`FAIL ${label} — HTTP ${response?.status()}`)
        continue
      }
      await page.waitForFunction(
        () => Boolean(document.querySelector('main h1')),
        undefined,
        { timeout: 8_000 },
      )
      const geometry = await page.evaluate(() => {
        const main = document.querySelector('main')
        const header = document.querySelector('.site-header')
        return {
          viewport: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          mainRight: main?.getBoundingClientRect().right ?? 0,
          headerRight: header?.getBoundingClientRect().right ?? 0,
        }
      })
      const overflow = geometry.scrollWidth > geometry.viewport + 1
      if (overflow || geometry.mainRight > geometry.viewport + 1) {
        failures.push(
          `${label}: overflow scroll=${geometry.scrollWidth}, main=${Math.round(geometry.mainRight)}`,
        )
        console.log(`FAIL ${label} — horizontal overflow`)
      } else if (geometry.headerRight > geometry.viewport + 1) {
        failures.push(`${label}: header exceeds viewport`)
        console.log(`FAIL ${label} — header exceeds viewport`)
      } else {
        passed += 1
        console.log(`ok   ${label}`)
      }
    } catch (error) {
      failures.push(`${label}: ${error.message}`)
      console.log(`FAIL ${label} — ${error.message}`)
    }
  }
}

await browser.close()

console.log(`\n${passed}/${WIDTHS.length * ROUTES.length} responsive checks passed`)
console.log(`console errors: ${consoleErrors.length}`)
console.log(`page errors: ${pageErrors.length}`)
if (consoleErrors.length) console.log(`\n${[...new Set(consoleErrors)].slice(0, 10).join('\n')}`)
if (pageErrors.length) console.log(`\n${[...new Set(pageErrors)].slice(0, 10).join('\n')}`)

if (failures.length || pageErrors.length) {
  for (const failure of failures) console.log(`- ${failure}`)
  process.exitCode = 1
}

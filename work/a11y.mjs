/**
 * Accessibility audit with axe-core against the production build.
 *
 *   node work/a11y.mjs
 *
 * Set BASE_URL to point at a different origin (defaults to the preview server).
 */
import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fixtureDocument, stubAdminAccess, stubContent } from './fixtures.mjs'

const require = createRequire(import.meta.url)
const axePath = require.resolve('axe-core/axe.min.js')
const axeSource = (await import('node:fs')).readFileSync(axePath, 'utf8')

const BASE = process.env.BASE_URL || 'http://localhost:4173'

/*
 * Modules for the audit.
 *
 * The module routes are audited too, and they need a document that actually has
 * modules - the default fixture has none, so `/modules/<id>` would resolve to the
 * not-found page and the audit would pass without having looked at anything.
 *
 * One file per previewable kind is included, because the interesting audit
 * question for each is different: a PDF frame, an image's alt text, a table's
 * headers, and the refusal state are four different structures.
 */
const BUCKET = 'https://fixture.invalid/storage/v1/object/public/lab-assets'
const moduleFile = (name, size) => ({
  url: `${BUCKET}/modules/${name}`,
  name,
  size,
  path: `modules/${name}`,
})

const MODULE = {
  id: 'module-a11y',
  name: 'Module 1 — Getting started with pandas',
  description: 'Series, DataFrames and the two indexing rules.',
  order: 1,
  files: [
    moduleFile('notes.pdf', 701),
    moduleFile('diagram.png', 916),
    moduleFile('readme.txt', 498),
    moduleFile('data.csv', 96),
    moduleFile('report.docx', 940),
  ],
}

const PAGES = [
  ['home', '/'],
  ['preview', '/experiments/exp-01/preview'],
  ['overview', '/experiments/exp-01/overview'],
  ['section-code', '/experiments/exp-01/sections/implementation'],
  ['section-result', '/experiments/exp-01/sections/result'],
  /* The Modules list page itself, which is now a top-level route in its own right. */
  ['modules', '/modules'],
  ['module', `/modules/${MODULE.id}`],
  ['module-pdf', `/modules/${MODULE.id}/files/${encodeURIComponent('modules/notes.pdf')}`],
  ['module-image', `/modules/${MODULE.id}/files/${encodeURIComponent('modules/diagram.png')}`],
  ['module-text', `/modules/${MODULE.id}/files/${encodeURIComponent('modules/readme.txt')}`],
  ['module-table', `/modules/${MODULE.id}/files/${encodeURIComponent('modules/data.csv')}`],
  ['module-unsupported', `/modules/${MODULE.id}/files/${encodeURIComponent('modules/report.docx')}`],
  ['notfound', '/nope'],
]

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

/*
 * The content row is served from a fixture and every write is captured locally.
 * Without this the suite reads and WRITES the real database, which has already
 * replaced the live catalogue with test data once.
 */
await stubAdminAccess(page)
const contentStub = stubContent(page, {
  document: (() => {
    const base = fixtureDocument()
    base.site.modules = [MODULE]
    return base
  })(),
})

/*
 * The module files the viewer fetches, answered with real bytes so the audit sees
 * the structures a real file produces - a decoded image, a rendered table - rather
 * than a loading skeleton.
 */
await page.route('**/lab-assets/modules/**', async (route) => {
  const url = decodeURIComponent(route.request().url()).split('?')[0]
  const FIXTURES = 'C:/Users/My Pc/AppData/Local/Temp/module-fixtures'
  const kind = {
    'notes.pdf': 'application/pdf',
    'diagram.png': 'image/png',
    'readme.txt': 'text/plain',
    'data.csv': 'text/csv',
    'report.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  }
  const name = Object.keys(kind).find((candidate) => url.endsWith(candidate))
  if (!name) return route.fulfill({ status: 404, body: 'no such fixture' })
  try {
    const { readFileSync } = await import('node:fs')
    return route.fulfill({ status: 200, contentType: kind[name], body: readFileSync(`${FIXTURES}/${name}`) })
  } catch {
    return route.fulfill({ status: 404, body: 'fixture unreadable' })
  }
})

let total = 0

for (const [name, path] of PAGES) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await page.addScriptTag({ content: axeSource })

  const results = await page.evaluate(async () => {
    // WCAG 2.1 A + AA is the bar a university portal should clear.
    const r = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => ({
        target: n.target.join(' '),
        summary: n.failureSummary?.split('\n').slice(0, 3).join(' '),
      })),
      count: v.nodes.length,
    }))
  })

  total += results.length
  if (results.length === 0) {
    console.log(`[PASS] ${name} - no WCAG 2.1 A/AA violations`)
  } else {
    console.log(`[FAIL] ${name} - ${results.length} violation type(s)`)
    for (const v of results) {
      console.log(`       ${v.impact?.toUpperCase()} ${v.id}: ${v.help} (${v.count} node(s))`)
      for (const n of v.nodes) console.log(`         ${n.target}`)
    }
  }
}

/*
 * The harness refuses any request that reaches the real project host. This proves
 * the audit itself was served from the fixture, so an accessibility pass can never
 * be reporting on live content.
 */
const escaped = contentStub.escapes()
if (escaped.length) {
  console.log(`[FAIL] requests reached the live database: ${escaped.join(', ')}`)
  total += escaped.length
}
/* Printed unconditionally, so "ESCAPES: []" is a result rather than an absence. */
console.log(`ESCAPES: [${escaped.join(', ')}]`)

await browser.close()

const report = `# Accessibility audit (axe-core, WCAG 2.1 A + AA)\n\n${total} violation type(s) across ${PAGES.length} views.\n`
writeFileSync(join(process.cwd(), 'work', 'a11y-report.md'), report)
console.log(`\n${total === 0 ? 'No violations found.' : `${total} violation type(s) found.`}`)
process.exit(total ? 1 : 0)
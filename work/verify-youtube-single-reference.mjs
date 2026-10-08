/**
 * Exactly ONE user-facing YouTube reference per experiment overview.
 *
 * WHAT WENT WRONG AND WHY THIS EXISTS
 * ------------------------------------
 * The overview page offered the same YouTube URL twice: once as the compact
 * "Watch on YouTube" button, and again as a bare "YouTube Link" row further down,
 * inside a block headed "Resources". Two references to one URL on one page read as a
 * mistake rather than as two resources, and a visitor could reasonably wonder which
 * one was current. The compact button IS the reference, so the row was removed.
 *
 * The stored URL was not touched, and GitHub kept its row - it has no button of its
 * own, so removing the whole block would have lost a working link.
 *
 * WHAT IS ASSERTED
 * ----------------
 *   1. exactly one clickable YouTube reference on the page
 *   2. no second, bare "YouTube Link" row anywhere in the resources
 *   3. the GitHub row survives, because it is a different link
 *   4. that single link carries the STORED url verbatim - not a rebuilt one
 *   5. it opens in a new tab and cannot reach back into the page
 *   6. nothing is fetched from YouTube while the page is merely open: no iframe
 *   7. the whole block disappears again when the link is unset, rather than
 *      rendering an empty or broken row
 *
 * The fixture supplies a YouTube URL and a GitHub URL, so this exercises the case
 * where both are present - the only shape in which a duplicate could appear.
 */

import { chromium } from 'playwright'
import { fixtureDocument, stubContent } from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const YT_URL = 'https://www.youtube.com/watch?v=UFuo7EHI8zc'
const YT_ID = 'UFuo7EHI8zc'
const GH_URL = 'https://github.com/mohan-babu-university/data-science-lab'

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

console.log('ONE YouTube reference per experiment overview')
console.log('==========================================================')

const document = fixtureDocument()

/* One experiment with both links configured - the only shape where a duplicate can
   appear - and one with neither, to prove the block still disappears. */
const withLinks = document.experiments.find((e) => e.id === 'exp-01')
withLinks.youtubeLink = YT_URL
withLinks.youtubeVideoId = YT_ID
withLinks.githubLink = GH_URL

const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1500, height: 1100 } })
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

/* Anything reaching youtube.com would mean the page is fetching from YouTube just to
   be displayed. Recorded so the assertion below can be precise. */
const youtubeRequests = []
page.on('request', (r) => {
  if (/youtube\.com|ytimg\.com|google-analytics/i.test(r.url())) youtubeRequests.push(r.url())
})

const stub = await stubContent(page, { document })

/* ---- 1-6. both links configured ---------------------------------------- */
console.log('\n1. An experiment with a YouTube link and a GitHub link')
await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.yt--link__btn', { timeout: 20000 })

const ytButtons = await page.locator('a.yt--link__btn').count()
check('exactly one clickable YouTube reference', ytButtons === 1, `${ytButtons} found`)

const ytRows = await page.locator('.link-field', { hasText: 'YouTube Link' }).count()
check('no second, bare "YouTube Link" row', ytRows === 0, `${ytRows} found`)

/* The real defence against a duplicate: count every anchor on the page whose href is
   the YouTube URL, whatever component rendered it. A new one cannot slip past a
   class-name check. */
const ytHrefs = await page.evaluate(() =>
  [...document.querySelectorAll('a[href]')]
    .map((a) => a.getAttribute('href'))
    .filter((h) => /youtube\.com|youtu\.be/i.test(h || '')))
check('only one anchor on the page points at YouTube', ytHrefs.length === 1, JSON.stringify(ytHrefs))

const ghRows = await page.locator('.link-field', { hasText: 'GitHub Link' }).count()
check('the GitHub row survives - it is a different link', ghRows === 1, `${ghRows} found`)

const href = await page.locator('a.yt--link__btn').getAttribute('href')
check('the link carries the STORED url verbatim', href === YT_URL, href)

const target = await page.locator('a.yt--link__btn').getAttribute('target')
const rel = await page.locator('a.yt--link__btn').getAttribute('rel')
check('it opens in a new tab', target === '_blank', String(target))
check('and cannot reach back into this page',
  (rel || '').includes('noopener') && (rel || '').includes('noreferrer'), String(rel))

const iframes = await page.locator('iframe').count()
check('no iframe is mounted - nothing is fetched to display this', iframes === 0, `${iframes} found`)
check('no request reached YouTube while the page sat open',
  youtubeRequests.length === 0, youtubeRequests.slice(0, 3).join(' | '))

/* The Resources label is only worth printing if something is listed under it. */
const labels = await page.locator('.resource__label').allInnerTexts()
check('the Resources label appears once, for GitHub',
  labels.filter((l) => /resources/i.test(l)).length === 1, JSON.stringify(labels))

/* ---- 7. no link configured --------------------------------------------- */
console.log('\n2. An experiment with no YouTube link and no GitHub link')
const bare = document.experiments.find((e) => e.id === 'exp-03')
bare.youtubeLink = null
bare.youtubeVideoId = null
bare.githubLink = null

await page.goto(`${BASE}/experiments/exp-03/overview`, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.page-head__title', { timeout: 20000 })
await page.waitForTimeout(600)

check('no YouTube reference at all', (await page.locator('a.yt--link__btn').count()) === 0)
check('no link rows at all', (await page.locator('.link-field').count()) === 0)
check('no Resources label left behind', (await page.locator('.resource__label').count()) === 0)

const realErrors = errors.filter((e) => !/Failed to load resource|favicon/i.test(e))
check('no runtime errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))
check('the harness never reached the live database', stub.escapes().length === 0, stub.escapes().join(', '))

await context.close()
await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
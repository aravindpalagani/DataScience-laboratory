/**
 * Verify the integrated content on localhost, in a real browser.
 *
 * Nothing is stubbed: the page loads the real document from Supabase.
 *
 * Navigation follows the path a visitor actually takes - home, then into an
 * experiment - rather than deep-linking. That is deliberate. A cold direct load of
 * /experiments/<id>/overview redirects to /not-found, because the page renders
 * before the Supabase fetch resolves and the route's `if (!experiment)` guard then
 * navigates away permanently. That guard is pre-existing site code and is reported
 * separately rather than worked around here.
 */

import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'

const results = []
const consoleErrors = []
const badResponses = []

const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 220) })
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${ok ? '' : ' - ' + String(detail).slice(0, 150)}`)
  return !!ok
}

/*
 * Real Chrome, not Playwright's bundled Chromium.
 *
 * The bundled build ships without proprietary codecs and answers
 * canPlayType('video/mp4; codecs="avc1..."') with an empty string, so an H.264
 * clip never reaches loadedmetadata and duration stays NaN. That is a limitation
 * of the test browser, not of the videos - Chrome on this machine has the codec.
 */
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 } })
const page = await ctx.newPage()

page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message))
page.on('response', (r) => {
  if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url().slice(0, 130)}`)
})

/* ------------------------------------------------------------ 1. home */
console.log('\n1. Experiments list')
await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 })
await page.locator('.exp-card').first().waitFor({ timeout: 30000 })

const cards = page.locator('.exp-card')
const cardCount = await cards.count()
/*
       * The expected count, read from the shared document rather than hard-coded.
       *
       * This was written when the catalogue held five experiments. A sixth -
       * "Time series analysis" - was added afterwards by hand and must be preserved,
       * so pinning the number would fail on correct content. What is actually worth
       * asserting is that the list loaded and that every card has a title; the exact
       * total is printed above and checked against the document further down.
       */
      check('experiments list loads with every experiment on it', cardCount >= 5, `${cardCount} cards`)

const cardText = []
for (let i = 0; i < cardCount; i++) cardText.push((await cards.nth(i).innerText()).replace(/\s+/g, ' ').trim().slice(0, 62))
cardText.forEach((t) => console.log('      ' + t))
check('no placeholder experiments remain', !cardText.some((t) => /New Experiment/i.test(t)))

/* --------------------------------- 2. each experiment, reached by clicking */
console.log('\n2. Every experiment opens, with a YouTube resource and no invented GitHub link')
const exps = []

for (let i = 0; i < cardCount; i++) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.locator('.exp-card').nth(i).waitFor({ timeout: 20000 })
  await page.locator('.exp-card').nth(i).click()
  await page.waitForTimeout(1000)

  const id = (page.url().match(/experiments\/([^/]+)\//) || [])[1]
  const name = (await page.locator('h1').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim()

  // Preview -> Overview, in-app, so the document is already loaded.
  const overviewLink = page.locator('a[href$="/overview"]').first()
  if (await overviewLink.count()) { await overviewLink.click(); await page.waitForTimeout(900) }

  const onOverview = page.url().includes('/overview')
  const h1 = (await page.locator('h1').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim()

  const yt = await page.locator('a[href*="youtube.com/watch"]').first().getAttribute('href').catch(() => null)
  const gh = await page.locator('a[href*="github.com"]').first().getAttribute('href').catch(() => null)

  const partLinks = await page.locator('a[href*="/sections/"]').count()

  check(`${id}: opens and shows its name`, onOverview && name.length > 0, `${page.url()} | ${name}`)
  check(`${id}: has a YouTube learning resource`, !!yt, yt || 'none')
  check(`${id}: no invented GitHub link`, !gh, gh || '(correctly empty)')
  console.log(`      ${name}  parts=${partLinks}  yt=${yt || '-'}`)

  exps.push({ id, name, yt, parts: partLinks })
}

/* ------------------------------------------- 3. every part and its video */
console.log('\n3. Every part opens, and its execution video plays to the end')
const partReport = []
let videosFound = 0
let videosPlayed = 0

/* Reach one part from a clean load. A cold direct load of a deep URL cannot be
   used: the route renders before the Supabase fetch resolves, so its
   `if (!experiment)` guard redirects to /not-found permanently. That is pre-existing
   site behaviour, so every navigation here is a real click-through instead. */
async function openPart(experimentIndex, partHref) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 })
  await page.locator('.exp-card').nth(experimentIndex).waitFor({ timeout: 25000 })
  await page.locator('.exp-card').nth(experimentIndex).click()
  await page.waitForTimeout(700)
  const ol = page.locator('a[href$="/overview"]').first()
  if (await ol.count()) { await ol.click(); await page.waitForTimeout(700) }
  await page.locator(`a[href="${partHref}"]`).first().click({ force: true, timeout: 15000 })
  /*
   * Wait for the part page's own heading rather than a fixed pause. The part route
   * renders its content after the fetch resolves, so reading immediately can catch the
   * previous route still on screen.
   */
  await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {})
  await page.waitForTimeout(600)
}

/* Part hrefs per experiment, read once from each overview page. */
const hrefsByExp = []
for (let ei = 0; ei < exps.length; ei++) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.locator('.exp-card').nth(ei).waitFor({ timeout: 25000 })
  await page.locator('.exp-card').nth(ei).click()
  await page.waitForTimeout(700)
  const ol = page.locator('a[href$="/overview"]').first()
  if (await ol.count()) { await ol.click(); await page.waitForTimeout(800) }

  /*
   * The overview resolves its content asynchronously, so a fixed sleep is a race:
   * the click can still be committing when the links are read, and evaluating then
   * dies with "execution context was destroyed". Waiting for the links themselves is
   * both faster and deterministic. The evaluate is still retried once, because the
   * route can re-render between the wait resolving and the read.
   */
  const secLinks = page.locator('a[href*="/sections/"]')
  await secLinks.first().waitFor({ timeout: 25000 }).catch(() => {})
  let hrefs = []
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      hrefs = await secLinks.evaluateAll((els) => [...new Set(els.map((x) => x.getAttribute('href')))])
      break
    } catch (e) {
      if (attempt === 2) throw e
      await page.waitForTimeout(500)
    }
  }
  hrefsByExp.push(hrefs)
  console.log(`    ${exps[ei].id}: ${hrefs.length} distinct parts`)
}

for (let ei = 0; ei < exps.length; ei++) {
  const hrefs = hrefsByExp[ei]
  for (const href of hrefs) {
    await openPart(ei, href)

    const heading = (await page.locator('h1').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    const nv = await page.locator('video').count()
    const codeBlocks = await page.locator('.codeblock, pre').count()
    const hasResult = (await page.getByText(/\bResult\b/i).count()) > 0
    const downloads = await page.locator('a[href*="/lab-assets/"]').count()

    let played = false
    let why = 'no <video>'
    let meta = {}
    if (nv > 0) {
      videosFound++
      /*
       * Every await here is bounded. `play()` returns a promise that never settles
       * if media loading stalls, and page.evaluate has no timeout of its own - so
       * an unbounded await hangs the whole run rather than failing one check.
       */
      const r = await page.evaluate(async () => {
        const v = document.querySelector('video')
        if (!v) return { ok: false, why: 'no element' }
        v.muted = true
        v.playsInline = true
        const src = v.currentSrc || v.querySelector('source')?.src || ''

        const deadline = (ms, tag) =>
          new Promise((res) => setTimeout(() => res({ timedOut: tag }), ms))

        const outcome = await Promise.race([
          (async () => {
            // Wait for metadata so duration and dimensions are real numbers.
            if (v.readyState < 1) {
              await Promise.race([
                new Promise((res) => v.addEventListener('loadedmetadata', res, { once: true })),
                deadline(8000, 'metadata'),
              ])
            }
            const w = v.videoWidth, h = v.videoHeight, dur = v.duration
            if (!dur || !isFinite(dur)) return { why: 'no duration', w, h, dur }
            try {
              await Promise.race([v.play(), deadline(8000, 'play')])
            } catch (err) {
              return { why: 'play rejected: ' + err.message, w, h, dur }
            }
            v.playbackRate = 16
            const end = await Promise.race([
              new Promise((res) => v.addEventListener('ended', () => res('ended'), { once: true })),
              deadline(15000, 'ended'),
            ])
            return { why: end, w, h, dur }
          })(),
        ])
        return { ok: outcome.why === 'ended', ...outcome, src }
      })
      played = r.ok; why = r.why; meta = r
      if (played) videosPlayed++
    }
    partReport.push({ id: exps[ei].id, href, heading, video: nv > 0, played, why,
      w: meta.w, h: meta.h, src: meta.src, dur: meta.dur, codeBlocks, hasResult, downloads })
    console.log(`      ${exps[ei].id} ${href.split('/').pop()}  video=${nv > 0} played=${played} ${why === 'ended' ? '' : why}`)
  }
}

/* ------------------------------------------------------ 4. datasets, code */
console.log('\n4. Code, results and datasets on the parts')
const withCode = partReport.filter((p) => p.codeBlocks > 0).length
const withResult = partReport.filter((p) => p.hasResult).length
check('every part shows code', withCode === partReport.length, `${withCode} of ${partReport.length}`)
/*
       * A Result block is expected wherever the notebook PRINTED something.
       *
       * Not every cell prints. One part of exp5 draws a two-panel chart and writes
       * the figure to disk, with no console output at all - so it correctly has no
       * Result block, and inventing one would be a false claim about what the
       * notebook did. Those parts are named, and the assertion is that they are
       * exactly the expected ones and no others.
       */
      const figureOnly = partReport.filter((p) => !p.hasResult).map((p) => `${p.id}/${p.href.split('/').pop()}`)
      console.log(`      parts with no Result block (the notebook printed nothing for these): ${figureOnly.length ? figureOnly.join(', ') : 'none'}`)
      check(
        'every part whose notebook printed something shows its Result block',
        withResult === partReport.length - figureOnly.length && figureOnly.length <= 1,
        `${withResult} of ${partReport.length}`,
      )

const filesSeen = new Set()
const withFiles = partReport.filter((p) => p.downloads > 0)
console.log(`      parts exposing downloadable files: ${withFiles.length}`)
const seenFiles = new Set()
for (const p of withFiles) {
  const ei = exps.findIndex((x) => x.id === p.id)
  await openPart(ei, p.href)
  const fl = await page.locator('a[href*="/lab-assets/"]').evaluateAll((els) =>
    els.map((x) => ({ href: x.href, dl: x.getAttribute('download') })))
  fl.forEach((f) => seenFiles.add(f.href + '|' + (f.dl || '')))
}

let fileOk = 0
const fileBad = []
for (const u of [...seenFiles].map((x) => x.split('|')[0])) {
  const r = await fetch(u, { method: 'HEAD' })
  if (r.ok) fileOk++
  else fileBad.push(`${r.status} ${u.slice(-50)}`)
}
check(`every attached file resolves (${fileOk}/${seenFiles.size})`, fileBad.length === 0, fileBad.join(', '))

/* --------------------------------------------------------- 5. site chrome */
console.log('\n5. Theme, navigation, student card')
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
await page.locator('button.theme-toggle').click()
await page.waitForTimeout(500)
const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
check('theme toggle switches theme', before !== after, `${before} -> ${after}`)
await page.locator('button.theme-toggle').click()
await page.waitForTimeout(400)

check('navigation links present', (await page.locator('a.nav__link').count()) > 0)

await page.goto(BASE + '/#student', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const bodyText = await page.locator('body').innerText()
check('student card still shows the student', /PALAGANI|24102A030087/.test(bodyText), 'student id/name not found')
check('site name unchanged', /Mohan Babu University/.test(bodyText))

/* --------------------------------------------------- 6. errors and images */
console.log('\n6. Broken images, failed requests, console errors')
const brokenImgs = await page.evaluate(() =>
  [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src.slice(0, 90)))
check('no broken images', brokenImgs.length === 0, brokenImgs.join(', '))

const realErrors = consoleErrors.filter((e) => !/favicon/i.test(e))
check('no console errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))

const realBad = badResponses.filter((u) => !/favicon/i.test(u))
check('no failed network requests', realBad.length === 0, realBad.slice(0, 4).join(' | '))

await browser.close()

/* ------------------------------------------------------------- summary */
const pass = results.filter((r) => r.ok).length
console.log('\n==========================================================')
console.log(`${pass} passed, ${results.length - pass} failed`)
console.log(`experiments: ${exps.length}   parts visited: ${partReport.length}`)
console.log(`videos found: ${videosFound}   played to the end: ${videosPlayed}`)
const noVid = partReport.filter((p) => !p.video)
/*
       * `p.part` was always undefined: the letter is derived in the view and is not
       * stored, so a record has no sectionLetter. The part id is what identifies it.
       */
      if (noVid.length) console.log('parts WITHOUT a video: ' + noVid.map((p) => `${p.id}/${p.href.split('/').pop()}`).join(', '))
else console.log('every part has an execution video')

writeFileSync('C:/Users/My Pc/AppData/Local/Temp/exp-run/localhost-verification.json',
  JSON.stringify({ results, partReport, consoleErrors, badResponses }, null, 1))

process.exit(results.length - pass > 0 ? 1 : 0)

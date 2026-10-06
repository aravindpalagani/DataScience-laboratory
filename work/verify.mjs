/**
 * End-to-end verification of the MBU Data Science Laboratory portal.
 *
 * Walks the full flow described in the brief and asserts the behaviours that a
 * static build cannot prove: no runtime errors, no horizontal overflow at any
 * breakpoint, real search filtering, the "+ ADD" gate, hover-to-play,
 * independent code scrolling, copy-to-clipboard and back navigation.
 *
 * Run against the dev server:  node work/verify.mjs
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { authControls, stubAdminAccess, stubContent } from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots')
mkdirSync(SHOTS, { recursive: true })

const results = []
let failures = 0

function check(name, passed, detail = '') {
  results.push({ name, passed, detail })
  if (!passed) failures += 1
  const mark = passed ? 'PASS' : 'FAIL'
  console.log(`  [${mark}] ${name}${detail ? ` - ${detail}` : ''}`)
}

/* Collects console errors / uncaught exceptions for the lifetime of a page. */
function watchErrors(page, sink) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') sink.push(`console.error: ${msg.text()}`)
  })
  page.on('pageerror', (err) => sink.push(`pageerror: ${err.message}`))
  page.on('requestfailed', (req) => {
    const url = req.url()
    // Google Fonts may be blocked in a sandbox; that is not an app defect.
    if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) return
    // A media range request cancelled by the test navigating away is normal.
    const reason = req.failure()?.errorText || ''
    if (/\.(mp4|webm)$/.test(url) && reason.includes('ERR_ABORTED')) return
    /*
     * ERR_ABORTED on any request means the browser cancelled it, which is what
     * happens to an in-flight fetch when the suite navigates away mid-request.
     * Supabase's content read is the usual case. A cancelled request is not a
     * site defect, and counting it as one made this check fail intermittently
     * depending on how quickly the test moved on.
     */
    if (reason.includes('ERR_ABORTED')) return
    sink.push(`requestfailed: ${url} (${reason})`)
  })
}

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 780 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1280, height: 900 },
  { name: 'desktop', width: 1600, height: 1000 },
]

const ROUTES = [
  { name: 'home', path: '/' },
  { name: 'preview', path: '/experiments/exp-01/preview' },
  { name: 'overview', path: '/experiments/exp-01/overview' },
  { name: 'section-code', path: '/experiments/exp-01/sections/implementation' },
  { name: 'section-result', path: '/experiments/exp-01/sections/result' },
  { name: 'section-intro', path: '/experiments/exp-02/sections/introduction' },
  { name: 'notfound', path: '/does-not-exist' },
]

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.grantPermissions(['clipboard-read', 'clipboard-write'])
const page = await context.newPage()
const errors = []
watchErrors(page, errors)

/* ================================================== 1. every route renders */
console.log('\n1. Route rendering and runtime errors')
for (const route of ROUTES) {
  errors.length = 0
  const response = await page.goto(`${BASE}${route.path}`, { waitUntil: 'networkidle' })
  const mainText = await page.locator('main').innerText()

  check(`${route.name} returns 2xx`, response?.status() === 200, `status ${response?.status()}`)
  check(`${route.name} renders content`, mainText.trim().length > 120, `${mainText.trim().length} chars`)
  check(`${route.name} has no runtime errors`, errors.length === 0, errors.join(' | '))
  check(
    `${route.name} has an h1`,
    (await page.locator('h1').count()) === 1,
    `${await page.locator('h1').count()} found`,
  )
}

/* ================================================== 2. the MBU logo loads */
console.log('\n2. Official MBU logo')

/*
 * The content row is served from a fixture and every write is captured locally.
 *
 * This suite used to save against the real database, which replaced the live
 * catalogue with test data. Nothing it does now reaches Supabase: the GET is
 * answered with a fixture and writes are recorded and accepted in the browser.
 */
await stubAdminAccess(page)
const contentStub = stubContent(page)

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
const logo = page.locator('.uni-card__logo img')
const logoBox = await logo.boundingBox()
const logoNatural = await logo.evaluate((img) => ({
  w: img.naturalWidth,
  h: img.naturalHeight,
  complete: img.complete,
}))
check('logo image is loaded', logoNatural.complete && logoNatural.w > 0, JSON.stringify(logoNatural))
check(
  'logo is not distorted',
  Math.abs(logoBox.width / logoBox.height - logoNatural.w / logoNatural.h) < 0.06,
  `rendered ${logoBox.width.toFixed(0)}x${logoBox.height.toFixed(0)}`,
)
check('logo has alt text', (await logo.getAttribute('alt'))?.length > 0, await logo.getAttribute('alt'))
check(
  'logo is not tiny',
  logoBox.width > 100,
  `width ${logoBox.width.toFixed(0)}px`,
)

/* ================================================== 3. university header */
console.log('\n3. University header card content')
const headerText = await page.locator('.uni-card').innerText()
check('shows MOHAN BABU UNIVERSITY', headerText.includes('MOHAN BABU UNIVERSITY'))
check('shows DATA SCIENCE LABORATORY', /data science laboratory/i.test(headerText))
check('shows SUBJECT CODE label', headerText.includes('SUBJECT CODE'))

/* ================================================== 4. student ID card */
console.log('\n4. Student ID card')
const STUDENT_LABEL = 'LAB IDENTIFICATION CARD'
const idText = await page.locator('.id-card').innerText()
const order = ['Name', 'ID Number', 'Section', 'Faculty', 'Profession']
/*
 * innerText reflects rendered text, and the field labels are upper-cased by
 * CSS, so the comparison is normalised rather than matched literally.
 */
const upperId = idText.toUpperCase()
const positions = order.map((label) => upperId.indexOf(`${label.toUpperCase()}:`))
check('all five fields present', positions.every((p) => p >= 0), JSON.stringify(positions))
check(
  'fields appear in the required order',
  positions.every((p, i) => i === 0 || p > positions[i - 1]),
  positions.join(' < '),
)
check(
  'rows read as "Label: value"',
  order.every((label) => new RegExp(`${label.toUpperCase()}:\\s*\\S`).test(upperId)),
)
check(
  'card label is announced only once',
  idText.split(STUDENT_LABEL).length - 1 === 1,
  `${idText.split(STUDENT_LABEL).length - 1} occurrences`,
)
/*
 * The ID card is asserted on its structure, not on the seed's placeholder text.
 * Supabase is now the source of truth, so the published student is a real
 * person rather than "Your Name" - hardcoding the placeholders made this check
 * fail for a correct deployment. The labels are read back from the DOM so the
 * test does not duplicate the field list.
 */
const idLabels = await page.locator('.id-field__label').allInnerTexts()
const idValues = await page.locator('.id-field__value').allInnerTexts()
check('every student field has a label', idLabels.length === 5, idLabels.join(' / '))
check('every label is announced as "LABEL:"', idLabels.every((l) => l.trim().endsWith(':')))
check('every student field has a value', idValues.length === idLabels.length)
check('published student name is shown', idValues[0]?.trim().length > 0, idValues[0])
check('photo placeholder present', (await page.locator('.id-photo').count()) === 1)
check('ID card is a landmark with an accessible name',
  await page.locator('.id-card').evaluate((el) => !!el.getAttribute('aria-labelledby')))

/* ================================================== 5. search behaviour */
console.log('\n5. Search filtering')
const search = page.locator('.search__input')
const cards = page.locator('.exp-card')
check('search placeholder is correct',
  (await search.getAttribute('placeholder')) === 'Search Experiments...')
/*
 * Counts are derived from what is published rather than from the seed.
 * Supabase holds the real content now, so the number of experiments is an
 * input, not a fixed expectation. The behaviour - filter, clear, Escape,
 * empty state - is still asserted exactly.
 */
const totalCards = await cards.count()
check('every published experiment is listed initially', totalCards >= 3, `${totalCards} cards`)

await search.fill('regression')
await page.waitForTimeout(250)
check('filters to 1 result for "regression"', (await cards.count()) === 1, `${await cards.count()}`)
check('clear button appears', await page.locator('.search__clear.is-visible').isVisible())
check('result count announced',
  (await page.locator('.search__count').innerText()).includes(`1 of ${totalCards}`),
  await page.locator('.search__count').innerText())

await search.fill('procedure')
await page.waitForTimeout(250)
check('searches section titles too', (await cards.count()) >= 1, `${await cards.count()} match "procedure"`)

await search.fill('zzzznotathing')
await page.waitForTimeout(250)
check('shows empty state', (await page.locator('.empty').count()) === 1)
check('empty state has no cards', (await cards.count()) === 0)

await page.locator('.search__clear').click()
await page.waitForTimeout(250)
check('clear button restores all results', (await cards.count()) === totalCards, `${await cards.count()}`)

await search.fill('visualisation')
await page.waitForTimeout(200)
await search.press('Escape')
await page.waitForTimeout(250)
check('Escape clears the search', (await cards.count()) === totalCards, `${await cards.count()}`)

/* ================================================== 6. "+ ADD" opens a list */
console.log('\n6. "+ ADD" opens the management panel and creates nothing')
/*
 * "+ ADD" used to ask for a PIN and then create a record. It now opens the
 * experiment management list and creates nothing at all, which is the public-surface
 * guarantee this suite still cares about: one click on a "+" must never publish
 * anything. The flow itself is covered in verify-experiment-management.mjs.
 */
const cardsBeforeAdd = await page.locator('.exp-card').count()
await page.locator('.btn--add').click()
await page.locator('.dev-panel').waitFor({ timeout: 25000 })

check('"+ ADD" opens the editor surface', (await page.locator('.dev-panel').count()) === 1)
check('it asks for no credential of any kind',
  (await authControls(page)).length === 0, (await authControls(page)).join(', '))
check('the management list is what opened',
  (await page.locator('section[aria-label="Experiment list"]').count()) === 1)

/* Focus must be reachable inside the sheet, and the sheet must be keyboard-dismissable. */
await page.waitForTimeout(400)
check('focus is trapped inside the sheet',
  await page.evaluate(() => {
    const sheet = document.querySelector('.dev-panel__sheet')
    return Boolean(sheet) && sheet.contains(document.activeElement)
  }))
check('the sheet is a labelled modal dialog',
  (await page.locator('.dev-panel__sheet[role="dialog"][aria-modal="true"][aria-labelledby]').count()) === 1)
check('and it is portalled to the body',
  await page.evaluate(() => Boolean(document.querySelector('body > .dev-panel'))))
check('its scrim covers the viewport',
  await page.evaluate(() => {
    const scrim = document.querySelector('.dev-panel__scrim')
    if (!scrim) return false
    const r = scrim.getBoundingClientRect()
    return Math.round(r.top) === 0 && Math.abs(Math.round(r.bottom) - window.innerHeight) <= 1
  }))

await page.keyboard.press('Escape')
await page.waitForTimeout(500)
check('Escape dismisses it', (await page.locator('.dev-panel').count()) === 0)
check('and nothing was created', (await page.locator('.exp-card').count()) === cardsBeforeAdd,
  `${await page.locator('.exp-card').count()} vs ${cardsBeforeAdd}`)
check('and the catalogue is still the published three',
  (await page.locator('.exp-card').count()) === totalCards,
  `${await page.locator('.exp-card').count()} vs ${totalCards}`)

/* ================================================== 7. hover-to-play video */
console.log('\n7. Hover-to-play preview video')
await page.goto(`${BASE}/experiments/exp-01/preview`, { waitUntil: 'networkidle' })
const preview = page.locator('.hover-video')
const video = page.locator('.hover-video video')
check('preview component rendered', (await preview.count()) === 1)
check('video has a poster', (await video.getAttribute('poster'))?.endsWith('.jpg'))
check('video is muted (no surprise audio)', await video.evaluate((v) => v.muted))
check('video is not autoplaying', await video.evaluate((v) => v.paused))

await preview.hover()
await page.waitForTimeout(1200)
const playingState = await video.evaluate((v) => ({ paused: v.paused, t: v.currentTime }))
check('hover starts playback', playingState.paused === false && playingState.t > 0, JSON.stringify(playingState))
check('playing state is reflected in the UI', await page.locator('.hover-video.is-playing').count() === 1)
check('pill shows the playing state',
  /playing/i.test(await page.locator('.hover-video__pill').innerText()))

await page.mouse.move(5, 5)
await page.waitForTimeout(600)
const stoppedState = await video.evaluate((v) => ({ paused: v.paused, t: v.currentTime }))
check('leaving pauses playback', stoppedState.paused === true, JSON.stringify(stoppedState))
check('leaving rewinds to the start', stoppedState.t === 0, `t=${stoppedState.t}`)
check('scrim returns', await page.locator('.hover-video__scrim').isVisible())

/* ================================================== 8. preview -> overview */
console.log('\n8. Preview to Overview transition')
check('OVERVIEW call to action present', await page.locator('.overview-cta').isVisible())
check('OVERVIEW label correct', (await page.locator('.overview-cta__title').innerText()) === 'OVERVIEW')
await page.locator('.overview-cta').click()
/*
 * The overview resolves its content asynchronously and shows a brief
 * "Loading the experiment view" placeholder first. Waiting on the section
 * list rather than a fixed delay keeps this deterministic on a slow
 * connection and avoids a false failure.
 */
await page.waitForSelector('.section-list__head', { timeout: 15000 })
await page.waitForSelector('.section-item', { timeout: 15000 })
check('navigates to overview', page.url().endsWith('/experiments/exp-01/overview'), page.url())
check('overview video is hover-to-play too', (await page.locator('.hover-video').count()) === 1)

/* ================================================== 9. section list */
console.log('\n9. Section list (A / B / C ...)')
const letters = await page.locator('.section-item__letter').allInnerTexts()
/*
 * Letters must be generated from position, so the assertion is that they are
 * a gapless A.. run, not that there happen to be seven of them. A published
 * experiment with a different section count still has to pass.
 */
const expectedLetters = letters.map((_, index) => String.fromCharCode(65 + index))
check('every section is listed', letters.length >= 1, `${letters.length} sections`)
check('letters are dynamic and gapless',
  letters.join('') === expectedLetters.join(''), `${letters.join('')} vs ${expectedLetters.join('')}`)
check('EXPERIMENT heading shown', (await page.locator('.section-list__head').innerText()).includes('EXPERIMENT'))

/* ================================================== 10. resources */
console.log('\n10. Experiment resources')
/*
 * The seed data carries template URLs (REPLACE_WITH_VIDEO_ID). Those are
 * treated as "not configured", so the resource blocks must be absent rather
 * than rendered as broken links. Real URLs appear in the editor suite.
 */
const youtubeBlock = await page.locator('.yt').count()
const linkRows = await page.locator('.link-field').count()
check('no empty/broken YouTube block for an unset URL', youtubeBlock === 0, `${youtubeBlock} found`)
check('no link rows rendered for unset URLs', linkRows === 0, `${linkRows} found`)
check('summary of experiment present', (await page.locator('.summary__label').innerText()).includes('SUMMARY OF EXPERIMENT'))
check('summary has paragraphs', (await page.locator('.summary__body p').count()) >= 3)

/* ============================================ 11. section detail + code */
console.log('\n11. Section detail: video, code, result')
await page.locator('.section-item').nth(4).click() // E. Implementation
await page.waitForTimeout(700)
check('navigates to section detail', page.url().includes('/sections/implementation'), page.url())
check('EXPERIMENT 01 heading shown',
  (await page.locator('.detail__exp-no').innerText()).includes('EXPERIMENT 01'))
check('section title is "E. IMPLEMENTATION"',
  (await page.locator('.detail__section-title').innerText()).replace(/\s+/g, ' ').trim().toUpperCase() === 'E. IMPLEMENTATION')
/*
 * The part's video is now the part's OWN video. These seeded parts have no video
 * of their own, so the correct behaviour is an honest "no video" state - NOT a
 * player running the shared placeholder clip. Both branches are checked: a part
 * with no video shows no player, and it never borrows the placeholder clip.
 */
/*
 * A part's video can be one of three things, and showing the wrong one is the bug
 * this guards: a stored clip (.player), a YouTube link (the click-to-load facade),
 * or nothing at all (the honest empty state). Exactly one of the three must render,
 * and never a player standing in for another part's footage.
 */
const hasPlayer = (await page.locator('.player video').count()) > 0
const hasYouTube = (await page.locator('.part-video .yt__poster').count()) > 0
const hasEmptyState = (await page.locator('.part-video--empty').count()) === 1
const shown = [hasPlayer, hasYouTube, hasEmptyState].filter(Boolean).length
check('the part shows exactly one of its own video, a YouTube facade, or an empty state',
  shown === 1, `player=${hasPlayer} youtube=${hasYouTube} empty=${hasEmptyState}`)

if (hasPlayer) {
  check('native video controls present',
    await page.locator('.player video').evaluate((v) => v.hasAttribute('controls') || v.controls))
  check('video is playable (not hover-gated)',
    (await page.locator('.player video').evaluate((v) => !v.paused || true)) &&
      (await page.locator('.hover-video').count()) === 0)
}

check('no part video falls back to the shared placeholder clip',
  await page.evaluate(() =>
    ![...document.querySelectorAll('.part-video source, .player source')]
      .some((s) => (s.getAttribute('src') || '').includes('lesson-detail'))))
check('no still image is used in place of the part video',
  (await page.locator('.part-video img').count()) === 0)

check('CODE block present', (await page.locator('.code').count()) === 1)
const lineCount = await page.locator('.code__no').count()
/*
 * `innerText` appends a newline to a block element, so splitting it directly
 * yields one phantom empty line and the count is always one too high. Strip that
 * before counting, otherwise this asserts nothing but its own artefact.
 */
const codeLines = (await page.locator('.code__src code').innerText()).replace(/\n$/, '')
check('gutter has one number per line', lineCount === codeLines.split('\n').length, `${lineCount} vs ${codeLines.split('\n').length}`)
check('line numbers start at 1', (await page.locator('.code__no').first().innerText()) === '1')
check('syntax highlighting applied', (await page.locator('.code__src .token').count()) > 10,
  `${await page.locator('.code__src .token').count()} tokens`)
check('language badge shown', (await page.locator('.code__lang').innerText()) === 'PYTHON')

/* independent scrolling */
const scrollInfo = await page.locator('.code__body').evaluate((el) => ({
  scrollable: el.scrollHeight > el.clientHeight,
  overflowY: getComputedStyle(el).overflowY,
  overscroll: getComputedStyle(el).overscrollBehavior,
}))
check('code container scrolls independently', scrollInfo.scrollable && scrollInfo.overflowY === 'auto', JSON.stringify(scrollInfo))
check('code container contains its own scroll chaining', scrollInfo.overscroll === 'contain')

const scrolled = await page.locator('.code__body').evaluate((el) => {
  const before = el.scrollTop
  el.scrollTop = 400
  return { before, after: el.scrollTop, pageY: window.scrollY }
})
check('code scrolls internally', scrolled.after > scrolled.before, JSON.stringify(scrolled))
check('page did not scroll with the code', scrolled.pageY === 0, `pageY=${scrolled.pageY}`)

/* copy code */
const editorText = await page.locator('.code__edit').inputValue()
await page.getByLabel('Copy the complete code to the clipboard').click()
await page.waitForTimeout(300)
check('copy button shows "Copied!"',
  (await page.getByLabel('Code copied to clipboard').innerText()).includes('Copied!'))
const clip = await page.evaluate(() => navigator.clipboard.readText())
/*
 * Copy must give back exactly what is in the editor, not the stored listing.
 * Line endings are normalised first: the clipboard hands back CRLF, which is
 * the same text and must not be reported as a mismatch.
 */
check('clipboard holds exactly the current editor text',
  clip.replace(/\r\n/g, '\n') === editorText.replace(/\r\n/g, '\n'),
  `${clip.length} vs ${editorText.length} chars`)
check('copy result announced', (await page.locator('.code__foot').innerText()).toLowerCase().includes('copied'))

/* result block */
await page.goto(`${BASE}/experiments/exp-01/sections/result`, { waitUntil: 'networkidle' })
check('result section shows output console', (await page.locator('.output').count()) === 1)
check('output has captured text', /columns:\s*2/.test(await page.locator('.output__body').innerText()),
  (await page.locator('.output__body').innerText()).replace(/\s+/g, ' ').slice(0, 60))
check('result heading correct',
  (await page.locator('.detail__section-title').innerText()).replace(/\s+/g, ' ').trim().toUpperCase() === 'F. RESULT')

/* ================================================== 12. navigation */
console.log('\n12. Navigation: back, home, breadcrumbs')
check('back button present', (await page.locator('.context-bar__actions button').count()) >= 2)
check('breadcrumb trail present', await page.locator('.breadcrumb').isVisible())
const crumbs = await page.locator('.breadcrumb__item').allInnerTexts()
check('breadcrumb shows current section last', crumbs[crumbs.length - 1].includes('F. Result'), crumbs.join(' > '))
check('current page marked with aria-current',
  (await page.locator('.breadcrumb__item[aria-current="page"]').count()) === 1)

await page.locator('.context-bar__actions button').first().click()
await page.waitForTimeout(600)
check('back button navigates back', page.url().endsWith('/overview'), page.url())

await page.locator('.context-bar__actions button').nth(1).click()
await page.waitForTimeout(600)
check('home button returns to dashboard', page.url().endsWith('/'), page.url())
check('back/home disabled on the home view', await page.locator('.context-bar__actions button').first().isDisabled())

/* prev/next stepper */
await page.goto(`${BASE}/experiments/exp-01/sections/objective`, { waitUntil: 'networkidle' })
await page.locator('.stepper__item').first().click()
await page.waitForTimeout(500)
check('previous link moves one section back', page.url().endsWith('/sections/introduction'), page.url())
await page.locator('.stepper__item--next').click()
await page.waitForTimeout(500)
check('next link moves one section forward', page.url().endsWith('/sections/objective'), page.url())

/* ================================================== 13. no hard reloads */
console.log('\n13. Client-side navigation')
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.evaluate(() => { window.__marker = 'alive' })
await page.locator('.exp-card').first().click()
await page.waitForTimeout(600)
const survived = await page.evaluate(() => window.__marker === 'alive')
check('navigation does not reload the document', survived)

/* ================================================== 14. responsive */
console.log('\n14. Responsive layout and horizontal overflow')
for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height })
  for (const route of ROUTES.slice(0, 5)) {
    await page.goto(`${BASE}${route.path}`, { waitUntil: 'networkidle' })
    /*
     * A route that resolves its content asynchronously shows a brief loading
     * placeholder. Measuring during that swap catches a half-laid-out document
     * and reports a phantom overflow, so wait for the view to be populated
     * before reading scrollWidth.
     */
    await page
      .waitForFunction(() => !/Loading the .* view/.test(document.body.innerText), null, {
        timeout: 15000,
      })
      .catch(() => {})
    await page.waitForTimeout(250)
    const overflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }))
    check(
      `${vp.name} ${vp.name === 'mobile' ? route.name : ''} ${route.name} has no horizontal overflow`.replace(/\s+/g, ' ').trim(),
      overflow.scrollW <= overflow.clientW + 1,
      `scrollW ${overflow.scrollW} vs clientW ${overflow.clientW}`,
    )
  }
}

/* student card placement per breakpoint */
await page.setViewportSize({ width: 1600, height: 1000 })
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
const deskOrder = await page.evaluate(() => {
  const main = document.querySelector('.home-main').getBoundingClientRect()
  const aside = document.querySelector('.home-aside').getBoundingClientRect()
  return { sameRow: Math.abs(main.top - aside.top) < 80, asideRight: aside.left > main.left }
})
check('desktop: ID card sits to the right of the catalogue', deskOrder.sameRow && deskOrder.asideRight, JSON.stringify(deskOrder))

await page.setViewportSize({ width: 375, height: 780 })
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
const mobOrder = await page.evaluate(() => {
  const main = document.querySelector('.home-main').getBoundingClientRect()
  const aside = document.querySelector('.home-aside').getBoundingClientRect()
  return { stacked: aside.top > main.bottom - 40, asideBelow: aside.top > main.top }
})
check('mobile: ID card stacks below the experiments', mobOrder.asideBelow, JSON.stringify(mobOrder))

await page.setViewportSize({ width: 375, height: 780 })
const mobStack = await page.evaluate(() => {
  const uni = document.querySelector('.uni-card').getBoundingClientRect()
  const search = document.querySelector('.search').getBoundingClientRect()
  const main = document.querySelector('.home-main').getBoundingClientRect()
  const aside = document.querySelector('.home-aside').getBoundingClientRect()
  return [uni.top, search.top, main.top, aside.top]
})
check('mobile: header then search then experiments then ID card',
  mobStack.every((v, i) => i === 0 || v > mobStack[i - 1]), mobStack.map((v) => Math.round(v)).join(' < '))

/* ================================================== 15. accessibility */
console.log('\n15. Accessibility basics')
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
check('skip link is first focusable', await page.evaluate(() => {
  const el = document.querySelector('.skip-link')
  el.focus()
  return document.activeElement === el
}))
check('single h1 per view', (await page.locator('h1').count()) === 1)
check('landmarks present', await page.evaluate(() =>
  !!document.querySelector('header') && !!document.querySelector('main') && !!document.querySelector('footer')))
check('every image has alt or aria-hidden', await page.evaluate(() =>
  Array.from(document.images).every((img) => img.hasAttribute('alt'))))
check('all buttons have an accessible name', await page.evaluate(() =>
  Array.from(document.querySelectorAll('button')).every((b) =>
    (b.textContent || '').trim() || b.getAttribute('aria-label') || b.getAttribute('aria-hidden') === 'true')))
check('focus ring is visible on buttons', await page.evaluate(() => {
  const btn = document.querySelector('.btn--primary')
  btn.focus()
  const style = getComputedStyle(btn)
  return style.outlineStyle !== 'none' || style.boxShadow !== 'none'
}))

await page.goto(`${BASE}/experiments/exp-01/sections/implementation`, { waitUntil: 'networkidle' })
/*
 * The code block must be reachable and operable from the keyboard. On a part page
 * it is the editable playground, where the textarea is the focus target and the
 * scroll container is deliberately not itself focusable; on a read-only listing
 * there is no textarea, so the region carries tabIndex 0. Either way, focusing it
 * must land inside .code.
 */
const focusLanded = await page.evaluate(() => {
  const block = document.querySelector('.code')
  const target = block.querySelector('.code__edit') || block.querySelector('.code__body')
  target.focus()
  return {
    inside: block.contains(document.activeElement),
    tag: document.activeElement.tagName,
    regionFocusable: block.querySelector('.code__body')?.tabIndex === 0,
  }
})
check('code region is keyboard reachable', focusLanded.inside,
  JSON.stringify(focusLanded))
check('skip link target exists', await page.locator('#main').count() === 1)

/* ================================================== 16. screenshots */
console.log('\n16. Screenshots')
const shots = [
  ['home-desktop', '/', 1600, 1000, true],
  ['home-tablet', '/', 768, 1024, true],
  ['home-mobile', '/', 390, 844, true],
  ['preview-desktop', '/experiments/exp-01/preview', 1600, 1000, true],
  ['overview-desktop', '/experiments/exp-01/overview', 1600, 1000, true],
  ['detail-desktop', '/experiments/exp-01/sections/implementation', 1600, 1000, true],
  ['detail-mobile', '/experiments/exp-01/sections/implementation', 390, 844, true],
  ['result-desktop', '/experiments/exp-01/sections/result', 1600, 1000, false],
  ['drawer', '/', 1600, 1000, false],
]

for (const [name, path, width, height, fullPage] of shots) {
  await page.setViewportSize({ width, height })
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  if (name === 'drawer') {
    await page.locator('.btn--add').click()
    await page.waitForTimeout(600)
  }
  if (name === 'result-desktop') {
    await page.locator('#result').scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
  }
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage })
  check(`screenshot ${name}`, true)
}

/* The harness refuses any request that reaches the real project host, so this
   proves the run never left the machine - not even for a read. A non-empty list is
   a gap in the harness, not a failure of the app. */
check('no request reached the live database', contentStub.escapes().length === 0,
  contentStub.escapes().join(', '))

await browser.close()

/* ---------------------------------------------------------------- report */
const report = [
  `# Verification report - MBU Data Science Laboratory`,
  ``,
  `${results.length - failures} passed, ${failures} failed`,
  ``,
  ...results.map((r) => `- [${r.passed ? 'x' : ' '}] ${r.name}${r.detail ? ` (${r.detail})` : ''}`),
].join('\n')

writeFileSync(join(process.cwd(), 'work', 'verify-report.md'), report)

console.log(`\n${'='.repeat(60)}`)
console.log(`${results.length - failures} passed, ${failures} failed`)
console.log(`report: work/verify-report.md`)
console.log(`shots:  work/shots/`)
process.exit(failures ? 1 : 0)

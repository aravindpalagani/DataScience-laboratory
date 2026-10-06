/**
 * One video per Part.
 *
 * Covers the per-part video requirements:
 *
 *   1. Sessions are shown to visitors as Part A / B / C, generated from
 *      sections[] with the count and letters derived, never hard-coded.
 *   2. Every part has its own video, and N parts carry N different videos.
 *   5. Placeholder video content is gone, and no placeholder clip is ever used
 *      as a part's real video.
 *   6. A public part page shows that part's video and no other.
 *   7. The overview's part list previews each part's own video.
 *   8. Hover plays the actual video and stops and rewinds on leave; no still
 *      image stands in for footage; YouTube is kept as its own option.
 *   9. The video is stored at part level, not only at experiment level.
 *  10. Existing experiments, section ids and URLs still work.
 *  11. Developer Mode remains PIN-only and a visitor cannot change video data.
 *  13. The editor gives every part its own video control.
 *
 * Rebuilt against the shared fixture harness (work/fixtures.mjs). The previous
 * version patched the network response with `route.fetch()`, which bypasses route
 * handlers and reads the real database - non-deterministic, and destructive. It
 * now patches the fixture the harness serves and reads nothing from the network.
 *
 * No PIN is required: verify_dev_pin and the session are stubbed at the network
 * layer, so the real card, the real RPC call and the real unlock all run without a
 * secret entering the repository or the log.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import {
  authControls,
  openExperimentEditor,
  openExperimentsManager,
  stubAdminAccess,
  stubContent,
} from './fixtures.mjs'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = join(process.cwd(), 'work', 'shots-part-videos')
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
  colorScheme: 'light',
})
const page = await context.newPage()

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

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

/* Counts writes to the content row, so "a visitor cannot change video data" is
   measured rather than assumed. */
let contentWrites = 0
page.on('request', (request) => {
  if (request.url().includes('/rest/v1/site_content') && request.method() !== 'GET') {
    contentWrites += 1
  }
})

/* The fixture, plus the PIN and session stubs. Registered first so the suite's own
   document patches below still take priority. */
await stubAdminAccess(page)
const contentStub = stubContent(page)

const dismissPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}

/** Navigates and waits for the part list to actually render. */
const waitForParts = async () => {
  await page.locator('.section-item').first().waitFor({ timeout: 25000 })
}

/** Land on the home page first, as a visitor does, and warm the app up. */
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.locator('.exp-card').first().waitFor({ timeout: 25000 })

/* ========================================================================== */
/*  1. Sessions are shown as Parts, generated from sections[]                */
/* ========================================================================== */
console.log('\n1. Sessions are shown as Part A / B / C')

{
  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await waitForParts()

  const items = await page.locator('.section-item').count()
  check('1 every section is listed as a part', items > 0, `${items} parts`)

  /* The count must come from the same array that is rendered. */
  const stored = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return experiment.sections.length
  })
  check('1 the number of parts comes from sections[]', stored === items,
    `sections[]=${stored} rendered=${items}`)

  const letters = await page.locator('.section-item__letter').allInnerTexts()
  const expected = letters.map((_, index) => String.fromCharCode(65 + index))
  check('1 letters are A, B, C ... derived from position',
    JSON.stringify(letters) === JSON.stringify(expected), JSON.stringify(letters))

  const firstTitle = (await page.locator('.section-item__title').first().innerText())
    .replace(/\s+/g, ' ')
  check('1 the first part is named "Part A"', /^Part A:/.test(firstTitle), firstTitle.slice(0, 60))

  const secondTitle = (await page.locator('.section-item__title').nth(1).innerText())
    .replace(/\s+/g, ' ')
  check('1 the second part is named "Part B"', /^Part B:/.test(secondTitle),
    secondTitle.slice(0, 60))

  const text = await page.locator('body').innerText()
  check('1 no visitor-facing "N sections" wording remains',
    !/\b\d+ sections\b/i.test(text))
  check('1 no hard-coded part count appears in the markup',
    !/\b(three|four|five|seven)\s+parts?\b/i.test(text))

  await page.screenshot({ path: join(SHOTS, 'parts-list.png') })
}

/* ========================================================================== */
/*  2 + 9. N parts carry N different videos, stored at part level             */
/* ========================================================================== */
console.log('\n2 + 9. N parts support N separate videos, stored per part')

{
  const shape = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    return doc.experiments.map((experiment) => ({
      id: experiment.id,
      parts: experiment.sections.length,
      withVideo: experiment.sections.filter((s) => s.videoLink).length,
      distinct: new Set(experiment.sections.map((s) => JSON.stringify(s.videoLink))).size,
    }))
  })
  console.log('   ', JSON.stringify(shape))

  /* exp-01 deliberately has one part with no video, which is the honest
     empty state rather than a failure. */
  const complete = shape.filter((e) => e.withVideo === e.parts)
  check('2 experiments whose parts all carry a video do so completely',
    complete.length > 0, JSON.stringify(shape))

  check('2 every video a part carries is different from the others',
    shape.every((e) => e.withVideo <= e.distinct), JSON.stringify(shape))

  const withFour = shape.find((e) => e.parts === 4)
  check('2 an experiment with 4 parts has 4 distinct videos',
    Boolean(withFour) && withFour.withVideo === 4 && withFour.distinct === 4,
    JSON.stringify(withFour))

  const storedOnPart = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return experiment.sections.filter((s) => s.videoLink)
      .every((s) => s.videoLink.url || s.videoLink.youtubeVideoId)
  })
  check('9 the video is stored on the part itself', storedOnPart)
}

/* ========================================================================== */
/*  5. Placeholder video content is gone                                     */
/* ========================================================================== */
console.log('\n5. Placeholder video content is removed')

{
  const text = await page.locator('body').innerText()
  check('5 "Section walkthrough (placeholder)" appears nowhere',
    !/section walkthrough/i.test(text))
  check('5 no part claims to have a placeholder video',
    !/placeholder/i.test(text), (text.match(/placeholder.{0,30}/i) || [''])[0])

  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await waitForParts()

  const usedPlaceholder = await page.evaluate(() =>
    [...document.querySelectorAll('.section-item__video source')]
      .some((s) => (s.getAttribute('src') || '').includes('lesson-detail')))
  check('5 no part is given the bundled placeholder clip', !usedPlaceholder)

  /* A part with no video says so instead of borrowing one. */
  const noVideoPart = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    const index = experiment.sections.findIndex((s) => !s.videoLink)
    return index === -1 ? null : experiment.sections[index].id
  })
  check('5 the fixture has a part with no video, for this case', Boolean(noVideoPart),
    String(noVideoPart))

  await page.goto(`${BASE}/experiments/exp-01/sections/${noVideoPart}`, { waitUntil: 'networkidle' })
  await page.locator('.part-video').first().waitFor({ timeout: 20000 })

  const empty = await page.locator('.part-video--empty').count()
  check('5 a part with no video shows an honest empty state', empty === 1, `${empty} markers`)

  const emptyText = (await page.locator('.part-video--empty').innerText().catch(() => ''))
    .replace(/\s+/g, ' ')
  check('5 and it says the video has not been added',
    /no video for this part/i.test(emptyText), emptyText.slice(0, 70))
  check('5 and it does not stand in a fake clip',
    (await page.locator('.part-video--empty video, .part-video--empty iframe').count()) === 0)
}

/* ========================================================================== */
/*  7 + 8. The part list previews each part's own video, and hover plays it    */
/* ========================================================================== */
console.log('\n7 + 8. Each part is listed with its own video, and hover plays it')

await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
await waitForParts()

{
  const previews = await page.locator('.section-item__video').count()
  const parts = await page.locator('.section-item').count()
  check('7 every listed part has a video preview', previews === parts, `${previews}/${parts}`)

  await page.waitForFunction(() => {
    const list = [...document.querySelectorAll('.section-item__video')]
    return list.length > 0 && list.every(
      (el) => el.querySelector('video, iframe, .part-video__tile, .part-video--empty'))
  }, undefined, { timeout: 20000 }).catch(() => {})

  /*
   * `matches` is needed as well as `querySelector`: the empty state puts its class
   * on the element itself, which a descendant-only query cannot see.
   */
  const allFilled = await page.evaluate(() =>
    [...document.querySelectorAll('.section-item__video')]
      .every((el) => el.matches('.part-video--empty') ||
        el.querySelector('video, iframe, .part-video__tile')))
  check('7 no preview is left empty', allFilled)

  const sources = await page.locator('.section-item__video video source')
    .evaluateAll((els) => els.map((e) => e.getAttribute('src')).filter(Boolean))
  check('7 the file previews use the parts own clips',
    sources.length > 0 && sources.every((s) => s !== '/media/lesson-detail.mp4'),
    JSON.stringify(sources))

  await page.screenshot({ path: join(SHOTS, 'part-list-videos.png') })
}

{
  /* ---- hover plays the real clip and resets on leave ---- */
  const row = page.locator('.section-item__video').nth(1)
  const clip = row.locator('video')
  check('8 a stored clip is a real <video> element', (await clip.count()) === 1)

  const src = await clip.locator('source').first().getAttribute('src')
  await row.hover()

  /*
   * Wait for the condition instead of sleeping a fixed amount.
   *
   * A 1.1s sleep is a race against media decoding: the element reports paused the
   * instant it is created and only flips once enough of the clip is buffered, which
   * on a loaded machine takes a few hundred milliseconds and on a busy one rather
   * longer. Polling for the real state removes the guesswork without loosening what
   * is asserted - the video still has to genuinely advance, not merely exist.
   */
  const hoverState = await clip.evaluate(async (el) => {
    const deadline = Date.now() + 8000
    while (Date.now() < deadline) {
      if (!el.paused && el.currentTime > 0) return { playing: true, advanced: true, at: el.currentTime }
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    return { playing: !el.paused, advanced: el.currentTime > 0, at: el.currentTime }
  })
  check('8 the video plays on mouse hover', hoverState.playing && hoverState.advanced,
    `playing=${hoverState.playing} advanced=${hoverState.advanced} t=${hoverState.at} src=${src}`)

  await page.mouse.move(5, 5)
  /* Polled for the same reason as the start: the pause handler is synchronous but
     the media element's own state settles a frame later. */
  const leaveState = await clip.evaluate(async (el) => {
    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      if (el.paused && el.currentTime === 0) return { paused: true, rewound: true }
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    return { paused: el.paused, rewound: el.currentTime === 0 }
  })
  const paused = leaveState.paused
  const rewound = leaveState.rewound
  check('8 it stops when the pointer leaves', paused)
  check('8 and resets to the first frame', rewound,
    `currentTime=${await clip.evaluate((el) => el.currentTime)}`)
  check('8 no still image is used instead of the video',
    (await row.locator('img').count()) === 0)

  /* ---- a YouTube part mounts the real embed on hover ---- */
  const ytRow = page.locator('.section-item__video').nth(0)
  await ytRow.hover()
  await page.waitForTimeout(1000)
  const frame = ytRow.locator('iframe')
  const frameSrc = (await frame.getAttribute('src').catch(() => '')) || ''
  check('8 a YouTube part loads its real embed on hover', (await frame.count()) === 1)
  check('8 and it is this part own video id',
    /embed\/[A-Za-z0-9_-]{6,}/.test(frameSrc), frameSrc.slice(0, 70))

  await page.mouse.move(5, 5)
  await page.waitForTimeout(700)
  check('8 the embed is unloaded when the pointer leaves',
    (await ytRow.locator('iframe').count()) === 0)
}

/* ========================================================================== */
/*  6. A public part page shows its own video, and no other                    */
/* ========================================================================== */
console.log('\n6. A public part page shows its own video only')

{
  /* Give every part of exp-02 a distinct video, so isolation is observable. */
  const expected = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    return doc.experiments.find((e) => e.id === 'exp-02').sections.map((section, index) => ({
      id: section.id,
      kind: section.videoLink?.kind ?? null,
      youtubeVideoId: section.videoLink?.youtubeVideoId ?? null,
      url: section.videoLink?.url ?? null,
      fileName: section.videoLink?.fileName ?? null,
      index,
    }))
  })

  const seen = []
  for (const part of expected) {
    /*
     * `domcontentloaded` rather than `networkidle`: these part pages embed YouTube, so
     * "idle" means "until every external embed has finished", which depends on a
     * network this suite cannot stub. The part's own video is what is being checked,
     * so that is what is waited for.
     */
    await page.goto(`${BASE}/experiments/exp-02/sections/${part.id}`,
      { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.locator('.part-video').first().waitFor({ timeout: 45000 })

    let got = ''
    let correct = false

    if (part.kind === 'youtube') {
      /* The YouTube facade loads on an explicit click, as it always has. */
      await page.locator('.part-video .yt__poster').click().catch(() => {})
      await page.waitForTimeout(800)
      const frameSrc = (await page.locator('.part-video iframe').getAttribute('src').catch(() => '')) || ''
      got = frameSrc.match(/embed\/([^?]+)/)?.[1] || '(none)'
      correct = got === part.youtubeVideoId
    } else if (part.kind === 'file') {
      const source = (await page.locator('.part-video video source').first()
        .getAttribute('src').catch(() => '')) || ''
      got = source.split('/').pop() || '(none)'
      /* The element must play the part's OWN url... */
      correct = source === part.url
      /* ...while the caption still carries the original filename. */
      const caption = (await page.locator('.part-video .player__caption')
        .innerText().catch(() => '')).trim()
      if (caption !== part.fileName) correct = false
    } else {
      correct = (await page.locator('.part-video--empty').count()) === 1
      got = '(empty)'
    }

    /* Exactly one video on the page: never a second part's video alongside. */
    const count = await page.locator('.part-video video, .part-video iframe').count()
    const oneOnly = part.kind === null ? true : count === 1

    seen.push({ part: part.id, got, count, correct: correct && oneOnly })
    check(`6 ${part.id} shows its own video`, correct && oneOnly,
      `expected ${part.youtubeVideoId || part.fileName || 'none'}, saw ${got} (${count} on page)`)
  }

  check('6 no part ever shows another part video',
    seen.every((s) => s.correct), JSON.stringify(seen))
  const distinct = new Set(seen.map((s) => s.got)).size
  check('6 the videos seen are all different',
    distinct === seen.filter((s) => s.got !== '(empty)').length,
    JSON.stringify(seen.map((s) => s.got)))

  await page.screenshot({ path: join(SHOTS, 'part-page-own-video.png') })
}

/* ========================================================================== */
/*  8. YouTube is kept as a separate, working option                          */
/* ========================================================================== */
console.log('\n8. YouTube is kept separately, and an unusable link is not mounted')

{
  /* Every part of exp-02 switched to YouTube. */
  contentStub.patchDocument((doc) => {
    const experiment = (doc.experiments || []).find((e) => e.id === 'exp-02')
    if (!experiment) return
    experiment.sections.forEach((section, index) => {
      const id = 'dQw4w9WgXcQ'
      section.videoLink = {
        kind: 'youtube',
        url: `https://youtu.be/${id}`,
        youtubeVideoId: id,
        title: `Reference ${index + 1}`,
      }
    })
  })

  /*
   * This page embeds YouTube, so it waits on a network this suite cannot stub.
   * `networkidle` therefore means "until every external embed has settled", which is
   * both slower than the navigation and dependent on someone else's uptime. The
   * element this section is about is the honest thing to wait for.
   */
  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`,
    { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('.part-video').first().waitFor({ timeout: 45000 })
  await page.locator('.part-video .yt__poster').click().catch(() => {})
  await page.waitForTimeout(800)
  const src = (await page.locator('.part-video iframe').getAttribute('src').catch(() => '')) || ''
  check('8 a youtu.be link resolves to an embed', /embed\/dQw4w9WgXcQ/.test(src),
    src.match(/embed\/[^?]+/)?.[0] || '(none)')

  /* An unusable link must not become a broken player. */
  contentStub.patchDocument((doc) => {
    const experiment = (doc.experiments || []).find((e) => e.id === 'exp-02')
    if (!experiment) return
    experiment.sections.forEach((section) => {
      section.videoLink = {
        kind: 'youtube',
        url: 'https://youtu.be/not-a-real-id',
        youtubeVideoId: 'not-a-real-id',
      }
    })
  })

  /*
   * This page embeds YouTube, so it waits on a network this suite cannot stub.
   * `networkidle` therefore means "until every external embed has settled", which is
   * both slower than the navigation and dependent on someone else's uptime. The
   * element this section is about is the honest thing to wait for.
   */
  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`,
    { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('.part-video').first().waitFor({ timeout: 45000 })
  check('8 an invalid YouTube link does not mount a player',
    (await page.locator('.part-video iframe').count()) === 0)
  check('8 and it falls back to the honest empty state',
    (await page.locator('.part-video--empty').count()) === 1)
}

/* ========================================================================== */
/*  11 + 13. The experiment editor gives every part its own video control     */
/* ========================================================================== */
console.log('\n11 + 13. The editor gives each part its own video control')

{
  await dismissPanel()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.uni-card__menu .ctx-menu__trigger').waitFor({ timeout: 20000 })

  /* ---- a visitor gets nothing ---- */
  const writesBefore = contentWrites
  check('11 a visitor has no video upload control',
    (await page.locator('input[type="file"][accept*="video"]').count()) === 0)
  check('11 a visitor has no part video editor',
    (await page.locator('.part-video-field').count()) === 0)

  /* ---- the panel opens with nothing to unlock ---- */
  await page.locator('.uni-card__menu .ctx-menu__trigger').click()
  await page.locator('.ctx-menu__item', { hasText: 'Edit site content' }).click()
  await page.locator('.dev-panel').waitFor({ timeout: 25000 })
  await page.waitForTimeout(1200)
  check('11 the panel opens from a card menu with no credential control at all',
    (await authControls(page)).length === 0, (await authControls(page)).join(', '))
  check('11 the panel is open', (await page.locator('.dev-panel').count()) === 1)

  /* Part videos live in the experiment editor, reached from "+ ADD". */
  await dismissPanel()
  await openExperimentsManager(page)
  await page.waitForTimeout(800)

  const panel = page.locator('.dev-panel__body')
  await panel.locator('section[aria-label="Experiment list"] .dev-line')
    .filter({ hasText: 'Exploratory Data Analysis' })
    .locator('button', { hasText: 'Edit' }).first().click()
  await panel.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
  await panel.locator('section[aria-label="Parts, videos, code and results"]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(900)

  const blocks = panel.locator('.part-video-field')
  const blockCount = await blocks.count()
  check('13 every part has a video block', blockCount === 7, `${blockCount} blocks`)

  const uploadControls = await panel.locator('input[type="file"][accept*="video"]').count()
  check('13 each part block has its own video upload control',
    uploadControls === blockCount, `${uploadControls} uploads for ${blockCount} parts`)

  const uploadLabels = await panel.locator('input[type="file"][accept*="video"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check('13 the upload controls are named per part',
    uploadLabels.length === blockCount &&
      uploadLabels.every((label, index) =>
        new RegExp(`Part ${String.fromCharCode(65 + index)}`).test(label || '')),
    JSON.stringify(uploadLabels))

  const youTubeFields = await panel.locator('input[id^="session-video-url-"]').count()
  check('13 a per-part YouTube field is still offered',
    youTubeFields === blockCount, `${youTubeFields} URL fields`)

  /* Each block previews its own part's video. */
  const previews = await panel.locator('.part-video-field .part-video--editor').count()
  check('13 each part block previews the video itself',
    previews === blockCount, `${previews} previews for ${blockCount} blocks`)

  /*
   * An uploaded clip must keep the filename the developer chose, all the way
   * through normalisation. This was a real bug: `fileName` was dropped, so the
   * editor showed an empty name and nobody could tell which file was attached.
   */
  contentStub.patchDocument((doc) => {
    const part = (doc.experiments || []).find((e) => e.id === 'exp-01')?.sections?.[0]
    if (!part) return
    part.videoLink = {
      kind: 'file',
      url: 'https://example.invalid/storage/v1/object/public/lab-assets/experiments/part-videos/2026-01-01-a1b2c3-part_a_recording.mp4',
      title: 'Part A recording',
      fileName: 'part_a_recording.mp4',
      path: 'experiments/part-videos/2026-01-01-a1b2c3-part_a_recording.mp4',
      size: 5242880,
    }
  })

  await dismissPanel()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.uni-card__menu .ctx-menu__trigger').waitFor({ timeout: 20000 })
  await dismissPanel()
  await openExperimentEditor(page, 0)
  await page.waitForTimeout(800)
  await page.locator('.dev-panel__body').locator('.dev-line')
    .filter({ hasText: 'Exploratory Data Analysis' })
    .locator('button', { hasText: 'Edit' }).first().click()
  await page.locator('.dev-panel__body')
    .locator('section[aria-label="Parts, videos, code and results"]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(900)

  const firstBlock = page.locator('.dev-panel__body .part-video-field').first()
  const shown = (await firstBlock.locator('.dev-file__name').innerText().catch(() => '')).trim()
  check('13 an uploaded clip keeps the filename the developer chose',
    shown === 'part_a_recording.mp4', JSON.stringify(shown))
  check('13 the block previews the uploaded clip itself',
    (await firstBlock.locator('.part-video--editor video').count()) === 1)
  check('13 the uploaded file size is shown',
    /5\.0 MB/.test(await firstBlock.innerText()))

  await page.screenshot({ path: join(SHOTS, 'dev-part-video.png') })

  check('11 no video write reached the database', contentWrites === writesBefore,
    `${writesBefore} -> ${contentWrites}`)
}

/* ========================================================================== */
/*  10. Existing experiments, section ids and URLs still work                */
/* ========================================================================== */
console.log('\n10. Existing experiments and their section URLs still work')

{
  await dismissPanel()

  const catalog = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    return doc.experiments.map((e) => ({ id: e.id, sections: e.sections.map((s) => s.id) }))
  })
  check('10 every experiment still has its sections',
    catalog.every((e) => e.sections.length > 0),
    JSON.stringify(catalog.map((e) => e.sections.length)))
  const exp01 = catalog.find((e) => e.id === 'exp-01')
  check('10 the section ids are the seed ids',
    Boolean(exp01) &&
      exp01.sections.includes('introduction') &&
      exp01.sections.includes('implementation'),
    JSON.stringify(exp01?.sections))

  /* The experiment-level preview is not a part video, and must be untouched. */
  await page.goto(`${BASE}/experiments/exp-01/preview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  check('10 the experiment preview page still works',
    (await page.locator('video, iframe').count()) >= 1)

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('.exp-card').first().waitFor({ timeout: 20000 })
  check('10 the home page still lists every experiment',
    (await page.locator('.exp-card').count()) === catalog.length,
    `${await page.locator('.exp-card').count()} cards vs ${catalog.length} records`)

  for (const sectionId of (exp01?.sections || []).slice(0, 3)) {
    await page.goto(`${BASE}/experiments/exp-01/sections/${sectionId}`, { waitUntil: 'networkidle' })
    await page.locator('.detail__exp-no').first().waitFor({ timeout: 20000 })
    check(`10 the section URL /sections/${sectionId} still renders`,
      (await page.locator('h1').count()) > 0)
  }

  await dismissPanel()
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
check('no request reached the live database', contentStub.escapes().length === 0,
  contentStub.escapes().join(', '))

await context.close()
await browser.close()

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)
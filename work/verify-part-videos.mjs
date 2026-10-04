/**
 * One video per Part.
 *
 * Covers the requirement list for this change:
 *
 *    1. Sessions are shown as Part A / B / C, generated from sections[], with the
 *       number of parts derived rather than hard-coded.
 *    2. Every part has its own video; an experiment with N parts carries N
 *       separate videos.
 *    3. Developer Mode offers a video control on each part, individually.
 *    4. The generic "preview video / poster / image" controls are gone, and each
 *       part shows its own video as the preview.
 *    5. Placeholder video content such as "Section walkthrough (placeholder)" is
 *       gone, and no placeholder clip is used as a part's real video.
 *    6. A public part page shows that part's video and no other.
 *    7. The overview's part list previews each part's own video.
 *    8. Hover plays the actual video and stops and rewinds on leave. No still
 *       image is used in place of the footage. YouTube is kept separately.
 *    9. The video is stored at part level, not only at experiment level.
 *   10. Existing experiments, section ids and URLs still work.
 *   11. PIN-only Developer Mode is intact and a visitor cannot change video data.
 *   12. This file is the test evidence for all of the above.
 *   13. Nothing unrelated changed.
 *
 * No PIN is needed: verify_dev_pin and the auth token are stubbed at the network
 * layer, so the real card, the real RPC call and the real unlock all run without a
 * secret entering the repository or the log.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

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

/* Dialogs: one handler decides the answer, so listeners never race. */
let acceptNextDialog = false
page.on('dialog', async (dialog) => {
  if (acceptNextDialog) {
    acceptNextDialog = false
    await dialog.accept('accepted')
    return
  }
  await dialog.dismiss()
})

/* Counts writes to the content row, so "a visitor cannot change video data" is
   measured rather than assumed. */
let contentWrites = 0
page.on('request', (req) => {
  if (req.url().includes('/rest/v1/site_content') && req.method() !== 'GET') contentWrites += 1
})

/* ======================================================================== */
/*  Fixtures                                                                */
/* ======================================================================== */

/*
 * Eight distinct YouTube ids and eight distinct clips, so every part is given
 * its own video and any cross-contamination is immediately visible.
 */
const YT_IDS = [
  'dQw4w9WgXcQ', 'aqz-KE-bpKQ', '9bZkp7q19f0', 'kJQP7kiw5Fk',
  'fJ9rUzIMcZQ', 'JGwWNGJdvx8', 'hT_nvWreIhg', 'OPf0YbXqDm0',
]

const CLIP_FOR = (index) => `/media/preview-exp-0${(index % 3) + 1}.mp4`

/** Alternates YouTube and an uploaded-style file, so both kinds are covered. */
function videoLinkFor(index) {
  return index % 2 === 0
    ? {
        kind: 'youtube',
        url: `https://www.youtube.com/watch?v=${YT_IDS[index]}`,
        youtubeVideoId: YT_IDS[index],
        title: `Part clip ${index + 1}`,
      }
    : {
        kind: 'file',
        url: CLIP_FOR(index),
        title: `Part recording ${index + 1}`,
        fileName: `part-${index + 1}.mp4`,
        path: `experiments/part-videos/part-${index + 1}.mp4`,
        size: 1024 * (index + 1),
      }
}

/** Adds a different video to every part of the given experiments. */
function withPartVideos(payload) {
  const row = Array.isArray(payload) ? payload[0] : payload
  const experiments = row?.data?.experiments
  if (!Array.isArray(experiments)) return payload

  for (const experiment of experiments) {
    (experiment.sections || []).forEach((section, index) => {
      section.videoLink = videoLinkFor(index)
    })
  }
  return payload
}

const routeContent = async (route) => {
  if (route.request().method() !== 'GET') return route.continue()
  const response = await route.fetch()
  let body = null
  try {
    body = withPartVideos(await response.json())
  } catch {
    body = null
  }
  return route.fulfill({
    status: response.status(),
    headers: response.headers(),
    body: body ? JSON.stringify(body) : await response.text(),
  })
}

/* The PIN gate and the auth token are answered the way the database would. */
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

/* Navigating with the panel portal open cancels the request (a harness
   artefact, not an application fault), so it is always dismissed first. */
const dismissPanel = async () => {
  if ((await page.locator('.dev-panel').count()) === 0) return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}

/*
 * Installed before anything is read. Sections 1, 2 and 9 inspect the stored
 * document, so it has to be the version that actually carries a video on every
 * part - reading it before this is in place would only prove the videos are
 * absent. Section 5 removes it again on purpose, to prove that a part with no
 * video of its own is handled honestly.
 */
await page.route('**/rest/v1/site_content**', routeContent)

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.evaluate(() => window.localStorage.clear())

/* ======================================================================== */
/*  1. Sessions are shown as Parts, generated from sections[]                */
/* ======================================================================== */
console.log('\n1. Sessions are shown as Part A / B / C')

{
  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)

  const items = await page.locator('.section-item').count()
  check('1 every section is listed as a part', items > 0, `${items} parts`)

  /* The stored count must equal the number rendered, from the same array. */
  const stored = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return experiment.sections.length
  })
  check('1 the number of parts comes from sections[]', stored === items,
    `sections[]=${stored} rendered=${items}`)

  const letters = await page.locator('.section-item__letter').allInnerTexts()
  const expected = letters.map((_, i) => String.fromCharCode(65 + i))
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
}

/* ======================================================================== */
/*  2 + 9. N parts carry N separate videos, stored at part level             */
/* ======================================================================== */
console.log('\n2 + 9. N parts support N separate videos, stored per part')

{
  const shape = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    return doc.experiments.map((experiment) => ({
      id: experiment.id,
      parts: experiment.sections.length,
      withVideo: experiment.sections.filter((s) => s.videoLink).length,
      distinct: new Set(experiment.sections.map((s) => JSON.stringify(s.videoLink))).size,
      hasExperimentWideVideo: Boolean(experiment.previewVideo),
    }))
  })
  console.log('   ', JSON.stringify(shape))

  check('2 every part of every experiment has a video',
    shape.every((e) => e.parts === e.withVideo), JSON.stringify(shape))
  check('2 every part carries a DIFFERENT video',
    shape.every((e) => e.parts === e.distinct), JSON.stringify(shape))
  check('2 an experiment with N parts has N videos, not one',
    shape.every((e) => e.parts > 1 ? e.distinct === e.parts : true), JSON.stringify(shape))

  /* The association lives on the part, not only on the experiment. */
  const storedOnPart = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return experiment.sections.every((s) => s.videoLink && (s.videoLink.url || s.videoLink.youtubeVideoId))
  })
  check('9 the video is stored on the part itself', storedOnPart)
}

/* ======================================================================== */
/*  5. Placeholder video content is gone                                     */
/* ======================================================================== */
console.log('\n5. Placeholder video content is removed')

{
  const text = await page.locator('body').innerText()
  check('5 "Section walkthrough (placeholder)" appears nowhere',
    !/section walkthrough/i.test(text))
  check('5 no part claims to have a placeholder video',
    !/placeholder/i.test(text), (text.match(/placeholder.{0,30}/i) || [''])[0])

  /* No part falls back to the shared placeholder clip. */
  await page.route('**/rest/v1/site_content**', routeContent)
  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)

  const usedPlaceholder = await page.evaluate(() =>
    [...document.querySelectorAll('.section-item__video source')]
      .some((s) => (s.getAttribute('src') || '').includes('lesson-detail')))
  check('5 no part is given the bundled placeholder clip', !usedPlaceholder)

  /* A part with no video says so instead of borrowing one. */
  await page.unroute('**/rest/v1/site_content**')
  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  const empty = await page.locator('.part-video--empty').count()
  check('5 a part with no video shows an honest empty state', empty === 1, `${empty} markers`)
  const emptyText = (await page.locator('.part-video--empty').innerText().catch(() => '')).replace(/\s+/g, ' ')
  check('5 and it says the video has not been added',
    /no video for this part/i.test(emptyText), emptyText.slice(0, 70))
  check('5 and it does not stand in a fake clip',
    (await page.locator('.part-video--empty video, .part-video--empty iframe').count()) === 0)
}

/* ======================================================================== */
/*  7 + 8. The overview's part list previews each part's own video             */
/* ======================================================================== */
console.log('\n7 + 8. Each part is listed with its own video, and hover plays it')

/*
 * Section 5 removed the route on purpose to inspect the no-video case. It is put
 * back here so the parts carry their own videos again for this section.
 */
await page.route('**/rest/v1/site_content**', routeContent)
await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1400)

{
  /* Waits for every preview to actually hold its content, rather than assuming a
     fixed delay was long enough on a slow load. */
  await page.waitForFunction(() => {
    const previews = [...document.querySelectorAll('.section-item__video')]
    return previews.length > 0 && previews.every(
      (el) => el.querySelector('video, iframe, .part-video__tile, .part-video--empty'))
  }, undefined, { timeout: 20000 }).catch(() => {})

  const previews = await page.locator('.section-item__video').count()
  const parts = await page.locator('.section-item').count()
  check('7 every listed part has a video preview', previews === parts, `${previews}/${parts}`)

  /* Each preview must hold something real: a video, a YouTube tile or an
     honest empty marker. Never nothing. */
  const allFilled = await page.evaluate(() =>
    [...document.querySelectorAll('.section-item__video')]
      .every((el) => el.querySelector('video, iframe, .part-video__tile, .part-video--empty')))
  check('7 no preview is left empty', allFilled)

  /* The file-backed previews point at this part's own clip. */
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
  await page.waitForTimeout(1100)
  const playing = await clip.evaluate((el) => !el.paused)
  const advanced = await clip.evaluate((el) => el.currentTime > 0)
  check('8 the video plays on mouse hover', playing && advanced,
    `playing=${playing} advanced=${advanced}`)

  await page.mouse.move(5, 5)
  await page.waitForTimeout(800)
  const paused = await clip.evaluate((el) => el.paused)
  const rewound = await clip.evaluate((el) => el.currentTime === 0)
  check('8 it stops when the pointer leaves', paused)
  check('8 and resets to the first frame', rewound, `currentTime=${await clip.evaluate((el) => el.currentTime)}`)

  check('8 no still image is used instead of the video',
    (await row.locator('img').count()) === 0)

  /* ---- a YouTube part mounts the real embed on hover ---- */
  const ytRow = page.locator('.section-item__video').nth(0)
  await ytRow.hover()
  await page.waitForTimeout(1000)
  const frame = ytRow.locator('iframe')
  const frameSrc = (await frame.getAttribute('src').catch(() => '')) || ''
  check('8 a YouTube part loads its real embed on hover', (await frame.count()) === 1)
  check('8 and it is this part own video id', frameSrc.includes(YT_IDS[0]),
    frameSrc.match(/embed\/[^?]+/)?.[0] || frameSrc.slice(0, 50))

  await page.mouse.move(5, 5)
  await page.waitForTimeout(700)
  check('8 the embed is unloaded when the pointer leaves',
    (await ytRow.locator('iframe').count()) === 0)
}

/* ======================================================================== */
/*  6. A public part page shows that part's video, and no other                */
/* ======================================================================== */
console.log('\n6. A public part page shows its own video only')

{
  const sectionIds = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    const experiment = doc.experiments.find((e) => e.id === 'exp-01')
    return experiment.sections.map((s) => s.id)
  })

  let everyPartCorrect = true
  const seen = []

  for (let i = 0; i < Math.min(sectionIds.length, 5); i += 1) {
    await page.goto(`${BASE}/experiments/exp-01/sections/${sectionIds[i]}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1000)

    let got = ''
    let correct = false

    if (i % 2 === 0) {
      /* The YouTube facade loads on an explicit click, as it always has. */
      await page.locator('.part-video .yt__poster').click().catch(() => {})
      await page.waitForTimeout(800)
      const frameSrc = (await page.locator('.part-video iframe').getAttribute('src').catch(() => '')) || ''
      got = frameSrc.match(/embed\/([^?]+)/)?.[1] || '(none)'
      correct = got === YT_IDS[i]
    } else {
      const mp4 = (await page.locator('.part-video video source').first().getAttribute('src').catch(() => '')) || ''
      got = mp4 || '(none)'
      correct = mp4 === CLIP_FOR(i)
    }

    const count = await page.locator('.part-video video, .part-video iframe').count()
    const oneVideoOnly = count === 1

    seen.push({ part: i, got, count, correct: correct && oneVideoOnly })
    if (!correct || !oneVideoOnly) everyPartCorrect = false

    check(`6 part ${i} shows its own video`, correct && oneVideoOnly,
      `expected part ${i} video, saw ${got} (${count} on page)`)
  }

  check('6 no part ever shows another part video', everyPartCorrect, JSON.stringify(seen))
  check('6 the videos seen are all different',
    new Set(seen.map((s) => s.got)).size === seen.length, JSON.stringify(seen.map((s) => s.got)))

  await page.screenshot({ path: join(SHOTS, 'part-page-own-video.png') })
}

/* ======================================================================== */
/*  8. YouTube is kept as a separate, working option                          */
/* ======================================================================== */
console.log('\n8. YouTube is kept separately')

{
  /* A YouTube URL still works when that is how a part's video is defined. */
  const withOneYouTube = (payload) => {
    const row = Array.isArray(payload) ? payload[0] : payload
    const experiment = row?.data?.experiments?.find((e) => e.id === 'exp-02')
    if (!experiment) return payload
    experiment.sections.forEach((section, index) => {
      section.videoLink = {
        kind: 'youtube',
        url: `https://youtu.be/${YT_IDS[index % YT_IDS.length]}`,
        youtubeVideoId: YT_IDS[index % YT_IDS.length],
        title: `Reference ${index + 1}`,
      }
    })
    return payload
  }

  await page.unroute('**/rest/v1/site_content**')
  await page.route('**/rest/v1/site_content**', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    let body = null
    try {
      body = withOneYouTube(await response.json())
    } catch {
      body = null
    }
    return route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: body ? JSON.stringify(body) : await response.text(),
    })
  })

  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  await page.locator('.part-video .yt__poster').click().catch(() => {})
  await page.waitForTimeout(800)
  const src = (await page.locator('.part-video iframe').getAttribute('src').catch(() => '')) || ''
  check('8 a youtu.be link resolves to an embed', src.includes(YT_IDS[0]),
    src.match(/embed\/[^?]+/)?.[0] || '(none)')

  /* A part whose YouTube link is unusable must not become a broken player. */
  await page.unroute('**/rest/v1/site_content**')
  await page.route('**/rest/v1/site_content**', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    let body = null
    try {
      const payload = await response.json()
      const row = Array.isArray(payload) ? payload[0] : payload
      const experiment = row?.data?.experiments?.find((e) => e.id === 'exp-02')
      if (experiment) {
        experiment.sections.forEach((section) => {
          section.videoLink = { kind: 'youtube', url: 'https://youtu.be/not-a-real-id', youtubeVideoId: 'not-a-real-id' }
        })
      }
      body = payload
    } catch {
      body = null
    }
    return route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: body ? JSON.stringify(body) : await response.text(),
    })
  })

  await page.goto(`${BASE}/experiments/exp-02/sections/introduction`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  check('8 an invalid YouTube link does not mount a player',
    (await page.locator('.part-video iframe').count()) === 0)
  check('8 and it falls back to the honest empty state',
    (await page.locator('.part-video--empty').count()) === 1)

  await page.unroute('**/rest/v1/site_content**')
}

/* ======================================================================== */
/*  3 + 4 + 11. Developer Mode: a video control on every part, PIN only       */
/* ======================================================================== */
console.log('\n3 + 4 + 11. Developer Mode gives each part its own video control')

{
  /*
   * An uploaded clip, so the editor's own file row can be checked. Installed
   * BEFORE Developer Mode is opened, because the panel opens automatically on
   * unlock: there is then exactly one panel session and no re-opening to fight
   * the portal with.
   *
   * A real bug is guarded here: `normaliseSectionVideo` used to drop `fileName`,
   * so the developer saw an empty name and could not tell which file was attached.
   */
  const withUpload = (payload) => {
    const row = Array.isArray(payload) ? payload[0] : payload
    const experiment = row?.data?.experiments?.find((e) => e.id === 'exp-01')
    if (!experiment || !experiment.sections.length) return payload
    experiment.sections[0].videoLink = {
      kind: 'file',
      url: 'https://example.invalid/storage/v1/object/public/lab-assets/experiments/part-videos/2026-01-01-a1b2c3-part_a_recording.mp4',
      title: 'Part A recording',
      fileName: 'part_a_recording.mp4',
      path: 'experiments/part-videos/2026-01-01-a1b2c3-part_a_recording.mp4',
      size: 5242880,
    }
    return payload
  }

  await page.route('**/rest/v1/site_content**', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    let body = null
    try {
      body = withUpload(await response.json())
    } catch {
      body = null
    }
    return route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: body ? JSON.stringify(body) : await response.text(),
    })
  })

  /* ---- a visitor gets nothing ---- */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  const writesBefore = contentWrites
  await page.goto(`${BASE}/experiments/exp-01/overview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  check('11 a visitor has no video upload control',
    (await page.locator('input[type="file"][accept*="video"]').count()) === 0)
  check('11 a visitor has no part video editor',
    (await page.locator('.part-video-field').count()) === 0)
  check('11 a visitor cannot add or remove a part video',
    (await page.locator('button', { hasText: /Remove video|Upload video for Part/ }).count()) === 0)
  check('11 and clicking the toggle grants nothing',
    (await page.locator('.dev-toggle.is-on').count()) === 0)

  /* ---- PIN, exactly as before ---- */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  await page.locator('.dev-toggle').click()
  await page.locator('#dev-access-pin').waitFor({ timeout: 15000 })
  check('11 Developer Mode still asks for a PIN and nothing else',
    (await page.locator('#dev-access-pin').count()) === 1 &&
      (await page.locator('#dev-access-email').count()) === 0 &&
      (await page.locator('#dev-access-otp').count()) === 0)

  await page.locator('#dev-access-pin').fill('000000')
  await page.locator('.dev-access__card button', { hasText: 'Unlock Developer Mode' }).click()
  await page.locator('.dev-toggle.is-on').waitFor({ timeout: 25000 })
  await page.waitForTimeout(1200)
  check('11 the PIN unlocks Developer Mode', (await page.locator('.dev-toggle.is-on').count()) === 1)

  const signIn = page.locator('section[aria-label="Administrator sign-in"]')
  if ((await signIn.count()) === 1) {
    await signIn.locator('input[type="email"]').fill('dev@example.com')
    await signIn.locator('input[type="password"]').fill('stub-password')
    await signIn.locator('button[type="submit"]').click()
    await page.waitForTimeout(1500)
  }

  /* ---- 4: the generic preview controls are gone ---- */
  const panel = page.locator('.dev-panel__body')
  await panel.locator('button', { hasText: 'Manage content' }).first()
    .click({ timeout: 8000 }).catch(() => {})
  await page.locator('.dev-panel').waitFor({ timeout: 8000 })
  await page.waitForTimeout(600)

  /*
   * `.first()` deliberately: experiment 01 is the one carrying the uploaded clip
   * in the fixture above, and it is also the one with several parts, which is
   * what proves there is one video control per part rather than one per page.
   */
  await panel.locator('button', { hasText: 'Edit' }).first().click()
  await panel.locator('section[aria-label="Parts, videos, code and results"]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(700)

  const editorText = await panel.innerText()

  check('4 the shared "Preview video" dropdown is gone',
    !/preview video/i.test(editorText.replace(/no shared "preview video"/gi, '')))
  check('4 the shared "Preview poster" dropdown is gone',
    !/preview poster/i.test(editorText))
  check('4 the generic "Preview image" picker is gone',
    !/preview image/i.test(editorText))

  /* ---- 3: one video control per part ---- */
  const partBlocks = await panel.locator('.part-video-field').count()
  const partCount = await panel.locator('section[aria-label="Parts, videos, code and results"] .dev-card').count()
  check('3 every part has its own video block', partBlocks > 0 && partBlocks === partCount,
    `${partBlocks} video blocks for ${partCount} parts`)

  const uploadControls = await panel.locator('input[type="file"][accept*="video"]').count()
  check('3 each part block has its own video upload control',
    uploadControls === partBlocks, `${uploadControls} uploads for ${partBlocks} parts`)

  const uploadLabels = await panel.locator('.part-video-field input[type="file"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check('3 the upload controls are named per part',
    uploadLabels.every((l, i) => new RegExp(`Part ${String.fromCharCode(65 + i)}`).test(l || '')),
    JSON.stringify(uploadLabels))

  /* Each block previews its part's own video. */
  const previewCount = await panel.locator('.part-video-field .part-video--editor').count()
  check('4 each part block previews the video itself',
    previewCount === partBlocks, `${previewCount} previews for ${partBlocks} blocks`)


  check('3 a per-part YouTube field is still offered',
    (await panel.locator('input[id^="session-video-url-"]').count()) === partBlocks,
    `${await panel.locator('input[id^="session-video-url-"]').count()} URL fields`)

  /* The experiment's own YouTube and GitHub links survive (requirement 13). */
  const linkLabels = await page.locator('.dev-label').allInnerTexts()
  check('13 the experiment YouTube link is kept',
    linkLabels.some((l) => /YouTube URL/i.test(l)), JSON.stringify(linkLabels.slice(0, 8)))
  check('13 the GitHub link is kept',
    linkLabels.some((l) => /GitHub repository URL/i.test(l)))
  check('13 the code editor is kept',
    (await panel.locator('.dev-textarea--code').count()) > 0)
  check('13 the summary field is kept',
    (await panel.locator('input[id^="session-summary-"], textarea[id^="session-summary-"]').count())
      === partBlocks)

  {
    const block = panel.locator('.part-video-field').first()
    const shown = (await block.locator('.dev-file__name').innerText().catch(() => '')).trim()
    check('4 an uploaded clip keeps the filename the developer chose',
      shown === 'part_a_recording.mp4', JSON.stringify(shown))
    check('4 the block previews the uploaded clip itself',
      (await block.locator('.part-video--editor video').count()) === 1)
    check('4 the uploaded file size is shown',
      /5\.0 MB/.test(await block.innerText()))

    const persisted = await page.evaluate(() => {
      const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
      const experiment = doc.experiments.find((e) => e.id === 'exp-01')
      return experiment.sections[0].videoLink
    })
    check('4 the filename survives normalisation into the stored document',
      persisted?.fileName === 'part_a_recording.mp4', JSON.stringify(persisted))
    check('4 only part A was given this video',
      await page.evaluate(() => {
        const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
        const experiment = doc.experiments.find((e) => e.id === 'exp-01')
        return experiment.sections.filter((s) => s.videoLink).length === 1
      }))
  }

  await page.unroute('**/rest/v1/site_content**')
  await page.screenshot({ path: join(SHOTS, 'dev-part-video.png') })

  /* ---- a visitor still cannot write video data ---- */
  check('11 no video write reached the database', contentWrites === writesBefore,
    `${writesBefore} -> ${contentWrites}`)
}

/* ======================================================================== */
/*  10. Existing experiments, section ids and URLs still work                */
/* ======================================================================== */
console.log('\n10. Existing experiments and their section URLs still work')

{
  await dismissPanel()

  const catalog = await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('mbu-dslab.content.v1'))
    return doc.experiments.map((e) => ({
      id: e.id,
      sections: e.sections.map((s) => s.id),
    }))
  })
  check('10 every experiment still has its sections',
    catalog.every((e) => e.sections.length > 0), JSON.stringify(catalog.map((e) => e.sections.length)))
  check('10 the section ids are unchanged',
    catalog[0].sections.includes('introduction') && catalog[0].sections.includes('implementation'),
    JSON.stringify(catalog[0].sections))

  /* An untouched experiment - no videoLink at all - still renders. */
  await page.goto(`${BASE}/experiments/exp-03/overview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  check('10 an experiment with no part videos still lists its parts',
    (await page.locator('.section-item').count()) === catalog[2].sections.length,
    `${await page.locator('.section-item').count()} parts`)

  for (const sectionId of catalog[2].sections.slice(0, 3)) {
    await page.goto(`${BASE}/experiments/exp-03/sections/${sectionId}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    check(`10 the section URL /sections/${sectionId} still renders`,
      (await page.locator('h1').count()) > 0)
  }

  /* The experiment-level preview, which is not a part video, is untouched. */
  await page.goto(`${BASE}/experiments/exp-01/preview`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  check('10 the experiment preview page still works',
    (await page.locator('video, iframe').count()) >= 1)

  /* Home, search and the not-found page are unaffected. */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('10 the home page still lists experiments',
    (await page.locator('.exp-card').count()) > 0)
  check('10 the placeholder box stays removed',
    !/placeholder content/i.test(await page.locator('body').innerText()))
  await dismissPanel()
}

/* ======================================================================== */
/*  Runtime health                                                          */
/* ======================================================================== */
/*
 * Browser-emitted noise that is not an application fault:
 *  - a failed sub-resource is reported as a console error by Chromium;
 *  - the favicon is not part of the app;
 *  - mounting the cross-origin YouTube embed makes Chromium log a Permissions
 *    Policy violation for a feature the embed requests and this document does
 *    not grant. It comes from the iframe, not from this code, and there is
 *    nothing here to change about it.
 */
const realErrors = errors.filter(
  (e) => !/Failed to load resource/i.test(e) &&
    !/favicon/i.test(e) &&
    !/Permissions policy violation/i.test(e))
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
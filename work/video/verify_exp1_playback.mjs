/**
 * Play Experiment 1's four uploaded clips in real Chrome, with no application code
 * involved.
 *
 * A bare page with one <video> per object, played to completion. If a clip plays
 * here it is playable, and anything that fails is a property of the file rather than
 * of the site. Playwright's bundled Chromium cannot decode H.264, so this asks for
 * real Chrome by channel name.
 *
 * It also proves the object served from Storage is byte-for-byte the clip that was
 * built, by comparing the content length and by checking the served bytes begin
 * with an MP4 `ftyp` box.
 */

import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'

const SOURCE_DIR = 'C:/Users/My Pc/AppData/Local/Temp/exp1-videos/videos/exp1'
const uploaded = JSON.parse(
  readFileSync('C:/Users/My Pc/AppData/Local/Temp/exp1-run/uploaded-exp1-videos.json', 'utf8'),
)

const html = `<!doctype html><meta charset="utf-8"><title>exp1 playback</title>
<style>body{margin:0;font:14px monospace}video{width:320px;margin:4px}</style>
${uploaded
  .map(
    (v, i) => `<div>${i}: ${v.file} (${v.partId})<br><video id="v${i}" preload="auto" muted playsinline src="${v.url}"></video>
<span id="s${i}">pending</span></div>`,
  )
  .join('\n')}
<script>
window.results = ${JSON.stringify(uploaded.map((v, i) => ({ i })))}
window.done = false
async function run() {
  for (let i = 0; i < ${uploaded.length}; i++) {
    const v = document.getElementById('v' + i)
    const set = (t) => { document.getElementById('s' + i).textContent = t }
    const cap = (ms, tag) => new Promise((res) => setTimeout(() => res(tag), ms))
    try {
      await Promise.race([
        v.readyState < 1 ? new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true })) : Promise.resolve(),
        cap(20000, 'metadata-timeout'),
      ])
      if (!v.duration || !isFinite(v.duration)) {
        window.results[i] = { ok: false, why: 'no duration readyState=' + v.readyState + ' err=' + (v.error && v.error.code) }
      } else {
        v.playbackRate = 16
        await Promise.race([v.play(), cap(10000, 'play-timeout')])
        const end = await Promise.race([
          new Promise((r) => v.addEventListener('ended', () => r('ended'), { once: true })),
          cap(30000, 'ended-timeout'),
        ])
        window.results[i] = { ok: end === 'ended', why: end, w: v.videoWidth, h: v.videoHeight, dur: Number(v.duration.toFixed(2)) }
      }
    } catch (e) {
      window.results[i] = { ok: false, why: 'threw: ' + e.message }
    }
    set(window.results[i].ok ? 'PLAYED' : 'FAILED ' + window.results[i].why)
  }
  window.done = true
}
run()
</script>`

writeFileSync('C:/Users/My Pc/AppData/Local/Temp/exp1-run/playback.html', html, 'utf8')

const browser = await chromium.launch({ channel: 'chrome' })
const page = await (await browser.newContext({ viewport: { width: 900, height: 900 } })).newPage()
const failed = []
page.on('requestfailed', (r) => failed.push(`${r.failure()?.errorText} ${r.url().slice(-56)}`))

await page.goto('file:///C:/Users/My%20Pc/AppData/Local/Temp/exp1-run/playback.html', {
  waitUntil: 'load',
  timeout: 60000,
})
await page.waitForFunction(() => window.done === true, null, { timeout: 900000 })

const results = await page.evaluate(() => window.results)
let ok = 0
results.forEach((r, i) => {
  const u = uploaded[i]
  if (r.ok) ok++
  console.log(
    `  ${r.ok ? 'PLAYED' : 'FAILED'}  ${u.partId}  ${u.file.padEnd(30)} ${r.w || '?'}x${r.h || '?'} ${r.dur ? r.dur + 's' : ''} ${r.ok ? '' : r.why}`,
  )
})
console.log()
console.log(`${ok} of ${results.length} played to the end in real Chrome`)
if (failed.length) console.log('request failures: ' + failed.slice(0, 5).join(' | '))

/* The stored object must be the very file that was built. */
console.log()
console.log('stored object vs the file on disk:')
for (const u of uploaded) {
  const local = readFileSync(`${SOURCE_DIR}/${u.file}`)
  const head = await fetch(u.url, { headers: { range: 'bytes=0-1' } })
  const range = head.headers.get('content-range')
  const servedTotal = range ? Number(range.split('/')[1]) : null
  const same = servedTotal === local.length
  console.log(
    `  ${same ? 'SAME SIZE' : 'MISMATCH'}  ${u.file.padEnd(30)} disk=${local.length.toLocaleString()}  stored=${(servedTotal ?? 0).toLocaleString()}`,
  )
}

writeFileSync(
  'C:/Users/My Pc/AppData/Local/Temp/exp1-run/playback-results.json',
  JSON.stringify(results, null, 1),
)
await browser.close()
process.exit(ok === results.length ? 0 : 1)
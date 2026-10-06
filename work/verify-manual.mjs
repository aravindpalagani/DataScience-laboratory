/**
 * The manual checklist, as an executable one.
 *
 *   node work/verify-manual.mjs
 *
 * Fifteen things a person is asked to confirm by hand on localhost, checked the same
 * way a person would do them: press the button, read what appeared. It overlaps the
 * automated suites on purpose - it is the shortest path from "did you check?" to a
 * screenshot - and it ends by printing ESCAPES so the safety claim is visible in the
 * same output as the checks.
 *
 * Where it asserts on the served document rather than on the DOM, it is asserting on
 * what was written to the database, not on what was painted. That is deliberate for
 * the create/cancel steps: the failure being guarded against is a record appearing
 * before Save, and the screen is only a symptom of it.
 */

import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { authControls, stubAdminAccess, stubContent, findExperiment } from './fixtures.mjs'

const BASE = 'http://localhost:5173'
const OUT = join(process.cwd(), 'work', 'shots-manual')
mkdirSync(OUT, { recursive: true })

const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 } })
const p = await ctx.newPage()
const s = stubContent(p)
await stubAdminAccess(p)

/*
 * The sheet slides in from the right. A screenshot taken during that transition shows
 * a half-off-screen panel that does not exist once it has settled, so every capture
 * waits for the panel to stop moving first.
 */
const settled = async () => {
  await p.waitForFunction(() => {
    const sheet = document.querySelector('.dev-panel__sheet')
    if (!sheet) return true
    const r = sheet.getBoundingClientRect()
    return Math.abs(r.right - window.innerWidth) <= 1
  }, null, { timeout: 10000 }).catch(() => {})
  await p.waitForTimeout(200)
}
const shot = async (name) => {
  await settled()
  await p.screenshot({ path: join(OUT, name) })
}

let failed = 0
const failedNames = []

const step = (n, label) => console.log(`  ${String(n).padStart(2)}. ${label}`)

const ok = (n, label, cond, extra = '') => {
  if (cond) {
    console.log(`  [PASS] ${n}. ${label}`)
  } else {
    failed += 1
    failedNames.push(`${n}. ${label}`)
    console.log(`  [FAIL] ${n}. ${label}${extra ? ` - ${extra}` : ''}`)
  }
}

await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await p.waitForTimeout(1200)

const cards = () => p.locator('.exp-card').count()
const stored = () => (s.stored()?.experiments || []).map((e) => e.id)

step(1, 'Home page has no statistics bar')
const statBar = await p.locator('.home-main > .stat-strip').count()
ok(1, 'no statistics strip above the Experiments section', statBar === 0, `${statBar} found`)
const gap = await p.evaluate(() => {
  const main = document.querySelector('.home-main')
  const section = document.querySelector('#experiments')
  if (!main || !section) return null
  const first = main.firstElementChild
  return { firstChild: first?.id || first?.className, isExperiments: first === section }
})
ok(1, 'the Experiments section is now the first thing in the column', gap?.isExperiments === true,
  JSON.stringify(gap))
await shot('01-home-no-stats.png')

step(2, 'Experiment cards have no three-dot buttons')
const cardMenus = await p.locator('.exp-card .ctx-menu__trigger').count()
ok(2, 'no menu button inside any experiment card', cardMenus === 0, `${cardMenus} found`)

step(3, '"+ ADD" opens the Experiment Management panel')
await p.locator('.btn--add').click()
await p.locator('.dev-panel').waitFor({ timeout: 25000 })
const title = (await p.locator('#dev-panel-title').innerText()).trim()
ok(3, 'the panel opened', (await p.locator('.dev-panel').count()) === 1)
ok(3, 'titled "Manage experiments"', title === 'Manage experiments', title)
ok(3, 'no PIN appeared', (await p.locator('#dev-access-pin').count()) === 0)
ok(3, 'no Developer Mode appeared',
  !/developer mode/i.test(await p.locator('body').innerText()))
await shot('03-management-panel.png')

step(4, 'Existing experiments are listed there')
const rows = await p.locator('section[aria-label="Experiment list"] .dev-line').count()
ok(4, 'one row per existing experiment', rows === 3, `${rows} rows`)
const editButtons = await p.locator('section[aria-label="Experiment list"] .dev-line button', { hasText: /^Edit$/ }).count()
const delButtons = await p.locator('section[aria-label="Experiment list"] [aria-label^="Delete "]').count()
ok(4, 'each row has Edit', editButtons === 3, `${editButtons}`)
ok(4, 'each row has Delete', delButtons === 3, `${delButtons}`)

step(5, 'Edit works')
const beforeEdit = await cards()
await p.locator('section[aria-label="Experiment list"] .dev-line').first()
  .locator('button', { hasText: /^Edit$/ }).click()
await p.locator('section[aria-label="Experiment details"]').waitFor()
const loaded = await p.getByLabel('Experiment name', { exact: true }).inputValue()
ok(5, 'Edit opened the existing record with its data', loaded.length > 0, loaded)
ok(5, 'and created nothing', (await cards()) === beforeEdit && stored().length === 3,
  `${stored().length} records`)

step(6, 'Delete works, with confirmation')
await p.locator('section[aria-label="Experiment details"] button', { hasText: /^Cancel$/ }).first().click()
await p.locator('section[aria-label="Experiment details"]').waitFor({ state: 'detached' })
const targetName = findExperiment(s.stored(), stored()[2])?.experimentName
await p.locator('section[aria-label="Experiment list"] .dev-line').filter({ hasText: targetName })
  .locator('[aria-label^="Delete "]').click()
await p.locator('.dev-confirm').waitFor()
const dialog = (await p.locator('.dev-confirm').innerText()).replace(/\s+/g, ' ')
ok(6, 'a confirmation is shown', (await p.locator('.dev-confirm').count()) === 1)
ok(6, 'naming the experiment', dialog.includes(targetName), dialog.slice(0, 80))
ok(6, 'and nothing was deleted yet', stored().length === 3, `${stored().length} records`)
await shot('06-delete-confirm.png')
await p.locator('.dev-confirm button', { hasText: /^(Delete|Confirm|Remove)/i }).last().click()
await p.waitForTimeout(1800)
ok(6, 'confirming removed exactly that one experiment', stored().length === 2,
  `${stored().join(', ')} (was ${targetName})`)

step(7, '+ ADD NEW EXPERIMENT opens a blank editor')
await p.keyboard.press('Escape')
await p.locator('.dev-panel').waitFor({ state: 'detached' })
await p.locator('.btn--add').click()
await p.locator('section[aria-label="Experiment list"]').waitFor()
await p.locator('section[aria-label="Experiment list"] button', { hasText: '+ Add new experiment' }).click()
await p.locator('section[aria-label="Experiment details"]').waitFor()
const blankName = await p.getByLabel('Experiment name', { exact: true }).inputValue()
ok(7, 'the blank editor opened', (await p.locator('section[aria-label="Experiment details"]').count()) === 1)
ok(7, 'blank, as before', blankName === 'New Experiment', blankName)
await shot('07-blank-new-editor.png')

step(8, 'No experiment is created before Save')
ok(8, 'no record was written', stored().length === 2, `${stored().join(', ')}`)
ok(8, 'no card appeared', (await cards()) === 2, `${await cards()} cards`)

step(9, 'Save creates exactly one experiment')
await p.getByLabel('Experiment name', { exact: true }).fill('Manual Check Experiment')
await p.getByLabel('Part title', { exact: true }).fill('Getting started')
await p.getByLabel('Summary', { exact: true }).first().fill('A summary for the manual check.')
await p.locator('section[aria-label="Experiment details"] button', { hasText: /^Save$/ }).first().click()
await p.waitForTimeout(2000)
const after = stored()
ok(9, 'exactly one experiment was created', after.length === 3, `${after.join(', ')}`)
ok(9, 'and it is the one that was entered',
  findExperiment(s.stored(), after[2])?.experimentName === 'Manual Check Experiment',
  findExperiment(s.stored(), after[2])?.experimentName)

step(10, 'Cancel creates nothing')
await p.keyboard.press('Escape')
await p.locator('.dev-panel').waitFor({ state: 'detached' })
await p.locator('.btn--add').click()
await p.locator('section[aria-label="Experiment list"]').waitFor()
await p.locator('section[aria-label="Experiment list"] button', { hasText: '+ Add new experiment' }).click()
await p.locator('section[aria-label="Experiment details"]').waitFor()
await p.getByLabel('Experiment name', { exact: true }).fill('Abandoned Manual Draft')
await p.locator('section[aria-label="Experiment details"] button', { hasText: /^Cancel$/ }).first().click()
await p.locator('section[aria-label="Experiment details"]').waitFor({ state: 'detached' })
ok(10, 'cancelling created nothing', stored().length === 3, `${stored().join(', ')}`)
await shot('10-after-cancel.png')

step(11, 'No authentication of any kind appears anywhere')
const auths = await authControls(p)
ok(11, 'no PIN, password, sign-in or sign-out control in the whole panel', auths.length === 0,
  auths.join(', '))

step(12, 'No Developer Mode, and no sign-in step in the panel text')
const bodyText = await p.locator('body').innerText()
const panelWords = await p.locator('.dev-panel').innerText()
ok(12, 'no "Developer Mode" wording', !/developer mode/i.test(bodyText))
ok(12, 'no mode toggle', (await p.locator('.dev-toggle').count()) === 0)
ok(12, 'no ribbon', (await p.locator('.dev-ribbon').count()) === 0)
ok(12, 'the panel never asks for a sign-in',
  !/sign in|signed in|password/i.test(panelWords),
  (panelWords.match(/.{0,30}(sign|signed) in.{0,30}/i) || [''])[0])

await p.keyboard.press('Escape')
await p.waitForTimeout(400)

step(13, 'Student three-dot menu works')
await p.locator('.id-card__menu .ctx-menu__trigger').click()
await p.locator('.ctx-menu__panel').waitFor()
await p.locator('.ctx-menu__item', { hasText: 'Edit student' }).click()
await p.locator('section[aria-label="Student details"]').waitFor()
ok(13, 'the student editor opened', (await p.locator('section[aria-label="Student details"]').count()) === 1)
ok(13, 'with the LinkedIn field', (await p.locator('.dev-label', { hasText: 'LinkedIn URL' }).count()) === 1)
ok(13, 'and the GitHub field', (await p.locator('.dev-label', { hasText: 'GitHub URL' }).count()) === 1)

/*
 * Both URLs are set here so step 15 has something real to click. The fixture student
 * carries neither, and a record without them must keep showing neither icon - which
 * is the other half of the rule and is asserted in the regression suite.
 */
const LI = 'https://www.linkedin.com/in/manual-check'
const GH = 'https://github.com/manual-check'
await p.locator('.dev-panel__body .dev-field')
  .filter({ has: p.locator('.dev-label:text-is("LinkedIn URL")') }).locator('input').fill(LI)
await p.locator('.dev-panel__body .dev-field')
  .filter({ has: p.locator('.dev-label:text-is("GitHub URL")') }).locator('input').fill(GH)
await p.locator('section[aria-label="Student details"] button', { hasText: 'Save' }).first().click()
await p.waitForTimeout(2000)
ok(13, 'the student saved with both URLs',
  (s.stored()?.students || []).some((st) => st.linkedinUrl === LI && st.githubUrl === GH),
  JSON.stringify((s.stored()?.students || [])[0]?.linkedinUrl))
await shot('13-student-editor.png')

step(14, 'Site three-dot menu works')
await p.keyboard.press('Escape')
await p.locator('.dev-panel').waitFor({ state: 'detached' })
await p.locator('.uni-card__menu .ctx-menu__trigger').click()
await p.locator('.ctx-menu__panel').waitFor()
await p.locator('.ctx-menu__item', { hasText: 'Edit site content' }).click()
await p.locator('section[aria-label="University and laboratory text"]').waitFor()
ok(14, 'the site editor opened',
  (await p.locator('section[aria-label="University and laboratory text"]').count()) === 1)
ok(14, 'with the security section still present',
  (await p.locator('section[aria-label="Editing security"]').count()) === 1)
await shot('14-site-editor.png')

step(15, 'LinkedIn / GitHub icons work')
await p.keyboard.press('Escape')
await p.locator('.dev-panel').waitFor({ state: 'detached' })
await p.reload({ waitUntil: 'networkidle' })
await p.locator('.id-card').waitFor()
const socials = await p.evaluate(() =>
  [...document.querySelectorAll('.id-card__social a')].map((a) => ({
    href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'),
  })))
ok(15, 'both icons exist on the card', socials.length === 2, JSON.stringify(socials))
ok(15, 'the LinkedIn link points at the stored URL',
  socials.some((a) => a.href.includes('linkedin.com/in/manual-check')))
ok(15, 'the GitHub link points at the stored URL',
  socials.some((a) => a.href.includes('github.com/manual-check')))
ok(15, 'both open in a new tab', socials.length === 2 && socials.every((a) => a.target === '_blank'))
ok(15, 'both are rel=noopener noreferrer',
  socials.length === 2 && socials.every((a) => a.rel.includes('noopener') && a.rel.includes('noreferrer')))
ok(15, 'no icon for a URL that does not exist',
  (await p.locator('.id-card__social .link-field__icon--mastodon').count()) === 0)
await shot('15-social-links.png')

if (s.escapes().length) failed += s.escapes().length

console.log('')
console.log(`ESCAPES: [${s.escapes().join(', ')}]`)
await ctx.close()
await b.close()

console.log('\n==========================================================')
console.log(`${15 - failed}/15 checks passed, ${failed} problem(s)`)
if (failedNames.length) failedNames.forEach((f) => console.log(`  - ${f}`))
process.exit(failed ? 1 : 0)

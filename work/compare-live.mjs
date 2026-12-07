import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const LIVE = 'https://mbu-data-science-laboratory.vercel.app'
const OUT = 'C:/Users/My Pc/AppData/Local/Temp/opencode/live-compare'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })

try {
  const response = await page.goto(LIVE, { waitUntil: 'networkidle', timeout: 90_000 })
  console.log('home status:', response?.status())
  console.log('title:', await page.title())

  const home = await page.evaluate(() => {
    const nav = [...document.querySelectorAll('header nav a')].map((a) => a.textContent.trim())
    const body = document.body.innerText
    return {
      nav,
      hasFiveItemNav:
        nav.includes('Subjects') &&
        nav.includes('Hackathon') &&
        nav.includes('Projects') &&
        nav.includes('Skill Learn') &&
        nav.includes('Careers'),
      hasHeaderCard: Boolean(document.querySelector('.uni-card')),
      hasFooter: Boolean(document.querySelector('.site-footer')),
      subjectCodeOccurrences: (body.match(/SUBJECT\s*CODE/gi) || []).length,
      headerCardText: document.querySelector('.uni-card')?.innerText || '',
      footerText: document.querySelector('.site-footer')?.innerText || '',
      cardMenu: document.querySelectorAll('.uni-card .ctx-menu').length,
      footerMenu: document.querySelectorAll('.site-footer .ctx-menu').length,
      bodyStart: body.slice(0, 400),
    }
  })
  console.log(JSON.stringify(home, null, 2))

  await page.screenshot({ path: `${OUT}/live-home-1440.png`, fullPage: true })

  const devResponse = await page.goto(`${LIVE}/developer`, { waitUntil: 'networkidle', timeout: 90_000 })
  const dev = await page.evaluate(() => ({
    heading: document.querySelector('main h1')?.textContent?.trim() || '',
    bodyStart: document.body.innerText.slice(0, 600),
    passwordFields: document.querySelectorAll('input[type="password"]').length,
    pinFields: document.querySelectorAll('#dev-access-pin, input[autocomplete="one-time-code"]').length,
    hasUnlock: /unlock developer mode/i.test(document.body.innerText),
    tabs: [...document.querySelectorAll('.admin-tab, [role="tab"]')].map((el) => el.textContent.trim()),
  }))
  console.log('developer status:', devResponse?.status())
  console.log(JSON.stringify(dev, null, 2))
  await page.screenshot({ path: `${OUT}/live-developer-1440.png`, fullPage: true })
} catch (error) {
  console.error('LIVE CHECK FAILED:', error.message)
  process.exitCode = 1
} finally {
  await browser.close()
}

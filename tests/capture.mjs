import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
const dir = process.env.QA_DIR || 'test-results'
await mkdir(dir, { recursive: true })
const [width = 1440, height = 900, lang = 'en', views = 'practice', full = '0'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: process.env.LT_BROWSER || 'msedge', headless: true })
try {
  const ctx = await browser.newContext({
    viewport: { width: +width, height: +height },
    offline: true,
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300))
  })
  page.on('pageerror', (err) => console.log(err.message.slice(0, 350)))
  await page.goto(pathToFileURL(resolve('dist/index.html')).href + '?lang=' + lang)
  await page.locator('[data-page=draft]').waitFor({ timeout: 6000 })
  await page.evaluate(() => document.fonts.ready)
  for (const view of views.split(',')) {
    if(view==='practice')await page.getByTestId('practice').waitFor()
    else if(view==='denied')await page.getByTestId('take-swain').click()
    else if(view==='solution')await page.getByTestId('try-pair').click()
    else if(view==='matchups'){await page.locator('[data-page=scout]').click();await page.getByTestId('matchups').click()}
    else if(view==='latest')await page.getByTestId('latest').click()
    else await page.locator('[data-page=' + view + ']').click()
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    console.log(
      view,
      width,
      lang,
      await page.evaluate(() => [
        document.body.scrollWidth,
        document.body.scrollHeight,
        [...document.querySelectorAll('img')].filter((i) => i.complete && !i.naturalWidth).length,
        [...document.querySelectorAll('button, .sectionHead, .pageTitle, .wing, .turnHead, .sortRow')]
          .filter((x) => x.clientWidth && x.scrollWidth > x.clientWidth + 4)
          .slice(0, 9)
          .map((x) => x.className + ':' + x.textContent.slice(0, 20)),
      ]),
    )
    const file = join(dir, view + '-' + lang + width)
    await page.screenshot({ path: file + '.png', fullPage: full === '1', animations: 'disabled' })
    if (view === 'brief')
      await page.pdf({ path: file + '.pdf', printBackground: true, preferCSSPageSize: true })
  }
} finally {
  await browser.close()
}

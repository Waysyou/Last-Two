import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const localRequire = createRequire(import.meta.url)
const output = process.env.QA_DIR || 'test-results'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: process.env.LT_BROWSER || 'msedge', headless: true })
try {
  // CSP bypass is scoped exclusively to injecting the local axe analysis script in this test context.
  const ctx = await browser.newContext({
    offline: true,
    viewport: { width: 1366, height: 800 },
    bypassCSP: true,
  })
  await ctx.addInitScript({ path: localRequire.resolve('axe-core/axe.min.js') })
  const page = await ctx.newPage()
  const report = {}
  await page.goto(pathToFileURL(resolve('dist/index.html')).href + '?lang=en')
  await page.evaluate(() => document.fonts.ready)
  for (const step of [
    'practice','denied','solution','draft','stage',
    'lab',
    'series',
    'scout','matchups','latest','position','model','sources',
    'brief',
    'new',
    'archives',
    'library',
    'help',
    'book',
    'impact',
  ]) {
    if(step==='practice')await page.getByTestId('practice').waitFor()
    else if(step==='denied')await page.getByTestId('take-swain').click()
    else if(step==='solution')await page.getByTestId('try-pair').click()
    else if(step==='latest'||step==='matchups')await page.getByTestId(step).click()
    else if(step==='stage')await page.getByTestId('estimate').click()
    else if(step==='position')await page.getByTestId('match-a').click()
    else if(step==='model'){
     await page.locator('[data-page=draft]').click()
     await page.getByRole('button',{name:'Reveal all'}).click()
     await page.getByTestId('outcome').click()
    }else if(step==='sources'){
      await page.locator('[data-step="12"]').click()
      await page.locator('.footer button').click()
    }else if (step === 'impact') await page.getByTestId('drill-cases').click()
    else if (step === 'book') {
      await page.locator('[data-page=lab]').click()
      await page.getByRole('button', { name: 'Edit pairs' }).click()
    } else if (step === 'new') await page.getByTestId('new').click()
    else if (step === 'archives') await page.getByTestId('archive').click()
    else if (step === 'library') await page.getByRole('button', { name: 'Library' }).click()
    else if (step === 'help') await page.getByRole('button', { name: 'Help' }).click()
    else await page.locator('[data-page=' + step + ']').click()
    await page.evaluate(() => document.fonts.ready)
    report[step] = await page.evaluate(async () => {
      const a = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
      return a.violations.map((v) => [v.id, v.impact, v.nodes.map((n) => [n.target, n.failureSummary])])
    })
    console.log(
      step,
      JSON.stringify(report[step].map(([id, impact, nodes]) => [id, impact, nodes.length, nodes[0][0]])),
    )
    if (await page.locator('dialog').count()) await page.keyboard.press('Escape')
  }
  await writeFile(join(output, 'accessibility.json'), JSON.stringify(report, null, 2))
  if (Object.values(report).some((list) => list.length > 0)) process.exitCode = 1
} finally {
  await browser.close()
}

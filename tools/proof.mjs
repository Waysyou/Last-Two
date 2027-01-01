/** Export the working app's own screenshots and A4 pages. Nothing is rendered from a mock. */
import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const out = resolve(process.env.QA_DIR || 'test-results', 'proof')
const url = pathToFileURL(resolve('release/Last-Two.html')).href
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: process.env.LT_BROWSER || 'msedge', headless: true })
const errors = []
try {
  for (const lang of ['en', 'zh']) {
    const zh = lang === 'zh'
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      locale: zh ? 'zh-CN' : 'en-US',
      offline: true,
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected network request')
    })
    const loc = (s) => page.locator(s)
    const go = async (tab) => {
      await loc('[data-page=' + tab + ']').click()
      await page.evaluate(() => document.fonts.ready)
    }
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('lasttwo:1')).s)
    async function snap(name) {
      await page.mouse.move(4, 4)
      await loc('[role="status"]').waitFor({ state: 'hidden' })
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: join(out, name + '-' + lang + '.png'), animations: 'disabled' })
    }
    await page.goto(url + '?lang=' + lang)
    await page.getByTestId('practice').waitFor()
    await snap('practice')
    await page.getByTestId('take-swain').click()
    await page.getByTestId('try-pair').click()
    await snap('solution')
    await go('draft')
    await loc('[data-step="12"].now').waitFor()
    await snap('draft')
    await go('lab')
    await snap('lab')
    await page.getByTestId('drill-cases').click()
    await loc('[data-gain="Poppy-Trundle"]').click()
    await snap('comparison')
    for (const [width, height] of [
      [1360, 740],
      [1280, 720],
      [1440, 850],
    ]) {
      await page.setViewportSize({ width, height })
      assert(
        await loc('dialog').evaluate((d) => d.scrollHeight <= d.clientHeight + 1),
        'comparison below fold at ' + width + 'x' + height,
      )
    }
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      assert(await loc('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
      if (width === 390) await snap('comparison-phone')
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.keyboard.press('Escape')
    await go('scout')
    await snap('scout')
    await page.getByTestId('matchups').click()
    await page.getByTestId('latest').click()
    await snap('matchups')
    await go('draft')
    await loc('[aria-label="'+(zh?'揭晓全部':'Reveal all')+'"]').click()
    await page.getByTestId('outcome').click()
    await snap('model')
    await page.keyboard.press('Escape')
    await loc('[data-step="12"]').click()
    await go('series')
    await snap('series')
    for (const f of ['04-reserve-g5', '03-sejuani-g4', '02-vi-lissandra', '01-c9-g5']) {
      const path = resolve('samples', f + '.json')
      await loc('.headTools .btn').first().click()
      const [picker] = await Promise.all([
        page.waitForEvent('filechooser'),
        page
          .getByRole('dialog')
          .getByRole('button', { name: zh ? '导入 JSON' : 'Import JSON', exact: true })
          .click(),
      ])
      await picker.setFiles(path)
      await loc('dialog').waitFor({ state: 'hidden' })
      await page.waitForFunction(
        (title) => JSON.parse(localStorage.getItem('lasttwo:1')).s.title === title,
        JSON.parse(await readFile(path, 'utf8')).series.title,
      )
      assert.deepEqual(await state(), JSON.parse(await readFile(path, 'utf8')).series)
      if (f.startsWith('04')) {
        await go('series')
        await snap('five-games')
      } else {
        await go('lab')
        const actual = await loc('.metric.safe strong').textContent()
        assert.equal(
          actual.replace(/\s/g, ''),
          f.startsWith('03') ? '1/15' : f.startsWith('02') ? '13/21' : '5/21',
        )
        if (f.startsWith('02')) {
          await loc('[data-ban="Poppy-Trundle"]').click()
          await loc('.choice.steal')
            .filter({ hasText: zh ? '斯维因' : 'Swain' })
            .click()
          await snap('answer')
        }
      }
    }
    await go('brief')
    const note = zh
      ? '若对手禁用波比和特朗德尔，再抢斯维因，试练蔚和丽桑卓。第四局先保留瑟庄妮，复盘时对照孙悟空分支。'
      : 'If they ban Poppy and Trundle and deny Swain, test Vi + Lissandra. Keep Sejuani for G5. Review the Wukong substitution after practice.'
    await loc('textarea').fill(note)
    const [md] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Markdown' }).click(),
    ])
    await md.saveAs(join(out, 'Coach-' + lang + '.md'))
    const plain = await readFile(join(out, 'Coach-' + lang + '.md'), 'utf8')
    assert(plain.includes(note))
    assert(plain.includes(zh ? '新增保底' : 'Newly covered'))
    await page.evaluate(() => document.fonts.ready)
    await page.pdf({
      path: join(out, 'Coach-' + lang + '.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
    })
    console.log(lang + ' · imported all four files and exported PDF, Markdown and screenshots')
    await ctx.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

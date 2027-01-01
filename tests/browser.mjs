/** End-to-end tests drive the production file through the same controls as a coach. */
import { chromium } from 'playwright'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const folder = resolve(process.env.QA_DIR || 'test-results')
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({ channel: process.env.LT_BROWSER || 'msedge', headless: true })
const url = process.env.LT_URL || pathToFileURL(resolve('dist/index.html')).href
const errors = [],
  checks = []
function ok(s) {
  checks.push(s)
  console.log('PASS ' + s)
}
let page
const el = (s) => page.locator(s)
const id = (s) => page.getByTestId(s)
const btn = (name, root = page) => root.getByRole('button', { name, exact: true })
const modal = () => page.getByRole('dialog')
const go = async (name) => {
  await el('[data-page=' + name + ']').click()
}
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('lasttwo:1')).s)
const sanitise = (t) => t.replace(/\s+/g, ' ').trim()
async function ready() {
  await el('[data-page=draft]').waitFor()
  await page.evaluate(() => document.fonts.ready)
}
async function newPage(width = 1440, height = 900, language = 'en') {
  const ctx = await browser.newContext({
    viewport: { width, height },
    locale: language === 'zh' ? 'zh-CN' : 'en-US',
    offline: url.startsWith('file:'),
    reducedMotion: 'reduce',
    acceptDownloads: true,
  })
  page = await ctx.newPage()
  page.setDefaultTimeout(5000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (x) => {
    if (x.type() === 'error') errors.push(x.text().slice(0, 230))
  })
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(new URL(url).origin))
      errors.push('Network dependency ' + r.url().slice(0, 75))
  })
  await page.goto(url + '?lang=' + language)
  await ready()
  return ctx
}
async function checkMetric(a, b, c) {
  const values = await el('.metric strong').allTextContents()
  assert.deepEqual(
    values.map(sanitise),
    [a, b, c].map((x) => x + ' / 21'),
  )
}
async function reset() {
  await el('.headTools .btn').first().click()
  await modal().locator('.listBtn').first().click()
  await el('[data-step="12"].now').waitFor()
}
async function capture(file) {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(folder, file + '.png'), animations: 'disabled' })
}
async function start(format, teamA = 'C9', teamB = 'FLY') {
  await id('new').click()
  const fields = modal().locator('input')
  await fields.nth(0).fill(teamA)
  await fields.nth(1).fill(teamB)
  await btn('BO' + format, modal()).click()
  await modal().locator('.primary.full').click()
  await el('[data-step="0"].now').waitFor()
}
async function downloadFrom(action, filename) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()])
  const path = join(folder, filename)
  await file.saveAs(path)
  return path
}
async function importFrom(path) {
  await el('.headTools .btn').first().click()
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), btn('Import JSON', modal()).click()])
  await picker.setFiles(path)
  await modal().waitFor({ state: 'hidden' })
}
async function notesAndRoundTrip() {
  const text = 'Game 5: hold two jungle options.\n备选组合 • <example> & "Q"'
  await go('brief')
  await el('.paper textarea').fill(text)
  await page.reload()
  await ready()
  await go('brief')
  assert.equal(await el('textarea').inputValue(), text)
  const md = await downloadFrom(() => btn('Markdown').click(), 'coach.md')
  assert.match(await readFile(md, 'utf8'), /Game 5: hold/)
  await page.pdf({ path: join(folder, 'proof-en.pdf'), preferCSSPageSize: true, printBackground: true })
  await el('.headTools .btn').first().click()
  const json = await downloadFrom(() => btn('Export plan', modal()).click(), 'coach.json')
  const obj = JSON.parse(await readFile(json, 'utf8'))
  assert.equal(obj.series.notes, text)
  await page.keyboard.press('Escape')
  await start(3)
  await importFrom(json)
  assert.deepEqual(await state(), obj.series)
  const bad = structuredClone(obj)
  bad.series.games[0].actions[1] = bad.series.games[0].actions[0]
  const invalid = join(folder, 'invalid.json')
  await writeFile(invalid, JSON.stringify(bad))
  await importFrom(invalid)
  assert.deepEqual(await state(), obj.series)
  await el('[role=status]')
    .getByText(/Invalid file/)
    .waitFor()
  ok('Notes, print, Markdown, reload and round-trip JSON. Rejected duplicate leaves branch intact.')
}
async function guidedExample(){
  await id('practice').waitFor()
  assert.equal(await el('.practiceMain .bigPick').count(),2)
  assert.equal(await el('.triCell').count(),21)
  assert.equal(await el('.calmShiftRow .lockTag').count(),2)
  assert.match(await el('.calmShiftRow').first().innerText(),/Neeko[\s\S]*G4/)
  assert.match(await el('.calmShiftRow').nth(2).innerText(),/Aurora[\s\S]*G4/)
  await el('.triCell').first().focus()
  assert.match(await el('.triReadout').innerText(),/Sejuani \+ Swain/)
  await id('full-board').focus()
  assert.match(await el('.triReadout').innerText(),/Outlined cell/)
  // Clicking Top backup before simulating a steal must not fabricate a Swain denial in Lab.
  await el('.summaryStat').nth(2).click()
  await el('.labPage').waitFor()
  assert.equal(await el('.choice.steal[aria-pressed=true]').count(),0)
  // Stale denial on a non-default ban pair must be cleared when opened via triCell.
  await el('[data-ban="Sejuani-Ahri"]').click()
  await el('.choice.steal').first().click()
  assert.equal(await el('.choice.steal[aria-pressed=true]').count(),1)
  await btn('Console overview').click()
  await id('practice').waitFor()
  await el('.triCell[aria-label^="Sejuani + Ahri"]').click()
  await el('.labPage').waitFor()
  assert.equal(await el('.choice.steal[aria-pressed=true]').count(),0)
  await btn('Console overview').click()
  await id('practice').waitFor()
  const start=await state()
  await id('take-swain').click()
  assert.match(await el('.practiceMain').innerText(),/No prepared pair left/)
  await id('try-pair').click()
  assert.match(await el('.practiceMain').innerText(),/Lissandra/)
  assert.match(await el('.caseNumber').innerText(),/13/)
  await id('compare-pair').click()
  assert.match(await el('.caseNumber').innerText(),/7/)
  await id('compare-pair').click()
  assert.deepEqual(await state(),start)
  await id('keep-pair').click()
  await checkMetric(21,13,0)
  assert.equal(await el('[data-ban="Poppy-Trundle"]').getAttribute('aria-pressed'),'true')
  assert.equal((await state()).games.at(-1).actions.length,12)
  await reset()
  ok('Practice choices change the matrix only on request. Recorded picks remain untouched.')
}
async function comparisons(){
  await go('scout')
  await el('.scoutFilter select').nth(2).selectOption('late')
  await id('matchups').click()
  assert.equal(await el('.sampleCount').count(),1)
  assert.match(await el('.comparisons').innerText(),/2026-05-23/)
  await id('latest').click()
  assert.equal(await el('.sampleCount').count(),2)
  assert.equal(await el('.sampleCount strong').last().innerText(),'360')
  assert.match(await el('.winLine').last().innerText(),/51.9%/)
  await btn('Swap champions').click()
  assert.match(await el('.winLine').last().innerText(),/48.1%/)
  const anchors=await el('.matchLinks a').evaluateAll(xs=>xs.map(x=>x.href))
  assert(anchors.some(x=>x.includes('target_champion=lissandra')))
  assert(anchors.every(x=>/https:\/\/(esports\.)?op\.gg\//.test(x)))
  await id('match-a').click()
  await modal().locator('input').first().fill('J4')
  await modal().locator('.miniGrid button').first().click()
  assert.match(await id('match-a').innerText(),/Jarvan/)
  await id('older').click()
  await go('draft')
  await go('scout')
  assert.equal(await el('.scoutFilter select').nth(2).inputValue(),'late')
  await id('matchups').click()
  assert.match(await id('match-a').innerText(),/Jarvan/)
  await btn('Use draft picks').click()
  await modal().locator('.listBtn').first().click()
  await go('lab')
  await btn('Method').click()
  assert.match(await modal().innerText(),/48 previous games.*0 times/)
  await page.keyboard.press('Escape')
  await el('[data-ban="Poppy-Trundle"]').click()
  await el('.choice.steal').filter({hasText:'Swain'}).click()
  await go('series')
  await go('lab')
  assert.match(await el('.choice.steal[aria-pressed=true]').innerText(),/Swain/)
  await reset()
  await go('scout')
  assert.equal(await el('.scoutFilter select').nth(2).inputValue(),'')
  await go('draft')
  ok('Matchups use per-series evidence, separate ranked data, reversible lookups and saved tab choices.')
}

async function practice() {
  await go('lab')
  await checkMetric(19, 5, 2)
  assert.equal(await el('.heatCell').count(), 42)
  assert.equal(await el('.heatCell.broken').count(), 4)
  await id('experienced').click()
  await checkMetric(19, 5, 2)
  assert.match(await el('.quickWin').innerText(), /Ahri/)
  await go('brief')
  assert.match(await el('.paperRow').first().innerText(), /5 → 7/)
  await go('lab')
  await id('experienced').click()
  await el('[data-ban="Poppy-Trundle"]').click()
  await el('.choice.steal').filter({ hasText: 'Swain' }).click()
  await id('drill-cases').click()
  assert.equal(await el('.gainCase').count(), 10)
  await el('[data-gain="Swain-Trundle"]').click()
  assert.match(await el('.gainPreview').innerText(), /Still exposed/)
  await el('[data-gain="Poppy-Trundle"]').click()
  assert.match(await el('.gainPreview').innerText(), /any single denial/)
  await id('drill-rehearse').click()
  await checkMetric(21, 13, 0)
  assert.match(await el('.choice.steal[aria-pressed=true]').innerText(), /Swain/)
  assert.equal(await el('.replyList .pairView').count(), 1)
  await el('.choice.steal[aria-pressed=true]').click()
  assert.equal(await el('[data-ban="Poppy-Trundle"]').getAttribute('aria-pressed'), 'true')
  await el('.lowerLab .lineItem .icon').last().click()
  await checkMetric(19, 5, 2)
  await el('[data-ban="Poppy-Trundle"]').click()
  assert.match(await el('.responseBanner').innerText(), /Exposed/)
  await el('.decision .choice.steal').first().click()
  assert.equal(await el('.replyList .pairView').count(), 0)
  await id('add-best').click()
  assert.equal(await el('.replyList .pairView').count(), 1)
  assert.match(await el('.replyList').innerText(), /Lissandra/)
  await el('.lowerLab .lineItem .icon').last().click()
  await el('.testTabs button').first().click()
  await id('add-best').click()
  await checkMetric(21, 13, 0)
  assert.match(await el('.replyBody').innerText(), /Lissandra/)
  await el('.lowerLab .lineItem .icon').last().click()
  await checkMetric(19, 5, 2)
  await btn('Second').click()
  await checkMetric(19, 6, 2)
  await el('.testTabs button').nth(1).click()
  await el('.choice.good').first().click()
  await el('.choice.steal').first().click()
  assert((await el('.replyList .pairView').count()) >= 1)
  await btn('2', el('.labControls')).click()
  assert.equal((await state()).study.denials, 2)
  await btn('First').click()
  await checkMetric(19, 5, 2)
  await btn('Edit pairs').click()
  await btn('Add a custom pair', modal()).click()
  await modal().locator('.miniGrid button').first().click()
  await modal().locator('.miniGrid button').first().click()
  await btn('Apply playbook', modal()).click()
  assert.equal((await state()).book.pairs.length, 7)
  await btn('Edit pairs').click()
  await btn('Generate & replace').click()
  await btn('Apply playbook').click()
  assert((await state()).book.pairs.length <= 6)
  await reset()
  await go('lab')
  await el('[data-ban="Swain-Trundle"]').click()
  await el('.sendBan').click()
  for (let i = 0; i < 2; i++) await modal().locator('.miniGrid button').first().click()
  await id('play-branch').click()
  const b = await state()
  assert.equal(b.games[4].actions.length, 16)
  assert.deepEqual(
    b.games[4].actions.filter((_, i) => i === 12 || i === 14),
    ['Swain', 'Trundle'],
  )
  assert.equal(await id('follow').count(), 0)
  ok('Last Two matrix, threats, denial budgets, both priorities, custom and generated pairs, turn-17 branch.')
}
async function showModel() {
  assert.equal(await id('outcome').count(),0)
  await btn('Reveal all').click()
  await id('outcome').click()
  await modal().locator('.estimate').waitFor()
  assert.match(await modal().innerText(),/9,607/)
  const fifth=(await state()).games.length===5
  assert.equal((await modal().innerText()).includes('31 of 59'),fifth)
  await page.keyboard.press('Escape')
}
async function seriesPlanning() {
  await reset()
  await go('series')
  await el('[data-slot="3-0-jng"]').click()
  await id('swap').click()
  await el('[data-option="Sejuani"]').click()
  assert.match(await el('.swapMetrics').innerText(), /3 → 2/)
  await id('swap-commit').click()
  assert((await state()).games[3].actions.includes('Sejuani'))
  assert.equal((await state()).games[4].actions.length, 12)
  assert.equal(await id('follow').count(), 0)
  await reset()
  await el('.gamebar button').first().click()
  await showModel()
  await id('continue-tape').click()
  assert.equal((await state()).games.length, 2)
  await id('follow').click()
  ok('Matched counterfactual, recorded result and next-game priority carried forward.')
  await reset()
  await el('.gamebar button').first().click()
  assert.equal((await state()).games.length, 1)
  await showModel()
  await btn('Record result & continue').click()
  await btn('Cloud9', modal().locator('.seg').first()).click()
  await btn('Start next game', modal()).click()
  assert.equal((await state()).games.length, 2)
  await go('series')
  await btn('Reserve a final pair').click()
  await modal().locator('.listBtn').first().click()
  let s = await state()
  assert.equal(s.plans[4][0][1].id, 'Sejuani')
  assert(s.plans[4][0][2].fixed)
  await id('fill').click()
  s = await state()
  assert.equal(s.plans[4][0][1].id, 'Sejuani')
  assert.equal(await el('.conflicts').count(), 0)
  await el('[data-slot="4-0-jng"]').click()
  await modal().locator('input').fill('lee')
  await modal().locator('.miniGrid button').first().click()
  await id('reserve').click()
  await id('fix').first().click()
  assert.equal(await el('.conflicts').count(), 0)
  assert.notEqual((await state()).plans[4][0][1].id, 'LeeSin')
  await btn('Clear suggestions').click()
  await btn('Only past role picks').click()
  await id('fill').click()
  assert.equal(await el('.conflicts').count(), 0)
  await el('.planBlock .seg button').last().click()
  assert.equal(await el('[data-slot="4-1-jng"]').count(), 1)
  ok('G1 fork, final-game pair, 50-slot planning, team pool, deliberate prior pick conflict and repair.')
}
async function realDraft() {
  assert.deepEqual(await el('.wing h2').allTextContents(), ['Cloud9', 'FlyQuest'])
  assert.equal(await el('.timeStep').count(), 20)
  const search = el('.filterLine input')
  for (const [q, id] of Object.entries({
    'j 4': 'JarvanIV',
    ＭＦ: 'MissFortune',
    tf: 'TwistedFate',
    猪妹: 'Sejuani',
    asol: 'AurelionSol',
    LB: 'Leblanc',
    미포: 'MissFortune',
    vn: 'Vayne',
  })) {
    await search.fill(q)
    assert.equal(await el('.champTile').first().getAttribute('data-champion'), id, q)
  }
  await search.fill('J4')
  assert.match(await el('.champTile').first().innerText(), /G2/)
  await el('.champTile').first().click()
  assert.match(await modal().innerText(), /Locked in G2/)
  await page.keyboard.press('Escape')
  await id('estimate').click()
  const range=modal().locator('.timeSlider')
  assert.equal(await range.getAttribute('max'),'12')
  await range.press('Home')
  assert.match(await modal().innerText(),/Before the draft/)
  await page.keyboard.press('Escape')
  await search.fill('Sej')
  await search.press('Enter')
  assert(await id('commit').isEnabled())
  await id('estimate').click()
  assert.equal(await range.getAttribute('max'),'13')
  assert.match(await modal().innerText(),/Preview .*Sejuani/)
  await page.keyboard.press('Escape')
  assert.equal((await state()).games[4].actions.length,12)
  await el('.chosen .tiny').last().click()
  await search.press('Enter')
  assert.equal((await state()).games[4].actions.at(-1), 'Sejuani')
  await btn('Undo').click()
  await btn('Redo').click()
  await btn('Undo').click()
  await id('follow').click()
  assert.equal((await state()).games[4].actions.at(-1), 'Poppy')
  await el('[data-step="12"]').click()
  await el('.pinLane').first().click()
  await modal().locator('.listBtn').nth(0).click()
  assert.equal((await state()).games[4].pins.Gnar, 'top')
  await showModel()
  await el('.endDraft').waitFor()
  const g = (await state()).games[4]
  assert.deepEqual(g.actions.slice(16), ['DrMundo', 'Sejuani', 'Swain', 'Azir'])
  assert.match(await el('.endDraft').innerText(), /Cloud9/)
  await btn('Record result & continue').click()
  await btn('Cloud9', modal().locator('.seg').first()).click()
  await btn('Finish series', modal()).click()
  assert.match(await el('.paperTop').innerText(), /3 – 2/)
  await go('draft')
  await el('[data-step="18"]').click()
  assert.equal((await state()).games[4].actions.length, 18)
  assert.equal((await state()).games[4].result, null)
  ok('Multilingual aliases, excluded locks, keyboard confirmation, rewind, role pin, C9 close and G5 branch.')
}
async function scouting() {
  await reset()
  await go('scout')
  assert.equal(await el('.macroStat b').first().textContent(), '48')
  await el('[data-change=Neeko]').click()
  assert.match(await modal().innerText(), /1\s*\/\s*30\s*→\s*3\s*\/\s*7/)
  await page.keyboard.press('Escape')
  await el('.shiftPanel select').selectOption('late')
  await el('.scoutFilter select').nth(2).selectOption('late')
  assert.equal(await el('.macroStat b').first().textContent(), '14')
  await el('.scoutFilter select').nth(5).selectOption('5')
  assert.equal(await el('.macroStat b').first().textContent(), '5')
  await el('.statRow .pickMeter').first().click()
  await modal().locator('.sampleRow').first().click()
  assert.notEqual((await state()).games.at(-1).ref, 'LOLTMNT02_411078')
  await id('archive').click()
  assert.equal(await modal().locator('.archiveCards button').count(), 3)
  await modal().locator('select').last().selectOption('0')
  await modal().locator('.archiveCards button').first().click()
  assert.equal((await state()).games[4].actions.length, 0)
  await id('follow').click()
  assert.equal((await state()).games[4].actions.length, 1)
  ok('Pre-series 48-game sample, paired shift plot, G3–5 and recent filters, source game and quick replay.')
}
async function simulate(cap) {
  await start(cap)
  assert.deepEqual((await state()).teams, ['Cloud9', 'FlyQuest'])
  const locks = new Set()
  for (let game = 0; game < cap; game++) {
    const gameLocks = await el('.showUsed').count()
    assert(gameLocks)
    const prev = (await state()).games.at(-1)
    assert.equal(prev.actions.length, 0)
    const available = await el('[data-champion]').evaluateAll((nodes) => nodes.map((x) => x.dataset.champion))
    assert.equal(available.length, 173 - 10 * game)
    for (const x of locks) assert(!available.includes(x))
    for (let i = 0; i < 20; i++) {
      await el('[data-step="' + i + '"].now').waitFor()
      await el('.champTile:not(.unavailable)').first().click()
      await id('commit').click()
    }
    await el('.endDraft').waitFor()
    const actions = (await state()).games[game].actions
    assert.equal(new Set(actions).size, 20)
    actions.forEach((x, i) => {
      assert(!locks.has(x))
      if ((i >= 6 && i < 12) || i >= 16) locks.add(x)
    })
    assert.equal(locks.size, (game + 1) * 10)
    await btn('Record result & continue').click()
    await modal()
      .locator('.seg')
      .first()
      .getByRole('button')
      .nth(game % 2)
      .click()
    await modal().locator('.primary.full').click()
  }
  await el('.paper').waitFor()
  assert.equal((await state()).games.length, cap)
  assert((await state()).games.every((g) => g.result !== null))
  ok(
    'BO' +
      cap +
      ' played to deciding game with ' +
      cap * 20 +
      ' manual actions and ' +
      locks.size +
      ' distinct picks.',
  )
}
async function layouts() {
  for (const [w, h, l] of [
    [1440, 900, 'zh'],
    [1280, 720, 'en'],
    [1024, 768, 'zh'],
    [768, 1024, 'en'],
    [390, 844, 'zh'],
    [360, 800, 'en'],
  ]) {
    const ctx = await newPage(w, h, l)
    for (const name of ['practice','denied','solution','draft', 'lab', 'series', 'scout','matchups','recent', 'brief']) {
      if(name==='practice')await id('practice').waitFor()
      else if(name==='denied')await id('take-swain').click()
      else if(name==='solution')await id('try-pair').click()
      else if(name==='matchups')await id('matchups').click()
      else if(name==='recent')await id('latest').click()
      else await go(name)
      await page.evaluate(() => document.fonts.ready)
      const metrics = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        missing: [...document.images].filter((img) => img.complete && !img.naturalWidth).length,
        clip: [
          ...document.querySelectorAll(
            '.nav button,.planBlock .seg span,.labControls .seg span,.scout .seg span,.pageTitle h1,.stripTitle,.turnText,.sectionHead,.quickWin,.gamebar,.headTools',
          ),
        ]
          .filter((node) => node.clientWidth && node.scrollWidth - node.clientWidth > 2)
          .map((node) => node.textContent.slice(0, 22)),
      }))
      assert.equal(metrics.width, w, name + ' page overflow ' + w)
      assert.equal(metrics.missing, 0)
      assert.deepEqual(metrics.clip, [], name + ' ' + w + ' clipped controls ' + metrics.clip)
      if (w === 1440 || w === 1280) await capture(name + '-' + l + '-' + w)
      if (w === 1440 && name === 'brief')
        await page.pdf({ path: join(folder, 'proof-zh.pdf'), preferCSSPageSize: true, printBackground: true })
    }
    await el('.language').click()
    assert.equal(await page.locator('html').getAttribute('lang'), l === 'zh' ? 'en' : 'zh-CN')
    await ctx.close()
  }
  ok('60 layouts, two languages, portrait loading and print previews.')
}
try {
  if (!process.env.ONLY_LAYOUTS) {
    const ctx = await newPage()
    await guidedExample()
    await comparisons()
    await realDraft()
    await reset()
    await practice()
    await seriesPlanning()
    await scouting()
    await reset()
    await notesAndRoundTrip()
    await simulate(3)
    await simulate(5)
    await ctx.close()
  }
  if (!process.env.ONLY_FLOWS) await layouts()
  assert.deepEqual(errors, [])
  await writeFile(
    join(folder, 'browser-report.json'),
    JSON.stringify({ browser: browser.version(), offline: url.startsWith('file:'), checks, errors }, null, 2),
  )
  console.log('PASS without page errors or outside requests')
} catch (e) {
  if (page && !page.isClosed()) {
    console.log(
      'Remaining dialog:',
      await el('dialog')
        .allTextContents()
        .then((v) => v.join().slice(0, 120)),
    )
    await capture('browser-failed')
  }
  if (errors.length) console.log(errors.slice(0, 5))
  throw e
} finally {
  await browser.close()
}

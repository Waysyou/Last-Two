/** Capture the real offline app. The only overlay is a cursor for headless capture. */
import { chromium } from 'playwright'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

const folder = resolve(process.env.QA_DIR || 'test-results', 'film')
const run = process.env.LT_RECORD || 'dry'
const dry = run === 'dry'
const dest = join(folder, run)
await mkdir(dest, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.LT_BROWSER || 'msedge',
  headless: true,
  args: dry ? [] : ['--force-device-scale-factor=1.3'],
})
const ctx = await browser.newContext({
  viewport: { width: 1360, height: 740 },
  deviceScaleFactor: dry ? 1 : 1.3,
  locale: 'en-US',
  offline: true,
  reducedMotion: 'reduce',
})
const page = await ctx.newPage()
const loc = (s) => (typeof s === 'string' ? page.locator(s) : s)
const btn = (name) => page.getByRole('button', { name, exact: true })
const nav = (name) => '[data-page="' + name + '"]'
const id = (name) => '[data-testid="' + name + '"]'
const errors = [],
  frames = [],
  log = [],
  writes = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(5000)
const cd = await ctx.newCDPSession(page)
let start = 0,
  position = { x: 810, y: 141 }
function elapsed() {
  return (Date.now() - start) / 1000
}
async function at(time) {
  if (dry) return
  const duration = time - elapsed()
  if (duration > 0.001) await delay(duration * 1000)
}
async function move(time, obj, click = false, duration = 0.64, fx = 0.5, fy = 0.5) {
  await at(time - duration)
  const target = loc(obj)
  if (!(await target.isVisible())) await target.waitFor()
  if (dry) await target.scrollIntoViewIfNeeded()
  let box = await target.boundingBox()
  if (!box) throw Error('Missing element at ' + time)
  if (box.y + box.height / 2 > 737 || box.y < 0) {
    await target.evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' }))
    box = await target.boundingBox()
  }
  const x = box.x + box.width * fx,
    y = box.y + box.height * fy
  const orig = { ...position },
    init = elapsed()
  let k = 0
  do {
    const u = dry ? 1 : Math.max(0.01, Math.min(1, (elapsed() - init) / Math.max(0.01, time - init)))
    const z = u * u * (3 - 2 * u)
    position = { x: orig.x + (x - orig.x) * z, y: orig.y + (y - orig.y) * z }
    await page.mouse.move(position.x, position.y)
    if (u >= 1) break
    await delay(12)
  } while (++k < 100)
  if (click) {
    await target.click({ timeout: 3200, position: { x: box.width * fx, y: box.height * fy } })
    log.push([
      time,
      Math.round(elapsed() * 1000) / 1000,
      (typeof obj === 'string' ? obj : obj.toString()).slice(0, 120),
    ])
  }
}
const click = (time, obj, d, fx, fy) => move(time, obj, true, d, fx, fy)
async function scroll(time, selector, offset = 125) {
  await at(time)
  await loc(selector)
    .first()
    .evaluate(
      (x, v) =>
        window.scrollTo({
          top: Math.max(0, x.getBoundingClientRect().top + scrollY - v[0]),
          behavior: v[1] ? 'instant' : 'smooth',
        }),
      [offset, dry],
    )
}
async function escape(time) {
  await at(time)
  await page.keyboard.press('Escape')
}
async function capture(name) {
  if (!dry) return
  await page.screenshot({ path: join(dest, name + '.png') })
}
try {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href + '?lang=en')
  await page.waitForSelector('[data-testid="practice"]')
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(({ x, y }) => {
    const marker = document.createElement('div')
    marker.setAttribute('aria-hidden', 'true')
    const cursor = marker.attachShadow({ mode: 'closed' })
    cursor.innerHTML =
      '<style>:host{display:block;position:fixed;width:24px;height:30px;z-index:99999;pointer-events:none;filter:drop-shadow(0 2px 2px #0008)}svg{position:absolute;left:-4px;top:-3px}i{position:absolute;left:-13px;top:-13px;display:block;width:24px;height:24px;border-radius:50%;border:2px solid #6adbb9;opacity:0}</style><i></i><svg width="23" height="27" viewBox="0 0 24 28"><path fill="white" stroke="#111" stroke-width="1.4" stroke-linejoin="round" d="M4 3L5 23l5-6 4 9 4-2-4-9 8-1Z"/></svg>'
    document.body.append(marker)
    const move = ({ clientX, clientY }) => {
      marker.style.left = clientX + 'px'
      marker.style.top = clientY + 'px'
    }
    move({ clientX: x, clientY: y })
    document.addEventListener('pointermove', move, true)
    document.addEventListener(
      'pointerdown',
      (e) => {
        move(e)
        cursor.querySelector('i').animate(
          [
            { transform: 'scale(.5)', opacity: 1 },
            { transform: 'scale(1.7)', opacity: 0 },
          ],
          { duration: 420, easing: 'ease-out' },
        )
      },
      true,
    )
    // A native modal occupies the top layer. Keep the cursor visible in that layer.
    new MutationObserver(() => {
      const layer = document.querySelector('dialog[open]') || document.body
      if (marker.parentNode !== layer) layer.append(marker)
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] })
  }, position)
  await page.mouse.move(position.x, position.y)
  if (!dry) {
    const found = await stat(join(dest, 'timing.json')).catch(() => null)
    if (found) throw Error('Choose a new LT_RECORD directory')
    cd.on('Page.screencastFrame', (event) => {
      void cd.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {})
      const file = 'frame-' + String(frames.length).padStart(6, '0') + '.jpg'
      const time = event.metadata.timestamp ? event.metadata.timestamp - start / 1000 : elapsed()
      frames.push({ file, time })
      writes.push(writeFile(join(dest, file), Buffer.from(event.data, 'base64')))
    })
    start = Date.now()
    await cd.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 98,
      maxWidth: 1972,
      maxHeight: 1073,
      everyNthFrame: 1,
    })
  } else start = Date.now()
  await capture('01-open')
  await move(1.4, '.summaryStat:nth-child(3)')
  await move(2.05, '.triGrid')
  await click(2.65, id('take-swain'))
  await capture('01a-no-pair')
  await click(4.25, id('full-board'))
  await loc('[data-step="12"].now').waitFor()
  await click(4.95, '.filterLine input',0.6)
  await at(5.3)
  await page.keyboard.type('J4', { delay: dry ? 1 : 160 })
  await move(6.4, '[data-champion=JarvanIV]')
  await capture('02-lock')
  await escape(7.6)
  await move(9.35, '.wing.t0 .pickSlot:nth-child(4)')
  await move(11.45, '.wing.t0 .pickSlot:nth-child(5)')
  await move(14.6, '.insightBar b')
  await move(16.8, nav('lab'))
  await click(18.4, nav('scout'))
  await move(22.1, '.macroStat:first-child b')
  await move(24.7, '.scout .pageTitle p')
  await move(26.4, '[data-change=Neeko] .shiftId')
  await move(28.45, '[data-change=Neeko] .mono:nth-child(2)')
  await move(31.5, '[data-change=Neeko] .point.solid')
  await move(33.7, '[data-change=Neeko] .mono:nth-child(4)')
  await click(35.2, '[data-change=Neeko]', 0.55, 0.85)
  await capture('03-evidence')
  await escape(37.7)
  await click(38.9, nav('lab'))
  await scroll(40, '.lowerLab', 120)
  await move(42, loc('.lowerLab .lineItem').first())
  await click(43.9, btn('Edit pairs'))
  await capture('04-book')
  await escape(46.25)
  await scroll(46.5, '.appHeader', 0)
  await move(48.7, loc('.labGrid .sectionHead .muted').first())
  await move(51, '.heatCell[data-ban="Sejuani-Lissandra"]')
  await click(52.7, '.heatCell[data-ban="Swain-Trundle"]')
  await move(55.1, '.responseBanner .tag')
  await capture('05-broken')
  await move(58.4, '.metric:first-child strong')
  await click(60.85, nav('draft'))
  await move(62.6, '.wing.t0 .squad span')
  for (let i = 0; i < 4; i++) await click(64.4 + i * 0.48, id('follow'), i === 0 ? 0.8 : 0.15)
  await capture('06-late-turns')
  await click(67.45, nav('lab'))
  await click(69.3, loc('.choice.steal').filter({ hasText: 'Swain' }))
  await move(72, '.noneLeft')
  await move(74.7, '.metric.safe strong')
  await capture('07-denial')
  await click(75.65, id('drill-cases'))
  await click(77.0, '[data-gain="Poppy-Trundle"]')
  assert.equal(await loc('.gainCase').count(), 10)
  await capture('07a-comparison')
  await click(80.25, id('drill-rehearse'))
  assert.equal(await loc('.replyList .pairView').count(), 1)
  assert.match(await loc('.choice.steal[aria-pressed=true]').innerText(), /Swain/)
  assert.match(await loc('.metric.safe strong').textContent(), /13/)
  await move(82.2, '.metric.safe strong')
  await move(85.3, loc('.replyList .pairView').filter({ hasText: 'Lissandra' }))
  await capture('08-drill')
  await scroll(87.0, '.lowerLab', 90)
  await click(89.6, btn('Pause Vi+Lissandra'))
  await scroll(90.15, '.appHeader', 0)
  await click(91.95, btn('Second'))
  await move(94.4, '.quickWin')
  await capture('09-priority')
  await click(96.25, btn('First'))
  await click(97.2, nav('series'))
  await click(99.4, '[data-slot="3-0-jng"]')
  await click(100.85, id('swap'))
  await click(102.95, '[data-option=Sejuani]')
  await move(105.5, '.swapMetrics .row:nth-child(1)')
  await move(109.8, '.swapMetrics .row:nth-child(2)')
  assert.match(await loc('.swapMetrics').innerText(), /3 → 1/)
  await capture('10-past')
  await move(113.6, '.swapMetrics .pairView')
  await escape(115.6)
  await click(116.9, loc('.gamebar button').first())
  await click(118.45, nav('series'))
  await click(120.4, btn('Reserve a final pair'))
  await click(122.2, loc('dialog .listBtn').first())
  await click(124.55, id('fill'))
  await move(126.45, '[data-slot="4-0-jng"]')
  await capture('11-plan')
  await click(129.2, btn('Library'))
  await click(131.55, loc('dialog .lineItem .pushLeft').filter({ hasText: 'G5 / 16' }))
  await loc('[data-step="16"].now').waitFor()
  await click(133.15, id('follow'))
  await click(134.8, btn('Reveal all'))
  assert.match(await loc('.endDraft').innerText(), /Cloud9/)
  assert.deepEqual((await loc('.wing.t0 .pickName b').allTextContents()).slice(-2), ['Sejuani', 'Swain'])
  assert.match(await loc('.wing.t1').innerText(), /Azir/)
  await capture('12-answer')
  await move(136.8, '.wing.t0 .pickSlot:nth-child(5)')
  await click(137.85, id('outcome'))
  await move(139.45,'dialog .estimateBar')
  await capture('13-estimate')
  await escape(140.75)
  await scroll(140.85, '.footer', 570)
  await click(141.8, btn('Data, method & credits'))
  await move(143.15, loc('dialog .guide p').first())
  await capture('13a-method')
  await escape(144.25)
  await scroll(144.35, '.appHeader', 0)
  await click(145.25, nav('brief'))
  await move(146.65, '.paperMetrics')
  assert.match(await loc('.paperKicker').innerText(), /G5/)
  assert.match(await loc('.paperMetrics').innerText(), /5 \/ 21/)
  await capture('14-brief')
  await scroll(147.65, '.notes', 505)
  await click(148.8, '.notes textarea')
  await at(149)
  await page.keyboard.type('Keep Sejuani for G5. Test Vi + Lissandra against one denial.', {
    delay: dry ? 1 : 46,
  })
  await capture('15-note')
  await at(154.5)
  if (!dry) await cd.send('Page.stopScreencast')
  assert.deepEqual(errors, [])
  console.log('Checked 18 scenes, ' + log.length + ' clicks. Captured ' + frames.length + ' frames.')
} finally {
  if (!dry) await cd.send('Page.stopScreencast').catch(() => {})
  await Promise.all(writes)
  await writeFile(
    join(dest, 'timing.json'),
    JSON.stringify({ frames, log, duration: elapsed(), errors }, null, 1),
  )
  await browser.close()
}

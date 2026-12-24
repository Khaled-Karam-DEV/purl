// Films the app one frame at a time on a clock that only moves when told to,
// so the footage is a true 60 frames a second however long a frame takes.
//   npm run build && npm run preview &   node film/shoot.mjs http://localhost:4173/ [near,desk,bash,ivo,june,week]
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const url = process.argv[2] ?? 'http://localhost:4173/'
const only = process.argv[3]?.split(',')
const out = process.env.FOOTAGE ?? 'footage'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--font-render-hinting=none'],
})
const FRAME = 1000 / 60
const START = new Date('2027-06-08T10:00:00Z')

async function set(name, { width, height, dpr, touch }, play) {
  if (only && !only.includes(name)) return
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: !!touch })
  await context.clock.install({ time: START })
  // The page's own animations start from the real clock, which runs ahead while a frame is being saved, and would
  // be over before they were seen. Each one is held from the start, and __step moves it.
  await context.addInitScript(() => {
    const animate = Element.prototype.animate, start = Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime')
    Element.prototype.animate = function (...a) { const it = animate.apply(this, a); it.pause(); return it }
    Object.defineProperty(Animation.prototype, 'startTime', { get: start.get, set() {} })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => console.log(name, 'error', e.message))
  let ready = false
  const load = async (hash) => {
    ready = false
    await page.goto('about:blank')
    await page.goto(url + hash)
    await page.evaluate((touch) => {
      const c = document.createElement('div')
      c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;pointer-events:none;will-change:transform;direction:ltr'
      c.innerHTML = touch
        ? '<div style="width:48px;height:48px;margin:-24px;border-radius:50%;background:#1c211938;border:1.5px solid #1c211980"></div>'
        : '<svg width="30" height="36" viewBox="0 0 30 36"><path d="M5 5v26l7-6 5 11 5-2.4-5-10.6h9z" fill="#1c2119" opacity=".18"/><path d="M3 2v26l7-6 5 11 5-2.4-5-10.6h9z" fill="#1c2119" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>'
      document.body.append(c)
      const seen = new Map()
      const over = new WeakSet() // one that fills forwards is still listed once it has ended
      // CSS transitions run on the compositor's own clock. Hold each by hand.
      window.__step = (ms, x, y, on) => {
        for (const a of document.getAnimations()) {
          if (over.has(a)) continue
          if (!seen.has(a)) { a.pause(); seen.set(a, 0) }
          const t = seen.get(a) + ms
          seen.set(a, t)
          const end = a.effect.getComputedTiming().endTime
          if (t >= end) { a.finish(); seen.delete(a); over.add(a) } else a.currentTime = t
        }
        c.style.transform = `translate(${x}px,${y}px)`
        c.style.opacity = on ? 1 : 0
      }
    }, touch)
    ready = true
  }

  let ff = null
  let mouse = [width * 0.6, height * 0.62]
  let on = !touch
  let speed = 1, clip // slow motion, and a close-up
  const frame = async () => {
    await page.clock.runFor(FRAME * speed)
    if (ready) await page.evaluate(([ms, x, y, on]) => window.__step(ms, x, y, on), [FRAME * speed, ...mouse, on])
    if (!ff) return
    const jpg = await page.screenshot({ type: 'jpeg', quality: 96, clip })
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r))
  }
  const hold = async (s) => { for (let i = 0; i < Math.round(s * 60); i++) await frame() }
  const roll = async (shot, f) => {
    ff = spawn(process.env.FFMPEG ?? 'ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '13', '-g', '15', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', `${out}/${name}_${shot}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise((r) => ff.once('close', r))
    let n = 0
    const from = Date.now(), marks = []
    const mark = async (what) => { marks.push(`${what} at ${((await page.evaluate(() => performance.now()) - zero) / 1000).toFixed(2)}`) }
    const zero = await page.evaluate(() => performance.now())
    await f(mark)
    n = (await page.evaluate(() => performance.now()) - zero) / 1000
    ff.stdin.end()
    ff = null
    await done
    console.log(`${name}_${shot}: ${n.toFixed(2)} s, ${marks.join(', ')} (${((Date.now() - from) / 1000) | 0} s to film)`)
  }
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
  const glide = async (x, y, s) => {
    const [a, b] = mouse
    const n = Math.round(s * 60)
    for (let i = 1; i <= n; i++) {
      const k = ease(i / n)
      mouse = [a + (x - a) * k, b + (y - b) * k + Math.sin(k * Math.PI) * -18]
      await page.mouse.move(...mouse)
      await frame()
    }
  }
  const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height * 0.55] }
  const press = async (s = 0.08) => { await page.mouse.down(); await hold(s); await page.mouse.up() }
  /** Goes to something and clicks it, or touches it. */
  const click = async (l, s = 0.5) => {
    const p = await mid(l)
    if (touch) { mouse = p; on = true; await page.mouse.move(...p); await hold(0.08); await press(); on = false } else { await glide(...p, s); await press() }
    await page.evaluate(() => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = r; m.port2.postMessage(0) }))
  }
  const type = async (l, text, each = 3) => {
    await l.focus()
    for (const c of text) { await page.keyboard.type(c); for (let i = 0; i < each; i++) await frame() }
  }
  const button = (n) => page.getByRole('button', { name: n, exact: typeof n === 'string' }).first()
  /** Changes the week the way another window would. */
  const give = (who, id = '1-18') => page.evaluate(([who, id]) => { const k = 'purl-week', a = JSON.parse(localStorage.getItem(k)); a.find((s) => s.id === id).who = who; localStorage.setItem(k, JSON.stringify(a)); dispatchEvent(new StorageEvent('storage', { key: k })) }, [who, id])
  const zoom = async (sel, pad = 0) => { const b = await page.locator(sel).boundingBox(); clip = { x: Math.round(b.x - pad), y: Math.round(b.y - pad), width: Math.round((b.width + pad * 2) / 2) * 2, height: Math.round((b.height + pad * 2) / 2) * 2 }; return clip }
  try {
    await page.clock.pauseAt(new Date(START.getTime() + 5000))
    await play({ page, load, hold, roll, glide, click, button, give, zoom, clip: (c) => { clip = c }, slow: (n) => { speed = n }, hide: () => { on = false }, show: () => { on = !touch } })
  } catch (e) { console.log(name, 'stopped:', e.message.slice(0, 400)); await page.screenshot({ path: `${out}/${name}_error.png` }) }
  await context.close()
}

const wide = { width: 1440, height: 810 }, phone = { width: 390, height: 844, dpr: 3, touch: true }, SAT = /^Saturday.*8 to 14/
// Close up on Saturday morning, with its neighbours around it.
const saturday = async (s) => { const a = await s.page.locator('.shift[aria-label^="Saturday"]').first().boundingBox(); s.clip({ x: Math.round(a.x + a.width / 2 - 168), y: Math.round(a.y - 12), width: 336, height: 189 }) }
await Promise.all([
  set('near', { ...wide, dpr: 6 }, async (s) => {
    await s.load('#/ivo'); s.hide(); await s.hold(1); await saturday(s)
    await s.roll('out', async () => { await s.hold(0.25); await s.give(null); s.slow(0.62); await s.hold(4) })
    s.slow(1); await s.hold(1.5)
    await s.roll('in', async () => { await s.hold(0.5); await s.give('bash'); s.slow(0.48); await s.hold(5.2) })
  }),
  set('desk', { ...wide, dpr: 2 }, async (s) => {
    await s.load('#/marta'); await s.give('bash', '1-10'); await s.hold(2)
    await s.roll('hole', async () => { s.hide(); await s.hold(0.5); await s.give(null); await s.hold(4) })
    await s.page.evaluate(() => { location.hash = '/nora/2027-06-14' }); await s.hold(0.5); s.show()
    await s.roll('nora', async (mark) => { await s.hold(0.3); await s.click(s.button(SAT), 0.6); await mark('tap'); await s.hold(2.4) })
  }),
  set('week', { ...wide, dpr: 3 }, async (s) => {
    await s.load('#/marta/2027-07-05'); s.hide(); await s.give('bash', '1-10'); await s.hold(1); await s.zoom('.board')
    await s.roll('all', async () => { await s.hold(0.3); await s.page.evaluate(() => { location.hash = '/marta/2027-06-14' }); s.slow(0.6); await s.hold(3.6) })
  }),
  set('ivo', phone, async (s) => {
    await s.load('#/ivo'); await s.give('bash', '1-10'); await s.hold(2); await s.click(s.button(SAT)); await s.hold(0.4)
    await s.roll('sick', async (mark) => { await s.hold(0.5); await s.click(s.button('I can’t make it')); await mark('tap'); await s.hold(2.6) })
  }),
  set('june', phone, async (s) => {
    await s.load('#/june'); await s.give(null); await s.give('bash', '1-10'); await s.hold(1.6); await s.page.evaluate(() => scrollTo(0, 250)); await s.hold(0.3)
    await s.roll('copy', async (mark) => { await s.hold(0.7); await s.click(s.button('Copy for the group chat')); await mark('tap'); await s.hold(2) })
    await s.page.evaluate(() => scrollTo(0, 0)); await s.click(s.button(SAT)); await s.hold(0.5)
    await s.roll('late', async () => { await s.hold(0.6); await s.give('bash'); await s.hold(2.6) })
  }),
  set('bash', phone, async (s) => {
    await s.load('#/bash'); await s.give(null); await s.give('bash', '1-10'); await s.hold(1.6); await s.click(s.button(SAT)); await s.hold(0.5)
    await s.roll('take', async (mark) => { await s.hold(0.6); await s.click(s.button('I’ll take it')); await mark('tap'); await s.hold(2.6) })
  }),
])
await browser.close()

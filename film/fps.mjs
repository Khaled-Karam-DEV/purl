// Measures the unravelling, the knitting and a change of week, on a production build.  node film/fps.mjs [url]
import { chromium } from 'playwright-core'
const url = process.argv[2] ?? 'http://localhost:4173/'
const browser = await chromium.launch({ headless: false, executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--window-size=1460,980'] })
for (const [name, viewport, slow] of [['desktop', { width: 1440, height: 860 }, 1], ['phone', { width: 390, height: 844 }, 1], ['phone, processor 4x slower', { width: 390, height: 844 }, 4]]) {
  const c = await browser.newContext({ viewport }), p = await c.newPage()
  if (slow > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow })
  await p.goto(url + '#/ivo'); await p.waitForTimeout(1200)
  await p.evaluate(() => { window.gaps = []; let last; const f = (t) => { if (last) gaps.push(t - last); last = t; requestAnimationFrame(f) }; requestAnimationFrame(f) })
  const say = async (what) => { const g = (await p.evaluate(() => gaps.splice(0))).sort((a, b) => a - b); console.log(`${name}, ${what}: ${(1000 * g.length / g.reduce((a, b) => a + b)).toFixed(0)} fps, 95% of frames under ${g[(g.length * 0.95) | 0].toFixed(1)} ms, longest ${g.at(-1).toFixed(1)} ms`) }
  const hit = async (n) => { await p.evaluate(() => { gaps.length = 0 }); await p.getByRole('button', { name: n }).first().click() }
  await p.getByRole('button', { name: /^Saturday.*8 to 14, Ivo/ }).click(); await p.waitForTimeout(300)
  await hit('I can’t make it'); await p.waitForTimeout(1500); await say('unravelling'); await hit('I’ll take it'); await p.waitForTimeout(1500); await say('knitting'); await hit('The week after'); await p.waitForTimeout(1700); await say('a new week')
  await c.close()
}
await browser.close()

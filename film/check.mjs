// Tries to break the interface in a real browser.  npm run build && npm run preview &  node film/check.mjs [url]
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const url = process.argv[2] ?? 'http://localhost:4173/'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const TUESDAY = new Date('2027-06-08T10:00:00').getTime(), WEEK = '2027-06-14', KEY = 'purl-week'
let bad = 0
const test = (name, o, f) => async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en-GB', permissions: ['clipboard-read', 'clipboard-write'], ...o }), errors = []
  await c.addInitScript((t) => { const Real = Date, ahead = t - Real.now(); window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + ahead])) } static now() { return Real.now() + ahead } } }, TUESDAY)
  const open = async (to) => { const p = await c.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); await p.goto(url + to); await p.locator('.shift, .soft, .blank').first().waitFor(); return p }
  try { await f(open, c); assert.deepEqual(errors, []); console.log('ok  ', name) } catch (e) { bad++; console.log('FAIL', name, '\n    ', e.message.slice(0, 600)) }
  await c.close()
}
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true }
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' })
const all = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY), sat = async (p) => (await all(p)).find((s) => s.day === '2027-06-19' && s.from === 480 && s.to === 840)
const SAT = /^Saturday 19 June, 8 to 14/
const drop = async (p) => { await button(p, SAT).click(); await button(p, 'I can’t make it').click(); await p.getByText('Nobody yet').first().waitFor() }
const edit = (p, f) => p.evaluate(([k, f]) => { const a = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('a', `return (${f})(a)`)(a))) }, [KEY, f.toString()])
const spill = (p) => p.evaluate(() => { const out = [], w = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > w) out.push(`page ${document.documentElement.scrollWidth} > ${w}`)
  for (const el of document.querySelectorAll('h1,h2,h3,p,button,b,small,label,select,span')) { const r = el.getBoundingClientRect(); if (!r.width) continue; if (r.right > w + 1 || r.left < -1) out.push('off the side: ' + el.textContent.slice(0, 30)); if (!el.matches('.tag,select') && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') out.push('cut off: ' + el.textContent.slice(0, 30)) }
  const whos = [...document.querySelectorAll('.who')].map((e) => e.getBoundingClientRect()); whos.forEach((a, i) => { const b = whos[i + 1]; if (b && a.right > b.left + 8) out.push('names touch') }); return [...new Set(out)] })
const widths = (list) => test(`nothing spills at ${list.join(', ')}, on a busy week`, {}, async (open) => {
  const p = await open('')
  await edit(p, (a) => [...a, ...['marta', 'bash', 'wren', null].map((who, i) => ({ id: 'x' + i, day: '2027-06-19', from: 420 + i * 30, to: 1200 - i * 45, who }))].filter((s, i, l) => !s.who || !l.some((x) => x !== s && x.id > s.id && x.who === s.who && x.day === s.day)))
  for (const width of list) for (const h of ['ivo', 'marta', `marta/${WEEK}/1-20`, `ivo/${WEEK}/1-18`]) { await p.setViewportSize({ width, height: 800 }); await p.evaluate((h) => { location.hash = '/' + h }, h); await p.reload(); await p.waitForTimeout(300); assert.deepEqual(await spill(p), [], `${width} ${h}`) }
})
const tests = [
  test('a sick day: Ivo drops out, Bash takes it', {}, async (open) => {
    const p = await open('#/ivo'); await drop(p); assert.equal((await sat(p)).who, null); await button(p, 'See it as Bash').click(); await button(p, 'I’ll take it').click(); await p.getByText('You', { exact: true }).waitFor(); assert.equal((await sat(p)).who, 'bash'); await button(p, /^Saturday 19 June, 8 to 14, Bash/).waitFor()
  }),
  test('someone who already works then can’t take it', {}, async (open) => { const p = await open('#/ivo'); await drop(p); await button(p, 'See it as Nora').click(); await p.getByText('You’re on 8 to 15 that day.').waitFor(); assert.equal(await button(p, 'I’ll take it').count(), 0) }),
  test('two windows: only the first gets it, and both see it', {}, async (open) => {
    const a = await open('#/ivo'), b = await open('#/bash'); await drop(a); await button(b, SAT).click(); await b.getByText('Whole week').waitFor(); await button(b, 'I’ll take it').waitFor()
    await button(a, 'See it as Marta').click(); await button(a, 'I’ll take it').click(); await b.locator('.who-line', { hasText: 'Marta' }).waitFor(); assert.equal((await sat(b)).who, 'marta')
  }),
  test('losing the race says so', {}, async (open) => {
    const p = await open('#/bash'); await edit(p, (a) => a.map((s) => (s.day === '2027-06-19' && s.from === 480 && s.to === 840 ? { ...s, who: null } : s))); await p.reload(); await button(p, SAT).click(); await p.getByText('Whole week').waitFor()
    await edit(p, (a) => a.map((s) => (s.day === '2027-06-19' && s.from === 480 && s.to === 840 ? { ...s, who: 'marta' } : s))); await button(p, 'I’ll take it').click(); await p.getByText('Someone took it just before you.').waitFor(); await button(p, /^Saturday 19 June, 8 to 14, Marta/).waitFor()
  }),
  test('mashing the button does it once', {}, async (open) => { const p = await open('#/ivo'); await button(p, SAT).click(); await button(p, 'I can’t make it').evaluate((b) => { for (let i = 0; i < 6; i++) b.click() }); await p.waitForTimeout(200); await button(p, 'I’ll take it').dblclick(); await p.waitForTimeout(300); const n = (await all(p)).length; assert.equal(n, 48) }),
  test('changing your mind halfway through the unravelling', {}, async (open) => { const p = await open('#/ivo'); await drop(p); await p.waitForTimeout(250); await button(p, 'I’ll take it').click(); await p.waitForTimeout(200); await button(p, 'I can’t make it').click(); await button(p, 'I’ll take it').click(); await p.waitForTimeout(2600); await p.locator('.shift.picked .tag', { hasText: 'Ivo' }).waitFor() }),
  test('Marta adds, changes and removes a shift', {}, async (open) => {
    const p = await open('#/marta'), n = (await all(p)).length; await button(p, 'Add a shift on Sunday 20 June').click({ position: { x: 20, y: 380 } }); await button(p, 'Wren').click(); await button(p, 'Knit it in').click(); await p.waitForTimeout(300)
    let a = await all(p); assert.equal(a.length, n + 1); const s = a.find((x) => x.day === '2027-06-20' && x.who === 'wren'); assert.ok(s)
    await button(p, /^Sunday 20 June.*Wren/).click(); await button(p, 'Change the hours').click(); await p.getByRole('combobox', { name: /^To/ }).selectOption({ label: '19:30' }); await button(p, 'Save').click(); await p.waitForTimeout(200); a = await all(p); assert.equal(a.find((x) => x.id === s.id).to, 1170)
    await button(p, 'Remove it').click(); await p.waitForTimeout(200); assert.equal((await all(p)).length, n)
  }),
  test('two windows: an old form can’t undo someone’s yes', {}, async (open) => {
    const a = await open('#/marta'), b = await open('#/ivo'); await button(a, SAT).click(); await button(a, 'Change the hours').click(); await a.getByRole('combobox', { name: /^To/ }).selectOption({ label: '13:00' })
    await drop(b); await button(b, 'See it as Bash').click(); await button(b, 'I’ll take it').click(); await b.getByText('You', { exact: true }).waitFor()
    await a.getByText('It changed hands while you had it open').waitFor(); await button(a, 'Save').click(); await button(a, /^Saturday 19 June, 8 to 13, Bash/).waitFor(); assert.equal((await all(a)).filter((s) => s.day === '2027-06-19' && s.from === 480 && s.to === 780 && s.who === 'bash').length, 1)
  }),
  test('hours that make no sense are caught', {}, async (open) => { const p = await open('#/marta'); await button(p, 'Add a shift on Sunday 20 June').click({ position: { x: 20, y: 380 } }); await p.getByRole('combobox', { name: /^To/ }).selectOption({ label: '7:00' }); await p.getByText('It has to end after it starts.').waitFor(); assert.ok(await button(p, 'Knit it in').isDisabled()) }),
  test('a shift can be handed straight to someone else', {}, async (open) => { const p = await open('#/marta'); await button(p, SAT).click(); assert.ok(await p.locator('.pick').getByRole('button', { name: 'Nora' }).isDisabled()); await p.locator('.pick').getByRole('button', { name: 'Bash' }).click(); await p.waitForTimeout(200); assert.equal((await sat(p)).who, 'bash') }),
  test('what has started can’t be changed', {}, async (open) => { const p = await open('#/marta/2027-06-07'); await button(p, /^Monday 7 June, 7 to 13/).click(); await p.getByText('It has already started').waitFor(); assert.equal(await p.locator('.pick').count(), 0) }),
  test('only Marta gets the tools', {}, async (open) => { const p = await open('#/june'); assert.equal(await p.locator('.empty').count(), 0); await button(p, SAT).click(); await p.getByText('If Ivo can’t make it').waitFor(); assert.equal(await p.locator('.pick').count(), 0) }),
  test('Back closes the shift, then goes to the week before', {}, async (open) => { const p = await open('#/ivo'); await button(p, 'The week after').click(); await p.getByText('21 to 27 June').waitFor(); await p.goBack(); await p.getByText('14 to 20 June').waitFor(); await button(p, SAT).click(); await p.getByText('Whole week').waitFor(); await p.goBack(); await p.getByText('Ivo, 25 hours').waitFor() }),
  test('an empty week', {}, async (open) => { const p = await open('#/june/2027-07-05'); await p.getByText('This week isn’t planned yet.').waitFor(); await button(p, 'See it as Marta').click(); await p.getByText('Tap a day to add the first shift').waitFor() }),
  test('a wrong address still opens the week', {}, async (open) => { const p = await open('#/nobody/2027-99-99/zzz'); await p.getByText('14 to 20 June').waitFor(); await p.evaluate(() => { location.hash = '/%E0%A4%A/x' }); await p.getByText('14 to 20 June').waitFor() }),
  test('the message for the group chat', {}, async (open) => { const p = await open('#/june'); await button(p, 'Copy for the group chat').click(); await p.getByText('Copied').waitFor(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'Copper Kettle: can anyone take Wednesday 14 to 20?') }),
  test('keyboard alone', {}, async (open) => { const p = await open('#/ivo'); let n = 0; while (n++ < 40 && !(await p.evaluate(() => document.activeElement?.getAttribute('aria-label')?.startsWith('Saturday 19 June, 8 to 14')))) await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await button(p, 'I can’t make it').waitFor(); n = 0; while (n++ < 40 && !(await p.evaluate(() => document.activeElement?.textContent === 'I can’t make it'))) await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); assert.equal((await sat(p)).who, null) }),
  test('less motion: it changes at once', { reducedMotion: 'reduce' }, async (open) => { const p = await open('#/ivo'); await drop(p); await p.waitForTimeout(60); const a = await p.locator('canvas').screenshot(); await p.waitForTimeout(400); assert.ok(a.equals(await p.locator('canvas').screenshot())) }),
  test('works with storage switched off', {}, async (open, c) => { await c.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('no') } }) }); const p = await open('#/ivo'); await drop(p); await button(p, 'I’ll take it').click(); await p.getByText('You', { exact: true }).waitFor() }),
  test('fingers on a phone', phone, async (open) => { const p = await open('#/ivo'); await button(p, SAT).tap(); await button(p, 'I can’t make it').tap(); await button(p, 'I’ll take it').waitFor() }),
  test('text has enough contrast, targets are big enough', phone, async (open) => {
    const p = await open('')
    for (const h of ['ivo', `ivo/${WEEK}/1-18`, 'marta', `marta/${WEEK}/1-18`, `wren/${WEEK}/1-10`, `bash/${WEEK}/1-10`]) {
      await p.evaluate((h) => { location.hash = '/' + h }, h); await p.waitForTimeout(350)
      const found = await p.evaluate(() => { const px = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m.length > 3 ? m : [...m, 1] }, lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }, out = []
        for (const el of document.querySelectorAll('.app *')) { if (el.closest('svg') || el.closest(':disabled')) continue; const r = el.getBoundingClientRect()
          if (el.tagName === 'BUTTON' && r.width && !el.matches('.shift') && (r.height < 43.5 || r.width < 41)) out.push(`small ${r.width | 0}x${r.height | 0} ${el.textContent.slice(0, 20)}`)
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue; const s = getComputedStyle(el); let bg = [47, 58, 44]; const stack = []; for (let e = el; e; e = e.parentElement) stack.unshift(px(getComputedStyle(e).backgroundColor)); for (const [a, b, c, o] of stack) bg = bg.map((v, i) => v * (1 - o) + [a, b, c][i] * o)
          const f = px(s.color), fg = bg.map((v, i) => v * (1 - f[3]) + f[i] * f[3]), [x, y] = [lum(fg), lum(bg)].sort((a, b) => b - a), k = (x + 0.05) / (y + 0.05), big = parseFloat(s.fontSize) >= 24; if (k < (big ? 3 : 4.5)) out.push(`${k.toFixed(2)} ${el.textContent.slice(0, 24)}`) } return [...new Set(out)] })
      assert.deepEqual(found, [], h)
    }
  }),
  widths([320, 375, 600]), widths([768, 820, 1024]), widths([1280, 1440]),
]
const total = tests.length
await Promise.all(Array.from({ length: 5 }, async () => { while (tests.length) await tests.shift()() }))
await browser.close(); console.log(bad ? `${bad} of ${total} failed` : `all ${total} passed`); process.exit(bad ? 1 : 0)

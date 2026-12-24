import { between, lanes } from '../data/rules'
import type { Person, Shift, Shop } from '../data/types'
import { GROUND, ball, stitch, strand, type P } from './yarn'

export type Rect = { x: number; y: number; w: number; h: number }
export type Plan = { w: number; h: number; narrow: boolean; tight: boolean; stack: boolean; room: number; sw: number; sh: number; x0: number; per: number; cols: number; rows: number; from: number; to: number; clothH: number; ballY: number; ballX: number[]; ballR: number; cells: Map<string, { c: number; r: number; cols: number; rows: number }> }
const PER_HOUR = 4
/** Where everything goes, counted in stitches. */
export function plan(w: number, shop: Shop, monday: string, shifts: Shift[]): Plan {
  const narrow = w < 620, per = narrow ? 8 : 13, cols = per * 7 + 1, x0 = narrow ? 0 : 48, sw = (w - x0) / cols, sh = sw * (narrow ? 0.8 : 0.86)
  const from = Math.min(shop.opens, ...shifts.map((s) => s.from)) - 30, to = Math.max(shop.closes, ...shifts.map((s) => s.to)) + 30, rows = Math.round(((to - from) / 60) * PER_HOUR)
  const cells: Plan['cells'] = new Map()
  for (let d = 0; d < 7; d++) {
    const day = shifts.filter((s) => between(monday, s.day) === d), l = lanes(day), n = Math.max(2, l.count), wide = (per - 1) / n
    for (const s of day) { const k = l.at.get(s.id)!, a = Math.round(k * wide), b = Math.max(a + 1, Math.round((k + 1) * wide)), r = Math.round(((s.from - from) / 60) * PER_HOUR); cells.set(s.id, { c: d * per + 1 + a, r, cols: b - a, rows: Math.max(1, Math.round(((s.to - from) / 60) * PER_HOUR) - r) }) }
  }
  const clothH = rows * sh + sh, ballR = narrow ? 19 : 27, ballY = clothH + ballR + (narrow ? 26 : 44), n = shop.people.length, room = (w - x0) / Math.max(1, n), stack = narrow || room < 132
  return { w, h: ballY + ballR + (stack ? 52 : 12), narrow, stack, room, tight: room < 150, sw, sh, x0, per, cols, rows, from, to, clothH, ballY, ballR, ballX: shop.people.map((_, i) => x0 + room * (i + (stack ? 0.5 : 0)) + (stack ? 0 : ballR + 4)), cells }
}
export const rect = (p: Plan, id: string): Rect => { const c = p.cells.get(id)!; return { x: p.x0 + c.c * p.sw, y: c.r * p.sh, w: c.cols * p.sw, h: c.rows * p.sh } }

/** A patch of the cloth: its first `n` stitches are there, in the order they were knitted. */
type Patch = { c: number; r: number; cols: number; rows: number; yarn: string | null; n: number; want: string | null; ends?: boolean }

/** Keeps the cloth on the canvas the same as the week. When a shift changes hands, its stitches come out one by one and the next person's go in. */
export class Cloth {
  private g: CanvasRenderingContext2D
  private base = document.createElement('canvas')
  private patches = new Map<string, Patch>()
  private p!: Plan
  private people: Person[] = []
  private turn = new Map<string, number>()
  private week = ''
  private raf = 0
  private last = 0
  private dpr = 1
  constructor(private cv: HTMLCanvasElement, private still: () => boolean, private moving: (id: string, on: boolean) => void) { this.g = cv.getContext('2d')! }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0 }

  set(p: Plan, monday: string, shifts: Shift[], people: Person[]) {
    const yarn = (s: Shift) => people.find((x) => x.id === s.who)?.yarn ?? null, first = !this.week, other = this.week !== monday
    const resized = !this.p || this.p.w !== p.w || this.p.rows !== p.rows || this.p.from !== p.from
    this.p = p; this.people = people; this.week = monday; this.dpr = Math.min(devicePixelRatio || 1, Math.sqrt(2e7 / (p.w * p.h)))
    const W = Math.round(p.w * this.dpr), H = Math.round(p.h * this.dpr)
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = this.base.width = W; this.cv.height = this.base.height = H }
    const next = new Map<string, Patch>()
    for (const s of shifts) {
      const cell = p.cells.get(s.id)!, want = yarn(s), had = other ? undefined : this.patches.get(s.id), all = cell.cols * cell.rows
      if (had && had.c === cell.c && had.r === cell.r && had.cols === cell.cols && had.rows === cell.rows) next.set(s.id, Object.assign(had, { want, ends: false }))
      else if (other && !first) next.set(s.id, { ...cell, yarn: want, n: 0, want })
      else if (had || first || resized) next.set(s.id, { ...cell, yarn: want, n: want ? all : 0, want })
      else next.set(s.id, { ...cell, yarn: GROUND, n: all, want }) // new here: the plain cloth is opened first
    }
    if (!other && !resized) for (const [id, was] of this.patches) if (!next.has(id) && !shifts.some((s) => { const c = p.cells.get(s.id)!; return c.c < was.c + was.cols && was.c < c.c + c.cols && c.r < was.r + was.rows && was.r < c.r + c.rows })) next.set(id, Object.assign(was, { want: GROUND, ends: true }))
    this.patches = next
    if (this.still()) this.finish()
    this.knitBase(); this.draw(); this.go()
  }
  private finish() { for (const [id, q] of [...this.patches]) { q.yarn = q.want; q.n = q.want ? q.cols * q.rows : 0; if (q.ends) this.patches.delete(id); this.moving(id, false) } }
  private stamp(g: CanvasRenderingContext2D, c: string, col: number, row: number) { const { sw, sh, x0 } = this.p, s = stitch(c, sw, sh, this.dpr); g.drawImage(s, x0 + col * sw, row * sh - sh, s.width / this.dpr, s.height / this.dpr) }
  /** Stitch number `i` of a patch. Each row goes back the way the last one came. */
  private at(q: Patch, i: number): P { const r = Math.floor(i / q.cols), k = i % q.cols; return [q.c + (r % 2 ? q.cols - 1 - k : k), q.r + r] }
  private patch(g: CanvasRenderingContext2D, q: Patch) {
    if (q.n < q.cols * q.rows) { // loose threads across the hole
      const { sw, sh, x0 } = this.p, x = x0 + q.c * sw, w = q.cols * sw; g.strokeStyle = '#6f7d62'; g.lineWidth = Math.max(0.8, sw * 0.1); g.lineCap = 'round'
      for (let r = Math.max(2, Math.ceil(q.n / q.cols) + 2); r < q.rows - 1; r += 4) { const y = (q.r + r) * sh; g.beginPath(); g.moveTo(x + 1, y); g.quadraticCurveTo(x + w * (r % 8 < 4 ? 0.4 : 0.6), y + sh * 1.6, x + w - 1, y - sh * 0.2); g.stroke() }
    }
    if (q.yarn) for (let i = 0; i < Math.floor(q.n); i++) { const [c, r] = this.at(q, i); this.stamp(g, q.yarn, c, r) }
  }
  private busy = (q: Patch) => q.yarn !== q.want || (q.want !== null && q.n < q.cols * q.rows)
  private knitBase() {
    const g = this.base.getContext('2d')!, { cols, rows } = this.p, hole = new Set<number>()
    for (const q of this.patches.values()) for (let r = 0; r < q.rows; r++) for (let c = 0; c < q.cols; c++) hole.add((q.r + r) * 1000 + q.c + c)
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.base.width, this.base.height); g.scale(this.dpr, this.dpr)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!hole.has(r * 1000 + c)) this.stamp(g, GROUND, c, r)
    for (const q of this.patches.values()) if (!this.busy(q)) this.patch(g, q)
  }
  private go() { if (!this.raf && [...this.patches.values()].some(this.busy)) { this.last = 0; this.raf = requestAnimationFrame(this.tick) } }
  private tick = (t: number) => {
    const dt = this.last ? Math.min(50, t - this.last) : 16; this.last = t; this.raf = 0
    let settled = false
    for (const [id, q] of [...this.patches]) {
      if (!this.busy(q)) continue
      this.moving(id, true)
      const all = q.cols * q.rows, out = q.yarn !== q.want && q.n > 0
      if (!out && q.yarn !== q.want) q.yarn = q.want
      // Slow at both ends, quick in the middle.
      const long = q.yarn === GROUND ? 550 : all > 90 ? 1500 : 1100, step = (all / long) * dt * (0.45 + 0.87 * Math.sin(Math.PI * Math.min(1, q.n / all)))
      q.n = out ? Math.max(0, q.n - step) : Math.min(all, q.n + step)
      const p = this.people.find((x) => x.yarn === q.yarn); if (p) this.turn.set(p.id, (this.turn.get(p.id) ?? 0) + (out ? -step : step) * 0.1)
      if (out && q.n === 0) q.yarn = q.want
      if (!this.busy(q)) { settled = true; this.moving(id, false); if (q.ends) this.patches.delete(id) }
    }
    if (settled) this.knitBase()
    this.draw(); this.go()
  }
  private draw() {
    const g = this.g, { sw, sh, x0, ballX, ballY, ballR } = this.p
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.drawImage(this.base, 0, 0); g.scale(this.dpr, this.dpr)
    const live = [...this.patches.values()].filter(this.busy)
    for (const q of live) this.patch(g, q)
    this.people.forEach((p, i) => ball(g, ballX[i]!, ballY, ballR, p.yarn, this.turn.get(p.id) ?? i))
    if (live.length > 4) return // a whole new week: too many threads to follow
    for (const q of live) {
      const i = this.people.findIndex((p) => p.yarn === q.yarn); if (i < 0 || q.n < 0.5) continue
      const [c, r] = this.at(q, Math.min(q.cols * q.rows - 1, Math.floor(q.n))), out = q.yarn !== q.want, a: P = [x0 + (c + 0.5) * sw, (r + 0.6) * sh], b: P = [ballX[i]!, ballY - ballR * 0.86], pts: P[] = [], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(24, Math.round(len / 3))
      const bow = Math.min(120, len * 0.24) * (b[0] < a[0] ? 1 : -1)
      for (let k = 0; k <= n; k++) { // pulled out, it keeps the crinkle of the stitches it was in
        const t = k / n, wob = out ? Math.sin(k * 1.12 + q.n * 1.4) * sw * 0.3 * Math.min(1, t * 8) * (1 - t * 0.55) : 0, s = Math.sin(t * Math.PI)
        pts.push([a[0] + (b[0] - a[0]) * t + bow * s * 0.35 + (out ? Math.cos(k * 1.12 + q.n * 1.4) * sw * 0.2 * (1 - t) : 0), a[1] + (b[1] - a[1]) * t ** 1.35 + s * (out ? 26 : 10) + wob])
      }
      strand(g, pts, q.yarn!, sw * 0.4)
    }
  }
}

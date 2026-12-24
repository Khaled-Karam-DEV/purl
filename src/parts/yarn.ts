export const GROUND = '#55634a'
export const mix = (a: string, b: string, t: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), y = p(b); return '#' + p(a).map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('') }
const lum = (c: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b }
/** Dark or light words, whichever can be read on this yarn. */
export const on = (c: string) => ((lum(c) + 0.05) / 0.062 > 1.05 / (lum(c) + 0.05) ? '#1c2119' : '#ffffff')

// One stitch is two fat strands leaning into a V. It's drawn once for each yarn and then stamped.
const kept = new Map<string, HTMLCanvasElement>()
export function stitch(c: string, w: number, h: number, dpr: number) {
  const key = `${c} ${w.toFixed(3)} ${h.toFixed(3)} ${dpr}`, had = kept.get(key)
  if (had) return had
  if (kept.size > 80) kept.clear()
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!
  cv.width = Math.ceil(w * dpr) + 2; cv.height = Math.ceil(h * 3 * dpr); g.scale(dpr, dpr); g.translate(0, h)
  for (const s of [-1, 1]) {
    g.save(); g.translate(w / 2 + s * w * 0.235, h * 0.5); g.rotate(s * 0.46)
    g.beginPath(); g.ellipse(0, 0, w * 0.255, h * 0.92, 0, 0, 7); g.fillStyle = mix(c, '#000000', 0.34); g.fill()
    g.beginPath(); g.ellipse(-s * w * 0.012, -h * 0.03, w * 0.205, h * 0.86, 0, 0, 7); g.fillStyle = c; g.fill()
    g.lineWidth = w * 0.045; g.lineCap = 'round'; g.strokeStyle = mix(c, '#ffffff', 0.22)
    for (const o of [-0.32, 0.08, 0.48]) { g.beginPath(); g.moveTo(-w * 0.12, h * (o + 0.1)); g.quadraticCurveTo(0, h * (o - 0.12), w * 0.1, h * (o - 0.2)); g.stroke() }
    g.restore()
  }
  kept.set(key, cv)
  return cv
}
export type P = [number, number]
export function strand(g: CanvasRenderingContext2D, pts: P[], c: string, w: number) {
  const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke() }
  g.lineJoin = g.lineCap = 'round'
  g.strokeStyle = mix(c, '#000000', 0.4); g.lineWidth = w * 1.4; path(); g.strokeStyle = c; g.lineWidth = w; path()
  g.strokeStyle = mix(c, '#ffffff', 0.28); g.lineWidth = w * 0.24; g.setLineDash([w * 0.8, w * 0.9]); path(); g.setLineDash([])
}
/** A ball of yarn. It turns as yarn leaves it. */
export function ball(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, turn: number) {
  g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = mix(c, '#000000', 0.36); g.fill(); g.clip(); g.rotate(turn)
  g.lineCap = 'round'
  for (const [a, off] of [[0.5, 0.35], [2.4, 0.3], [4.3, 0.25], [1.4, -0.2]] as const) {
    g.save(); g.rotate(a); g.translate(0, off * r)
    for (let i = -4; i <= 4; i++) { const k = (i * r) / 5.4; g.beginPath(); g.moveTo(-r * 1.1, k + r * 0.25); g.quadraticCurveTo(0, k - r * 0.35, r * 1.1, k + r * 0.25); g.strokeStyle = mix(c, '#000000', 0.34); g.lineWidth = r * 0.19; g.stroke(); g.strokeStyle = i % 2 ? c : mix(c, '#ffffff', 0.12); g.lineWidth = r * 0.135; g.stroke() }
    g.restore()
  }
  g.restore()
}

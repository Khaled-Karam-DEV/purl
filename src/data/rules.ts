import type { Shift } from './types'
const DAY = 864e5
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const date = (day: string) => new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10))
export const plus = (day: string, n: number) => { const d = date(day); d.setDate(d.getDate() + n); return iso(d) }
export const monday = (d: Date) => { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return iso(m) }
export const between = (a: string, b: string) => Math.round((date(b).getTime() - date(a).getTime()) / DAY)
const clocks = new Map<string, Intl.DateTimeFormat>()
/** How far ahead of UTC a place is at that moment. */
const ahead = (t: number, zone: string) => {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }))
  const p = Object.fromEntries(clocks.get(zone)!.formatToParts(t).map((x) => [x.type, +x.value]))
  return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000
}
/** Read on the café's clock, as the database does, wherever the phone is. */
export const starts = (s: Shift, zone?: string) => {
  if (!zone) { const d = date(s.day); d.setHours(0, s.from); return d.getTime() }
  const wall = Date.UTC(+s.day.slice(0, 4), +s.day.slice(5, 7) - 1, +s.day.slice(8, 10), 0, s.from)
  return wall - ahead(wall - ahead(wall, zone), zone)
}
export const past = (s: Shift, now = Date.now(), zone?: string) => starts(s, zone) <= now
export const over = (a: Shift, b: Shift) => a.day === b.day && a.from < b.to && b.from < a.to
/** The shift that stops someone from taking this one. */
export const clash = (all: Shift[], s: Shift, who: string) => all.find((x) => x.id !== s.id && x.who === who && over(x, s))
export const hours = (all: Shift[], who: string) => all.reduce((n, s) => n + (s.who === who ? s.to - s.from : 0), 0) / 60
export const order = (a: Shift, b: Shift) => a.day.localeCompare(b.day) || a.from - b.from || a.to - b.to || a.id.localeCompare(b.id)

/** Puts the shifts of one day side by side, using as few columns as it can. Someone's place doesn't move when their neighbour's shift changes hands. */
export function lanes(day: Shift[]) {
  const ends: number[] = [], at = new Map<string, number>()
  for (const s of [...day].sort(order)) { let k = ends.findIndex((e) => e <= s.from); if (k < 0) k = ends.length; ends[k] = s.to; at.set(s.id, k) }
  return { at, count: ends.length }
}

import { clash, iso, monday, order, past, plus } from './rules'
import { Refused, type Repo, type Shift, type Shop } from './types'

export const shop: Shop = { name: 'Copper Kettle', opens: 420, closes: 1200, people: [
  { id: 'marta', name: 'Marta', yarn: '#4e9c8b', boss: true }, { id: 'nora', name: 'Nora', yarn: '#e2a51f' }, { id: 'ivo', name: 'Ivo', yarn: '#c5472c' },
  { id: 'june', name: 'June', yarn: '#e9a3ad' }, { id: 'bash', name: 'Bash', yarn: '#3d6fa8' }, { id: 'wren', name: 'Wren', yarn: '#efe6d2' } ] }
const plan: [number, number, number, string | null][] = [
  [0, 7, 13, 'nora'], [0, 8, 14, 'ivo'], [0, 13, 19, 'june'], [0, 14, 20, 'marta'], [1, 7, 13, 'nora'], [1, 10, 16, 'wren'], [1, 13, 19, 'bash'], [2, 7, 14, 'june'], [2, 8, 13, 'nora'], [2, 13, 19, 'ivo'], [2, 14, 20, null],
  [3, 7, 13, 'bash'], [3, 9, 15, 'june'], [3, 13, 19, 'wren'], [4, 7, 13, 'nora'], [4, 8, 15, 'ivo'], [4, 13, 20, 'june'], [4, 15, 20, 'bash'],
  [5, 8, 14, 'ivo'], [5, 8, 15, 'nora'], [5, 14, 20, 'wren'], [5, 15, 20, 'june'], [6, 9, 15, 'bash'], [6, 10, 16, 'marta'] ]
const fresh = (): Shift[] => [0, 1].flatMap((w) => plan.map(([d, a, b, who], i) => ({ id: `${w}-${i}`, day: plus(monday(new Date()), w * 7 + d), from: a * 60, to: b * 60, who: w ? who : who ?? 'bash' })))

const KEY = 'purl-week'
let memory: Shift[] | null = null, tell = () => {}
const read = (): Shift[] => {
  try { const s = localStorage.getItem(KEY); if (s) { const all = JSON.parse(s) as Shift[]; if (all.some((x) => x.day >= monday(new Date()))) return all } } catch { /* no storage: keep it in memory */ }
  if (memory) return memory
  return write(fresh())
}
const write = (all: Shift[]) => { memory = all; try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* as above */ } return all }
const change = async (f: (all: Shift[]) => Shift[]) => { try { write(f(read())) } finally { tell() } }
const find = (all: Shift[], id: string) => { const s = all.find((x) => x.id === id); if (!s) throw new Refused('gone'); if (past(s)) throw new Refused('past'); return s }
const swap = (all: Shift[], s: Shift) => [...all.filter((x) => x.id !== s.id), s].sort(order)

export const demo: Repo = {
  demo: true,
  load: async (from) => { const to = plus(from, 7); return { shop, me: null, shifts: read().filter((s) => s.day >= from && s.day < to) } },
  watch(changed) { tell = changed; const f = (e: StorageEvent) => { if (e.key === KEY) changed() }; addEventListener('storage', f); return () => removeEventListener('storage', f) },
  drop: (id) => change((all) => swap(all, { ...find(all, id), who: null })),
  take: (id, me) => change((all) => { const s = find(all, id); if (s.who === me) return all; if (s.who) throw new Refused('taken'); if (clash(all, s, me)) throw new Refused('busy'); return swap(all, { ...s, who: me }) }),
  put: (s, was) => change((all) => { const now = all.find((x) => x.id === s.id); if (now && now.who !== was) throw new Refused('moved'); if (past(s) || all.some((x) => x.id === s.id && past(x))) throw new Refused('past'); if (s.who && clash(all, s, s.who)) throw new Refused('busy'); return swap(all, s) }),
  remove: (id) => change((all) => { find(all, id); return all.filter((x) => x.id !== id) }),
  join: async () => {}, link: async () => '', reset: async () => { write(fresh()); tell() },
}
export const today = () => iso(new Date())

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { repo } from '../data/repo'
import type { Repo, Week } from '../data/types'
import { slip } from './words'

export type Home = Week & { repo: Repo; monday: string }
export function useWeek(monday: string) {
  const [home, setHome] = useState<Home | null>(null), [error, setError] = useState<string | null>(null), want = useRef(monday)
  want.current = monday
  const load = useCallback(async () => {
    const m = want.current
    try { const r = await repo, got = await r.load(m); if (want.current === m) { setHome({ ...got, repo: r, monday: m }); setError(null) } } catch (e) { setError(slip(e)) }
  }, [])
  useEffect(() => { load() }, [load, monday])
  useEffect(() => {
    let off = () => {}, gone = false
    repo.then((r) => { if (!gone) off = r.watch(load) }); addEventListener('online', load)
    return () => { gone = true; off(); removeEventListener('online', load) }
  }, [load])
  return { home, error, load }
}
/** Runs one thing at a time, so a double tap counts once. */
export function useAct() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), on = useRef(false)
  const act = async (f: () => Promise<unknown>) => {
    if (on.current) return false
    on.current = true; setBusy(true); setError(null)
    try { await f(); return true } catch (e) { setError(slip(e)); return false } finally { on.current = false; setBusy(false) }
  }
  return { busy, error, act, clear: () => setError(null) }
}
const listen = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }
export const useRoute = () => useSyncExternalStore(listen, () => location.hash.replace(/^#\/?/, '')).split('/').map((s) => { try { return decodeURIComponent(s) } catch { return s } })
export const go = (...to: string[]) => { location.hash = '/' + to.map(encodeURIComponent).join('/') }
/** Ticks, for shifts that begin while you look. */
export function useNow() { const [n, set] = useState(Date.now); useEffect(() => { const t = setInterval(() => set(Date.now()), 30000); return () => clearInterval(t) }, []); return n }

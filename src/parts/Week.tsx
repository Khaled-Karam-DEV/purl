import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { hours, plus } from '../data/rules'
import type { Shift } from '../data/types'
import type { Home } from '../lib/hooks'
import { clock, dayFull, dayNum, dayShort, much, span } from '../lib/words'
import { Cloth, plan, rect } from './cloth'

/** The week as one piece of cloth, with everyone's yarn underneath. The canvas is the picture; the buttons on top are what you use. */
export function Week({ home, me, picked, onPick, onDay, onPerson }: { home: Home; me: string; picked: string | null; onPick: (s: Shift) => void; onDay: (day: string, at: number) => void; onPerson?: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), cloth = useRef<Cloth | null>(null)
  const [w, setW] = useState(0), [moving, setMoving] = useState<ReadonlySet<string>>(new Set())
  useLayoutEffect(() => { const el = box.current!, f = () => setW(Math.floor(el.clientWidth)); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect() }, [])
  const p = useMemo(() => (w ? plan(w, home.shop, home.monday, home.shifts) : null), [w, home])
  useEffect(() => {
    const c = new Cloth(cv.current!, () => matchMedia('(prefers-reduced-motion: reduce)').matches, (id, on) => setMoving((m) => (m.has(id) === on ? m : new Set(on ? [...m, id] : [...m].filter((x) => x !== id)))))
    cloth.current = c; return () => { c.stop(); cloth.current = null }
  }, [])
  useEffect(() => { if (p) cloth.current?.set(p, home.monday, home.shifts, home.shop.people) }, [p]) // eslint-disable-line
  const boss = home.shop.people.find((x) => x.id === me)?.boss
  return (
    <section className="week" aria-label="The week">
      <div className="days" style={p ? { paddingLeft: p.x0 + p.sw } : undefined}>{Array.from({ length: 7 }, (_, d) => { const day = plus(home.monday, d); return <span key={d} style={p ? { width: p.per * p.sw } : undefined}>{dayShort(day)}<i>{dayNum(day)}</i></span> })}</div>
      <div className="board" ref={box} style={p ? { height: p.h } : { height: 500 }}>
        <canvas ref={cv} style={p ? { width: p.w, height: p.h } : undefined} aria-hidden="true" />
        {p && <>
          {!p.narrow && Array.from({ length: Math.floor((p.to - p.from) / 60) + 1 }, (_, i) => Math.ceil(p.from / 60) + i).filter((h) => h % 3 === 0 && h * 60 < p.to).map((h) => <span key={h} className="hour" style={{ top: ((h * 60 - p.from) / 60) * 4 * p.sh }}>{clock(h * 60)}</span>)}
          {boss && Array.from({ length: 7 }, (_, d) => { const day = plus(home.monday, d); return <button key={d} className="empty" aria-label={`Add a shift on ${dayFull(day)}`} style={{ left: p.x0 + (d * p.per + 1) * p.sw, width: (p.per - 1) * p.sw, height: p.clothH }} onClick={(e) => { const y = e.clientY ? e.clientY - e.currentTarget.getBoundingClientRect().top : 0; onDay(day, y ? Math.max(home.shop.opens, Math.min(home.shop.closes - 240, Math.round((p.from + (y / p.sh / 4) * 60) / 60) * 60)) : home.shop.opens) }} /> })}
          {home.shifts.map((s) => {
            const r = rect(p, s.id), who = home.shop.people.find((x) => x.id === s.who), name = who?.name ?? 'Open'
            return <button key={s.id} className={`shift${r.w < 70 ? ' slim' : ''}${s.who ? '' : ' open'}${picked === s.id ? ' picked' : ''}${s.who === me ? ' mine' : ''}`} style={{ left: r.x, top: r.y, width: r.w, height: r.h }} aria-pressed={picked === s.id} aria-label={`${dayFull(s.day)}, ${span(s)}, ${who ? name : 'nobody yet'}`} onClick={() => onPick(s)}>
              {!moving.has(s.id) && <span className="tag">{p.narrow || r.w < 46 ? (who ? name.slice(0, 1) : '?') : name}</span>}
            </button>
          })}
          {home.shop.people.map((x, i) => { const inner = <><b>{x.name}</b><small>{p.tight ? `${Math.round(hours(home.shifts, x.id) * 10) / 10} h` : much(hours(home.shifts, x.id))}</small></>, st = p.stack ? { left: p.ballX[i]! - Math.min(p.room - 2, 84) / 2, top: p.ballY + p.ballR - 2, width: Math.min(p.room - 2, 84) } : { left: p.ballX[i]! + p.ballR + 8, top: p.ballY - 24 }
            return onPerson ? <button key={x.id} className={`who${p.stack ? ' stack' : ''}${x.id === me ? ' on' : ''}`} aria-pressed={x.id === me} aria-label={`See it as ${x.name}`} style={p.stack ? { ...st, top: p.ballY - p.ballR - 6, paddingTop: p.ballR * 2 + 8 } : { ...st, left: p.ballX[i]! - p.ballR - 5, paddingLeft: p.ballR * 2 + 13 }} onClick={() => onPerson(x.id)}>{inner}</button> : <span key={x.id} className={`who${p.stack ? ' stack' : ''}`} style={st}>{inner}</span> })}
        </>}
      </div>
    </section>
  )
}

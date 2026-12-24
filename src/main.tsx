import '@fontsource-variable/sofia-sans'
import '@fontsource-variable/sofia-sans-semi-condensed'
import './styles.css'
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { monday, plus } from './data/rules'
import { go, useAct, useRoute, useWeek, type Home } from './lib/hooks'
import { weekOf } from './lib/words'
import { Panel } from './parts/Panel'
import { Week } from './parts/Week'

const now = monday(new Date()), real = !!import.meta.env.VITE_SUPABASE_URL
function App() {
  const [who = '', week = '', sel = ''] = useRoute()
  const at = /^\d{4}-\d\d-\d\d$/.test(week) && !isNaN(Date.parse(week)) ? monday(new Date(week + 'T12:00')) : real ? now : plus(now, 7) // the demo opens on next week, when everything can still change
  const { home, error, load } = useWeek(at)
  if (who === 'join') return <Join code={week} home={home} />
  if (!home) return <main className="blank">{error ? <><h1>The week didn’t load</h1><p>{error}</p><button className="main" onClick={load}>Try again</button></> : <p role="status">Unrolling the week…</p>}</main>
  if (!home.shop.people.length) return <main className="blank"><h1>Purl</h1><p>Open the link you were sent. It works once, on this phone.</p></main>
  return <Cafe home={home} error={error} at={at} who={who} sel={sel} />
}

function Cafe({ home, error, at, who, sel }: { home: Home; error: string | null; at: string; who: string; sel: string }) {
  const me = home.shop.people.find((p) => p.id === (home.me ?? who)) ?? home.shop.people.find((p) => p.id === home.me) ?? home.shop.people[0]!
  const [add, setAdd] = useState<{ day: string; at: number } | null>(null), pick = home.shifts.find((s) => s.id === sel) ?? null
  const to = (...a: string[]) => { setAdd(null); go(...a) }
  return (
    <div className="app">
      <header>
        <h1>{home.shop.name}</h1>
        <nav aria-label="Weeks"><button aria-label="The week before" onClick={() => to(me.id, plus(at, -7))}><Arrow d="M15 5l-7 7 7 7" /></button><span aria-live="polite">{weekOf(at, plus(at, 6))}</span><button aria-label="The week after" onClick={() => to(me.id, plus(at, 7))}><Arrow d="M9 5l7 7-7 7" /></button></nav>
        {error && <p className="err" role="alert">{error}</p>}
      </header>
      <Week home={home} me={me.id} picked={add ? null : pick?.id ?? null} onPick={(s) => to(me.id, at, ...(s.id === sel && !add ? [] : [s.id]))} onDay={(day, t) => { go(me.id, at); setAdd({ day, at: t }) }} onPerson={home.repo.demo ? (id) => to(id, at, ...(sel ? [sel] : [])) : undefined} />
      <aside><Panel home={home} me={me} pick={pick} add={add} close={() => to(me.id, at)} />
        {home.repo.demo && <footer><p>A demo, kept in your browser. Tap a ball of yarn to be that person. Marta runs the place.</p><button className="line" onClick={() => { home.repo.reset(); to(me.id) }}>Start again</button></footer>}</aside>
    </div>
  )
}
const Arrow = ({ d }: { d: string }) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>

function Join({ code, home }: { code: string; home: Home | null }) {
  const { act, busy, error } = useAct()
  return <main className="blank"><h1>Come in</h1><p>This phone will remember you.</p>{error && <p className="err" role="alert">{error}</p>}<button className="main" disabled={busy || !home} onClick={async () => { if (await act(() => home!.repo.join(code))) { go(''); location.reload() } }}>See the week</button></main>
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

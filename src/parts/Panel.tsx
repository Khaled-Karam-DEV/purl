import { useEffect, useRef, useState } from 'react'
import { clash, hours, order, past, plus } from '../data/rules'
import { Refused, type Person, type Shift } from '../data/types'
import { go, useAct, useNow, type Home } from '../lib/hooks'
import { dayFull, dayName, clock, much, slip, span } from '../lib/words'
import { on } from './yarn'

type Props = { home: Home; me: Person; pick: Shift | null; add: { day: string; at: number } | null; close: () => void }
export function Panel(p: Props) {
  if (p.add) return <Edit key={p.add.day + p.add.at} {...p} />
  if (p.pick) return <One key={p.pick.id} {...p} shift={p.pick} />
  return <Mine {...p} />
}
const Err = ({ children }: { children: string | null }) => (children ? <p className="err" role="alert">{children}</p> : null)

type Act = ReturnType<typeof useAct>
/** The answer is shown by whoever asks: when someone else gets there first, this button is gone before the reason arrives. */
function Take({ home, me, s, act, busy }: { home: Home; me: Person; s: Shift; act: Act['act']; busy: boolean }) {
  const stop = clash(home.shifts, s, me.id)
  return <>{stop ? <p className="soft">You’re on {span(stop)} that day.</p> : <button className="yarn" style={{ background: me.yarn, color: on(me.yarn) }} disabled={busy} onClick={() => act(() => home.repo.take(s.id, me.id))}>I’ll take it</button>}</>
}

function Mine({ home, me }: Props) {
  const now = useNow(), { act, busy, error } = useAct(), open = home.shifts.filter((s) => !s.who && !past(s, now, home.shop.zone)), mine = home.shifts.filter((s) => s.who === me.id).sort(order)
  return <div className="panel">
    <Err>{error}</Err>
    {open.length > 0 && <div className="part"><h2>{open.length === 1 ? 'One shift has nobody' : `${open.length} shifts have nobody`}</h2>{open.map((s) => <div className="hole" key={s.id}><p><b>{dayName(s.day)}</b> {span(s)}</p><Take home={home} me={me} s={s} act={act} busy={busy} /></div>)}<Copy text={ask(home, open)} label="Copy for the group chat" /></div>}
    <div className="part"><h2>{me.name}, {much(hours(home.shifts, me.id))}</h2>
      {mine.length ? <ul className="list">{mine.map((s) => <li key={s.id}><button onClick={() => go(me.id, home.monday, s.id)}><b>{dayName(s.day)}</b><span>{span(s)}</span></button></li>)}</ul> : <p className="soft">Nothing this week.</p>}</div>
    {me.boss && <People home={home} me={me} />}
    {!home.shifts.length && <p className="soft">{me.boss ? 'This week isn’t knitted yet. Tap a day to add the first shift.' : 'This week isn’t planned yet.'}</p>}
    {me.boss && home.shifts.length > 0 && <p className="soft">Tap the plain cloth to add a shift.</p>}
  </div>
}
const ask = (home: Home, open: Shift[]) => `${home.shop.name}: can anyone take ${open.map((s) => `${dayName(s.day)} ${span(s)}`).join(', or ')}?`
function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState<boolean | null>(null)
  return <><button className="line" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true) } catch { setDone(false) } }}>{done ? 'Copied' : label}</button>{done === false && <p className="soft copy">{text}</p>}</>
}
/** One-time links, for a real café. */
function People({ home, me }: { home: Home; me: Person }) {
  const [link, setLink] = useState<[string, string] | null>(null), { act, busy, error } = useAct()
  if (home.repo.demo) return null
  return <div className="part"><h2>Invite</h2><p className="soft">A link opens this café on one phone. A new one closes the old phone.</p><div className="pick">{home.shop.people.filter((x) => x.id !== me.id).map((x) => <button key={x.id} disabled={busy} onClick={() => act(async () => { const code = await home.repo.link(x.id); setLink([x.name, `${location.href.split('#')[0]}#/join/${code}`]) })}>{x.name}</button>)}<button disabled={busy} onClick={() => act(async () => { const code = await home.repo.link(me.id); setLink(['your spare', `${location.href.split('#')[0]}#/join/${code}`]) })}>A spare for you</button></div><p className="soft">Keep the spare for a lost phone. It moves the café to the phone that opens it.</p>{link && <Copy key={link[1]} text={link[1]} label={link[0] === 'your spare' ? 'Copy your spare link' : `Copy ${link[0]}’s link`} />}<Err>{error}</Err></div>
}

function One({ home, me, shift: s, close }: Props & { shift: Shift }) {
  const { act, busy, error } = useAct(), now = useNow(), [edit, setEdit] = useState(false), who = home.shop.people.find((x) => x.id === s.who), old = past(s, now, home.shop.zone)
  if (edit && !old) return <Edit home={home} me={me} pick={s} add={null} close={() => setEdit(false)} />
  return <div className="panel"><div className="part">
    <button className="back" onClick={close}>Whole week</button>
    <h2 className="big">{dayFull(s.day)}<br />{span(s)}</h2>
    <p className="who-line">{who ? <><i style={{ background: who.yarn }} />{who.id === me.id ? 'You' : who.name}</> : 'Nobody yet'}</p>
    {old ? <p className="soft">It has already started, so it can’t be changed.</p> : <>
      {!who && <Take home={home} me={me} s={s} act={act} busy={busy} />}
      {who?.id === me.id && <><button className="main" disabled={busy} onClick={() => act(() => home.repo.drop(s.id))}>I can’t make it</button><p className="soft">Everyone will see it’s open.</p></>}
      {who && who.id !== me.id && !me.boss && <p className="soft">If {who.name} can’t make it, it will open up here.</p>}
      {me.boss && <>
        <h3>Give it to</h3>
        <div className="pick">{home.shop.people.map((x) => { const stop = clash(home.shifts, s, x.id); return <button key={x.id} disabled={busy || !!stop} aria-pressed={x.id === s.who} title={stop ? `On ${span(stop)}` : undefined} onClick={() => act(() => home.repo.put({ ...s, who: x.id === s.who ? null : x.id }, s.who))}><i style={{ background: x.yarn }} />{x.name}</button> })}</div>
        <div className="row"><button className="line" onClick={() => setEdit(true)}>Change the hours</button><button className="line" disabled={busy} onClick={() => act(async () => { await home.repo.remove(s.id); close() })}>Remove it</button></div>
      </>}
    </>}
    <Err>{error}</Err>
  </div></div>
}

function Edit({ home, me, pick, add, close }: Props) {
  const [day, setDay] = useState(pick?.day ?? add!.day), [from, setFrom] = useState(pick?.from ?? add!.at), [to, setTo] = useState(pick?.to ?? Math.min(home.shop.closes, add!.at + 360)), [who, setWho] = useState<string | null>(pick?.who ?? null)
  const has = pick?.who ?? null, [was, setWas] = useState(has), [moved, setMoved] = useState(false)
  if (has !== was) { setWas(has); setWho(has); setMoved(true) } // someone gave it up or took it while this was open
  const id = useRef(pick?.id ?? crypto.randomUUID()), { act, busy, error } = useAct(), top = useRef<HTMLHeadingElement>(null)
  useEffect(() => top.current?.focus({ preventScroll: true }), [])
  const s: Shift = { id: id.current, day, from, to, who }, wrong = to - from < 30 ? 'It has to end after it starts.' : past(s, undefined, home.shop.zone) ? slipPast : null, times = Array.from({ length: (home.shop.closes - home.shop.opens) / 30 + 1 }, (_, i) => home.shop.opens + i * 30)
  const all = (v: number) => (times.includes(v) ? times : [...times, v].sort((a, b) => a - b))
  const busyOne = who && clash(home.shifts, s, who)
  return <div className="panel"><form className="part" onSubmit={(e) => { e.preventDefault(); if (!wrong && !busyOne) act(async () => { await home.repo.put(s, was); if (me) close() }) }}>
    <button type="button" className="back" onClick={close}>Cancel</button>
    <h2 className="big" ref={top} tabIndex={-1}>{pick ? 'Change the hours' : 'A new shift'}</h2>
    <label>Day<select value={day} onChange={(e) => setDay(e.target.value)}>{Array.from({ length: 7 }, (_, d) => plus(home.monday, d)).map((d) => <option key={d} value={d}>{dayFull(d)}</option>)}</select></label>
    <div className="row"><label>From<select value={from} onChange={(e) => setFrom(+e.target.value)}>{all(from).map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label><label>To<select value={to} onChange={(e) => setTo(+e.target.value)}>{all(to).map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label></div>
    <h3>Who</h3>
    <div className="pick">{home.shop.people.map((x) => <button type="button" key={x.id} aria-pressed={x.id === who} disabled={!!clash(home.shifts, s, x.id) && x.id !== who} onClick={() => { setMoved(false); setWho(x.id === who ? null : x.id) }}><i style={{ background: x.yarn }} />{x.name}</button>)}</div>
    <p className="soft">{who ? '' : 'Leave it open and anyone can take it.'}</p>
    <Err>{wrong ?? (busyOne ? 'They already work then.' : error ?? (moved ? slip(new Refused('moved')) : null))}</Err>
    <button className="main" disabled={busy || !!wrong || !!busyOne}>{pick ? 'Save' : 'Knit it in'}</button>
  </form></div>
}
const slipPast = 'That time has already passed.'

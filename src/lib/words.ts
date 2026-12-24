import { date } from '../data/rules'
import { Refused, type Shift, type Slip } from '../data/types'
export const clock = (m: number) => `${Math.floor(m / 60)}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ':00'}`
export const short = (m: number) => `${Math.floor(m / 60)}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}`
export const span = (s: Pick<Shift, 'from' | 'to'>) => `${short(s.from)} to ${short(s.to)}`
const f = (o: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat('en-GB', o); return (day: string) => x.format(date(day)) }
export const dayName = f({ weekday: 'long' }), dayShort = f({ weekday: 'short' }), dayFull = f({ weekday: 'long', day: 'numeric', month: 'long' }), dayNum = f({ day: 'numeric' }), monthOf = f({ month: 'long' })
export const weekOf = (a: string, b: string) => (monthOf(a) === monthOf(b) ? `${dayNum(a)} to ${dayNum(b)} ${monthOf(b)}` : `${dayNum(a)} ${monthOf(a)} to ${dayNum(b)} ${monthOf(b)}`)
export const much = (h: number) => `${Math.round(h * 10) / 10} ${h === 1 ? 'hour' : 'hours'}`
const slips: Record<Slip, string> = {
  taken: 'Someone took it just before you.', busy: 'That’s two places at once. They already work then.', past: 'It has already started, so it can’t be changed.', gone: 'That shift isn’t there any more.',
  moved: 'It changed hands while you had it open. Check who has it, then save again.', boss: 'This phone already runs the café, so the link wasn’t used. Open it on the other phone.',
  'not-yours': 'That isn’t yours to change.', offline: 'No connection. Nothing was changed. Try again in a moment.', unknown: 'That didn’t work. Nothing was changed.',
}
export const slip = (e: unknown) => (e instanceof Refused ? slips[e.why] : e instanceof TypeError ? slips.offline : slips.unknown)

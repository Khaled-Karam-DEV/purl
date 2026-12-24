export type Person = { id: string; name: string; yarn: string; boss?: boolean }
/** Minutes are counted from midnight of that day. `who` is null when nobody has it. */
export type Shift = { id: string; day: string; from: number; to: number; who: string | null }
export type Shop = { name: string; opens: number; closes: number; /** Where the café is. Without one, it's where the phone is. */ zone?: string; people: Person[] }
export type Week = { shop: Shop; shifts: Shift[]; me: string | null }
export type Slip = 'taken' | 'busy' | 'past' | 'gone' | 'moved' | 'boss' | 'not-yours' | 'offline' | 'unknown'
export class Refused extends Error { constructor(readonly why: Slip) { super(why) } }

export interface Repo {
  readonly demo: boolean
  load(monday: string): Promise<Week>
  watch(changed: () => void): () => void
  drop(id: string): Promise<void>
  take(id: string, me: string): Promise<void>
  /** For whoever runs the place: a new shift, or a change to one. `was` is who had it when they opened it. */
  put(s: Shift, was: string | null): Promise<void>
  remove(id: string): Promise<void>
  join(code: string): Promise<void>
  link(person: string): Promise<string>
  reset(): Promise<void>
}

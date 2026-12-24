import { createClient } from '@supabase/supabase-js'
import { plus } from './rules'
import { Refused, type Repo, type Shop, type Slip } from './types'

const codes: Record<Slip, true> = { taken: true, busy: true, past: true, gone: true, moved: true, boss: true, 'not-yours': true, offline: true, unknown: true }
const problem = (e: { message: string; code?: string }, status = 0) =>
  new Refused(Object.hasOwn(codes, e.message) ? (e.message as Slip) : e.code === '42501' || status === 401 || status === 403 ? 'not-yours' : status === 0 || status >= 500 ? 'offline' : 'unknown')
const none: Shop = { name: '', opens: 420, closes: 1200, people: [] }

export function supabaseRepo(url: string, key: string): Repo {
  const db = createClient(url, key, { auth: { storageKey: 'purl' } })
  let tell = () => {}
  const ask = async (fn: string, args: object) => { const { data, error, status } = await db.rpc(fn, args); if (error) throw problem(error, status); return data }
  const call = async (fn: string, args: object) => { try { return await ask(fn, args) } finally { tell() } } // see it now, whether it worked or someone got there first
  return {
    demo: false,
    async load(from) {
      const { data: { session } } = await db.auth.getSession()
      return (session && (await ask('my_week', { from_day: from, to_day: plus(from, 7) }))) || { shop: none, shifts: [], me: null }
    },
    watch(changed) {
      tell = changed
      // Someone else's change arrives at once. The slow check covers a connection that dropped quietly.
      const c = db.channel('week').on('postgres_changes', { event: '*', schema: 'public', table: 'shifts' }, changed).subscribe(), slow = setInterval(changed, 30000)
      return () => { db.removeChannel(c); clearInterval(slow) }
    },
    drop: (id) => call('drop_shift', { shift: id }), take: (id) => call('take_shift', { shift: id }), remove: (id) => call('remove_shift', { shift: id }),
    put: (s, was) => call('put_shift', { shift: s.id, on_day: s.day, starts: s.from, ends: s.to, who: s.who, was }),
    async join(code) {
      const { data: { session } } = await db.auth.getSession()
      if (!session) { const { error } = await db.auth.signInAnonymously(); if (error) throw problem(error, error.status) }
      await call('join_shop', { code })
    },
    link: (person) => call('make_link', { for_person: person }),
    reset: async () => {},
  }
}

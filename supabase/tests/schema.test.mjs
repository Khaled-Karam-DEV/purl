// Runs the real migration on Postgres in memory.
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const pg = await PGlite.create({ extensions: { btree_gist } })
const [marta, nora, ivo, june, stranger, other] = Array.from({ length: 6 }, uuid)
const as = (uid, sql, params = []) => pg.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid }) : ''])
  await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
  return (await tx.query(sql, params)).rows
})
const no = (p, why) => assert.rejects(p, (e) => (assert.match(e.message, why instanceof RegExp ? why : new RegExp(`^${why}$`)), true))
const val = async (...a) => Object.values((await as(...a))[0])[0]
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const put = async (o = {}, u = marta) => { const s = { id: uuid(), day: day(40), a: 480, b: 840, who: null, ...o }, was = 'was' in o ? o.was : (await who(s.id)) ?? null; await as(u, 'select put_shift($1, $2, $3, $4, $5, $6)', [s.id, s.day, s.a, s.b, s.who, was]); return s.id }
const take = (u, id) => as(u, 'select take_shift($1)', [id]), drop = (u, id) => as(u, 'select drop_shift($1)', [id])
const who = async (id) => (await pg.query('select who from shifts where id = $1', [id])).rows[0]?.who
const clear = () => pg.exec(`delete from shifts where day > current_date + 30`)
let first
before(async () => {
  for (const f of ['auth_stub.sql', '../migrations/20261224000000_init.sql']) await pg.exec(read(f))
  first = (await pg.exec(read('../seed.sql'))).at(-1).rows[0].first_link.replace('#/join/', '')
  await pg.exec(`with s as (insert into shops (name) values ('Next door') returning id), p as (insert into people select id, 'zed', 'Zed', '#ffffff', true from s returning *) insert into links select fingerprint('next-door'), shop_id, code from p`)
  for (const u of [marta, nora, ivo, june, stranger, other]) await pg.query('insert into auth.users values ($1)', [u])
  await as(marta, 'select join_shop($1)', [first]); await as(other, `select join_shop('next-door')`)
  for (const [u, p] of [[nora, 'nora'], [ivo, 'ivo'], [june, 'june']]) await as(u, 'select join_shop($1)', [await val(marta, 'select make_link($1)', [p])])
})
test('someone drops a shift, someone else takes it', async () => {
  const id = await put({ who: 'ivo' }); await drop(ivo, id); await drop(ivo, id); assert.equal(await who(id), null); await take(nora, id); await take(nora, id); assert.equal(await who(id), 'nora'); await clear()
})
test('only the first one gets it', async () => {
  const id = await put(), all = ['nora', 'ivo', 'june'], r = await Promise.allSettled([nora, ivo, june].map((u) => take(u, id))), won = await who(id)
  assert.ok(all.includes(won)); assert.deepEqual(r.map((x) => x.reason?.message ?? 'got it'), all.map((p) => (p === won ? 'got it' : 'taken'))); await clear()
})
test('nobody is in two places at once, even if the database owner tries', async () => {
  await put({ who: 'nora' }); const id = await put({ a: 780, b: 1140 }); await no(take(nora, id), 'busy'); await no(put({ id, a: 780, b: 1140, who: 'nora' }), 'busy')
  await assert.rejects(pg.query(`update shifts set who = 'nora' where id = $1`, [id]), /one_place_at_a_time/)
  const after = await put({ a: 840, b: 1140 }); await take(nora, after); assert.equal(await who(after), 'nora'); await take(ivo, id); await clear()
})
test('saving an old form can’t undo someone’s yes', async () => {
  const id = await put({ who: 'ivo' }); await drop(ivo, id); await no(put({ id, b: 900, who: 'ivo', was: 'ivo' }), 'moved'); await take(nora, id)
  await no(put({ id, b: 900, who: 'ivo', was: 'ivo' }), 'moved'); assert.equal(await who(id), 'nora')
  await put({ id, b: 900, who: 'nora', was: 'nora' }); await put({ id, b: 900, who: 'ivo', was: 'nora' }); await put({ id, b: 900, who: 'ivo', was: 'nora' }); assert.equal(await who(id), 'ivo'); await clear()
})
test('changing the time cannot cause a clash either', async () => { await put({ who: 'nora' }); const id = await put({ a: 840, b: 1200, who: 'nora' }); await no(put({ id, a: 800, b: 1200, who: 'nora' }), 'busy'); await clear() })
test('you can only drop your own', async () => { const id = await put({ who: 'ivo' }); await no(drop(nora, id), 'not-yours'); assert.equal(await who(id), 'ivo'); await clear() })
test('only the person who runs it makes, changes, removes or invites', async () => {
  const id = await put(); await no(put({}, nora), 'not-yours'); await no(put({ id }, nora), 'not-yours'); await no(as(nora, 'select remove_shift($1)', [id]), 'not-yours'); await no(as(nora, `select make_link('ivo')`), 'not-yours'); await as(marta, 'select remove_shift($1)', [id]); await no(take(nora, id), 'gone')
})
test('what has begun stays as it was', async () => {
  const id = uuid(); await pg.query(`insert into shifts (id, shop_id, day, starts, ends, who) select $1, shop_id, current_date - 1, 480, 840, 'nora' from people where code = 'nora'`, [id])
  await no(drop(nora, id), 'past'); await no(as(marta, 'select remove_shift($1)', [id]), 'past'); await no(put({ id, who: 'ivo' }), 'past'); await no(put({ day: day(-2) }), 'past')
})
test('no impossible hours, no made-up people', async () => { await no(put({ a: 840, b: 480 }), /.+/); await no(put({ a: 480, b: 490 }), 'unknown'); await no(put({ b: 1500 }), 'unknown'); await no(put({ who: 'nobody' }), 'gone') })
test('a link works once, and a new one closes the old phone', async () => {
  const code = await val(marta, `select make_link('wren')`); await as(stranger, 'select join_shop($1)', [code]); await no(as(ivo, 'select join_shop($1)', [code]), 'not-yours')
  assert.equal((await val(stranger, 'select my_week($1, $2)', [day(0), day(20)])).me, 'wren'); await val(marta, `select make_link('wren')`); assert.equal(await val(stranger, 'select my_week($1, $2)', [day(0), day(20)]), null)
})
test('whoever runs the café can’t lose it by opening a link', async () => {
  const code = await val(marta, `select make_link('wren')`); await no(as(marta, 'select join_shop($1)', [code]), 'boss'); assert.equal((await val(marta, 'select my_week($1, $2)', [day(0), day(20)])).me, 'marta')
  await as(stranger, 'select join_shop($1)', [code]); await val(marta, `select make_link('wren')`)
})
test('a lost phone: the spare link moves the café to a new one', async () => {
  const fresh = uuid(); await pg.query('insert into auth.users values ($1)', [fresh]); const me = async (u) => (await val(u, 'select my_week($1, $2)', [day(0), day(20)]))?.me
  const old = await val(marta, `select make_link('marta')`), spare = await val(marta, `select make_link('marta')`); assert.equal(await me(marta), 'marta'); await no(as(fresh, 'select join_shop($1)', [old]), 'not-yours'); await no(as(nora, `select make_link('nora')`), 'not-yours')
  await as(fresh, 'select join_shop($1)', [spare]); assert.equal(await me(fresh), 'marta'); assert.equal(await me(marta), undefined)
  await as(marta, 'select join_shop($1)', [await val(fresh, `select make_link('marta')`)]); assert.equal(await me(marta), 'marta')
})
test('the first link is new for every café, and the app knows where the café is', async () => { assert.match(first, /^[0-9a-f]{64}$/); assert.ok(!read('../seed.sql').includes(first)); assert.equal((await val(marta, 'select my_week($1, $2)', [day(0), day(20)])).shop.zone, 'Europe/London') })
test('a stranger and the café next door see nothing', async () => {
  const id = await put(); assert.equal((await as(stranger, 'select * from shifts')).length, 0); assert.equal((await as(other, 'select * from shifts')).length, 0); await no(take(other, id), 'gone'); await no(put({ id }, other), 'gone'); await no(take(stranger, id), 'not-yours')
  assert.deepEqual((await val(other, 'select my_week($1, $2)', [day(0), day(60)])).shifts, []); await no(as(null, 'select my_week(current_date, current_date)'), /permission denied/); await clear()
})
test('nobody writes to a table directly', async () => { for (const q of [`update shifts set who = 'nora'`, 'delete from shifts', 'select * from links', 'select * from members', `select fingerprint('x')`, `select locked(gen_random_uuid(), gen_random_uuid())`]) await no(as(nora, q), /permission denied/) })

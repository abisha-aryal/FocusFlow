import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { createApp, SCHEMA } from './app.js'

test('sends a due reminder once, and the timer alert', async (t) => {
  const db = new PGlite()
  for (const sql of SCHEMA) await db.query(sql)
  const sent = []
  const app = createApp({ db, password: 'correct-password', secret: 's', origins: [], send: async (_, body) => sent.push(JSON.parse(body)) })
  const server = app.listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  let token = ''
  const post = (path, body) =>
    fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  token = (await (await post('/login', { password: 'correct-password' })).json()).token

  const { key } = await (await fetch(url + '/push/key', { headers: { Authorization: `Bearer ${token}` } })).json()
  assert.ok(key.length > 60)
  assert.equal((await post('/push/subscribe', { sub: { endpoint: 'https://push.example/1', keys: {} }, tz: 345 })).status, 200)
  const data = { id: 'a', title: 'DBMS', date: '2026-12-30', time: '14:00', end: '15:00', remind: 'Yes' }
  await post('/sync', { since: 0, changes: [{ collection: 'todos', id: 'a', at: 1, data }] })

  const at = Date.parse('2026-12-30T14:00:00+05:45')
  await app.locals.push.tick(at - 60000)
  assert.equal(sent.length, 0)
  await app.locals.push.tick(at + 1000)
  await app.locals.push.tick(at + 30000)
  assert.deepEqual(sent.map((s) => s.title), ['Reminder: DBMS'])
  await app.locals.push.tick(at + 3600000)
  assert.equal(sent[1].title, 'Time over: DBMS')

  const endsAt = Date.now() - 1000
  await post('/push/timer', { endsAt, mode: 'focus' })
  await app.locals.push.tick()
  assert.equal(sent[2].title, '25 minutes done!')
})

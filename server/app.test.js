import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { createApp, SCHEMA } from './app.js'

test('login and sync', async (t) => {
  const db = new PGlite()
  for (const sql of SCHEMA) await db.query(sql)
  const server = createApp({ db, password: 'correct-password', secret: 's', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const post = (path, body, token) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })

  assert.equal((await post('/login', { password: 'wrong' })).status, 401)
  assert.equal((await post('/sync', {})).status, 401)
  const { token } = await (await post('/login', { password: 'correct-password' })).json()
  const sync = async (since, changes) => (await post('/sync', { since, changes }, token)).json()
  const item = (at, data) => ({ collection: 'todos', id: 'a', at, data })

  const first = await sync(0, [item(10, { id: 'a', title: 'one' })])
  assert.equal(first.changes[0].data.title, 'one')

  // an older offline edit must not overwrite a newer one
  await sync(0, [item(20, { id: 'a', title: 'newer' })])
  const afterOld = await sync(0, [item(15, { id: 'a', title: 'older' })])
  assert.equal(afterOld.changes[0].data.title, 'newer')

  // deletes reach other devices
  await sync(0, [item(30, null)])
  assert.equal((await sync(first.cursor, [])).changes[0].data, null)
})

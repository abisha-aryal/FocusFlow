import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { createApp, SCHEMA } from './app.js'
import { NORMALIZED_SCHEMA } from './normalized-sync.js'

async function createTestDatabase() {
  const db = new PGlite()
  for (const sql of SCHEMA) await db.query(sql)
  for (const sql of NORMALIZED_SCHEMA) await db.query(sql)
  return db
}

const cookieFrom = (response) => response.headers.get('set-cookie').split(';')[0]

test('sends a due reminder once, and the timer alert', async (t) => {
  const db = await createTestDatabase()
  const sent = []
  const app = createApp({ db, secret: 's', origins: [], send: async (_, body) => sent.push(JSON.parse(body)) })
  const server = app.listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  let cookie = ''
  const post = (path, body) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: JSON.stringify(body),
    })
  cookie = cookieFrom(await post('/register', {
    name: 'Push User', email: 'push-user@example.test', password: 'correct-password',
  }))

  const { key } = await (await fetch(url + '/push/key', { headers: { Cookie: cookie } })).json()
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

test('sends reminders only to the owning account subscriptions', async (t) => {
  const db = await createTestDatabase()
  const sent = []
  const app = createApp({
    db,
    secret: 'private-push-test-secret',
    origins: [],
    send: async (sub, body) => sent.push({ endpoint: sub.endpoint, notice: JSON.parse(body) }),
  })
  const server = app.listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const post = (path, body, cookie) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: JSON.stringify(body),
    })
  const register = async (email) => {
    const response = await post('/register', { name: email, email, password: 'secure-test-password' })
    assert.equal(response.status, 201)
    return cookieFrom(response)
  }
  const ownerCookie = await register('push-owner@example.test')
  const otherCookie = await register('push-other@example.test')
  await post('/push/subscribe', {
    sub: { endpoint: 'https://push.example/owner', keys: {} },
    tz: 0,
  }, ownerCookie)
  await post('/push/subscribe', {
    sub: { endpoint: 'https://push.example/other', keys: {} },
    tz: 0,
  }, otherCookie)

  const due = new Date(Date.now() + 5 * 60 * 1000)
  const data = {
    id: 'private-reminder',
    title: 'Private study reminder',
    date: due.toISOString().slice(0, 10),
    time: due.toISOString().slice(11, 16),
    remind: 'Yes',
  }
  const owner = await (await post('/sync', {
    since: 0,
    changes: [{ collection: 'todos', id: data.id, at: Date.now(), data }],
  }, ownerCookie)).json()
  assert.equal(owner.changes.length, 1)
  await app.locals.push.tick(Date.parse(`${data.date}T${data.time}:00Z`) + 1000)

  assert.deepEqual(sent.map((entry) => entry.endpoint), ['https://push.example/owner'])
  assert.equal(sent[0].notice.title, 'Reminder: Private study reminder')
})

test('respects saved notification preferences for reminders and focus timers', async (t) => {
  const db = await createTestDatabase()
  const sent = []
  const app = createApp({
    db,
    secret: 'notification-preferences-secret',
    origins: [],
    send: async (_, body) => sent.push(JSON.parse(body)),
  })
  const server = app.listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const request = (path, method, body, cookie) =>
    fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      ...(body && { body: JSON.stringify(body) }),
    })
  const registered = await request('/register', 'POST', {
    name: 'Quiet User', email: 'quiet@example.test', password: 'secure-test-password',
  })
  const { user } = await registered.json()
  const cookie = cookieFrom(registered)
  await request('/push/subscribe', 'POST', {
    sub: { endpoint: 'https://push.example/quiet', keys: {} }, tz: 0,
  }, cookie)
  await request('/preferences', 'PUT', {
    name: user.name,
    settings: {
      theme: 'light', timeFormat: '12h', timezone: 'system',
      notifications: { reminders: false, focus: false },
    },
  }, cookie)
  const due = new Date(Date.now() - 2 * 60000)
  await request('/sync', 'POST', {
    since: 0,
    changes: [{
      collection: 'todos',
      id: 'quiet-reminder',
      at: Date.now(),
      data: {
        id: 'quiet-reminder',
        title: 'Private item',
        date: due.toISOString().slice(0, 10),
        time: due.toISOString().slice(11, 16),
        remind: 'Yes',
      },
    }],
  }, cookie)
  await request('/push/timer', 'POST', { endsAt: Date.now() - 1000, mode: 'focus'   }, cookie)
  await app.locals.push.tick(Date.now())
  assert.equal(sent.length, 0)
})

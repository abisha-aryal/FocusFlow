import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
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

test('serves the production frontend without replacing API routes', async (t) => {
  const db = await createTestDatabase()
  const staticDir = await mkdtemp(path.join(os.tmpdir(), 'focusflow-frontend-'))
  await writeFile(path.join(staticDir, 'index.html'), '<main>FocusFlow</main>')
  const server = createApp({ db, secret: 'static-secret', origins: [], staticDir }).listen(0)
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    await rm(staticDir, { recursive: true, force: true })
    await db.close()
  })

  const url = `http://localhost:${server.address().port}`
  const page = await fetch(url)
  assert.equal(page.status, 200)
  assert.equal(await page.text(), '<main>FocusFlow</main>')
  assert.deepEqual(await (await fetch(`${url}/health`)).json(), { ok: true })
})

test('adds standard security headers and HSTS only for HTTPS requests', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'headers-secret', origins: [], secureCookies: true }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`

  const plain = await fetch(`${url}/health`)
  assert.equal(plain.headers.get('strict-transport-security'), null)
  const response = await fetch(`${url}/health`, { headers: { 'X-Forwarded-Proto': 'https' } })
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
  assert.equal(response.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()')
  assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains')
  assert.equal(response.headers.get('x-powered-by'), null)
})

test('rate limits repeated login requests by client IP', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'login-limit-secret', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const attempt = () => fetch(`${url}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'unknown@example.test', password: 'not-the-password' }),
  })

  for (let index = 0; index < 10; index += 1) assert.equal((await attempt()).status, 401)
  const limited = await attempt()
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('ratelimit-remaining'), '0')
  assert.ok(Number(limited.headers.get('retry-after')) > 0)
})

test('email login and sync', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 's', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const post = (path, body, cookie = '') =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: JSON.stringify(body),
    })

  assert.equal((await post('/login', { email: 'sync@example.test', password: 'wrong' })).status, 401)
  assert.equal((await post('/sync', {})).status, 401)
  const registration = await post('/register', {
    name: 'Sync User', email: 'sync@example.test', password: 'correct-password',
  })
  const cookie = cookieFrom(registration)
  const sync = async (since, changes) => (await post('/sync', { since, changes }, cookie)).json()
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

test('persists sync collections in normalized tables and retains nested item shape', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'normalized-sync-secret', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const post = (path, body, cookie = '') => fetch(url + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify(body),
  })
  const registration = await post('/register', {
    name: 'Normalized User', email: 'normalized@example.test', password: 'safe-password',
  })
  const cookie = cookieFrom(registration)
  const { user } = await registration.json()
  const items = [
    ['subjects', 'subject-1', { id: 'subject-1', name: 'Mathematics', color: 'blue' }],
    ['topics', 'chapter-1', {
      id: 'chapter-1', subjectId: 'subject-1', kind: 'chapter', title: 'Algebra',
      date: '2027-01-01', time: '09:00', end: '10:00',
    }],
    ['topics', 'topic-1', {
      id: 'topic-1', subjectId: 'subject-1', parentId: 'chapter-1', kind: 'topic',
      title: 'Equations', notes: 'Record the formulas',
    }],
    ['topics', 'subtopic-1', { id: 'subtopic-1', subjectId: 'subject-1', parentId: 'topic-1', kind: 'subtopic', title: 'Linear equations' }],
    ['topics', 'checklist-1', { id: 'checklist-1', subjectId: 'subject-1', parentId: 'subtopic-1', kind: 'checklist item', title: 'Solve an example', done: true }],
    ['topics', 'legacy-topic-1', { id: 'legacy-topic-1', subjectId: 'subject-1', topic: 'Legacy flat topic', status: 'Ongoing', notes: 'Keep this shape' }],
    ['todos', 'task-1', { id: 'task-1', title: 'Study algebra', date: '2027-01-01', time: '09:00', end: '10:00', list: 'Most important', remind: 'Yes' }],
    ['assignments', 'assignment-1', {
      id: 'assignment-1', subject: 'Mathematics', title: 'Submit worksheet', due: '2027-01-02',
      priority: 'High', status: 'Pending', time: '10:00', end: '11:00', remind: 'Yes',
    }],
    ['events', 'event-1', {
      id: 'event-1', title: 'Study group', description: 'Plan the project', date: '2027-01-03',
      time: '11:00', category: 'Study', done: false,
    }],
    ['goals', 'goal-1', { id: 'goal-1', title: 'Finish algebra', target: '2027-01-05', progress: 20 }],
    ['sessions', 'session-1', { id: 'session-1', date: '2027-01-01', seconds: 1500, subject: 'Mathematics' }],
  ]
  const response = await post('/sync', {
    since: 0,
    changes: items.map(([collection, id, data], index) => ({ collection, id, data, at: 100 + index })),
  }, cookie)
  assert.equal(response.status, 200)
  const synced = await response.json()
  const returned = new Map(synced.changes.map((change) => [`${change.collection}/${change.id}`, change.data]))
  assert.equal(returned.get('topics/legacy-topic-1').topic, 'Legacy flat topic')
  assert.equal(returned.get('topics/legacy-topic-1').kind, undefined)
  assert.equal(returned.get('topics/checklist-1').parentId, 'subtopic-1')
  assert.equal(returned.get('topics/checklist-1').done, true)
  assert.equal(returned.get('topics/topic-1').notes, 'Record the formulas')
  assert.deepEqual(
    ['date', 'time', 'end'].map((key) => returned.get('topics/chapter-1')[key]),
    ['2027-01-01', '09:00', '10:00'],
  )
  assert.equal(returned.get('todos/task-1').list, 'Most important')
  assert.deepEqual(
    ['title', 'subject', 'time', 'end'].map((key) => returned.get('assignments/assignment-1')[key]),
    ['Submit worksheet', 'Mathematics', '10:00', '11:00'],
  )
  assert.equal(returned.get('events/event-1').description, 'Plan the project')

  const counts = await db.query(`SELECT
    (SELECT count(*) FROM subjects WHERE user_id = $1) AS subjects,
    (SELECT count(*) FROM chapters WHERE user_id = $1) AS chapters,
    (SELECT count(*) FROM topics WHERE user_id = $1) AS topics,
    (SELECT count(*) FROM study_items WHERE user_id = $1) AS study_items,
    (SELECT count(*) FROM tasks WHERE user_id = $1) AS tasks,
    (SELECT count(*) FROM assignments WHERE user_id = $1) AS assignments,
    (SELECT count(*) FROM calendar_events WHERE user_id = $1) AS events,
    (SELECT count(*) FROM focus_sessions WHERE user_id = $1) AS sessions,
    (SELECT count(*) FROM reminders WHERE user_id = $1) AS reminders,
    (SELECT count(*) FROM learning_goals WHERE user_id = $1) AS goals`, [user.id])
  assert.deepEqual(
    Object.values(counts.rows[0]).map(Number),
    [1, 1, 2, 2, 1, 1, 1, 1, 2, 1],
  )
  const relations = await db.query(`SELECT
    (SELECT subject_id FROM assignments WHERE id = 'assignment-1') AS assignment_subject,
    (SELECT subject_id FROM focus_sessions WHERE id = 'session-1') AS session_subject`)
  assert.deepEqual(relations.rows[0], { assignment_subject: 'subject-1', session_subject: 'subject-1' })
  const assignmentMetadata = await db.query(
    'SELECT title, metadata FROM assignments WHERE id = $1 AND user_id = $2',
    ['assignment-1', user.id],
  )
  assert.equal(assignmentMetadata.rows[0].title, 'Submit worksheet')
  assert.deepEqual(assignmentMetadata.rows[0].metadata, {
    subject: 'Mathematics', time: '10:00', end: '11:00', remind: 'Yes',
  })
  const taskMetadata = await db.query('SELECT title, metadata FROM tasks WHERE id = $1 AND user_id = $2', ['task-1', user.id])
  assert.equal(taskMetadata.rows[0].title, 'Study algebra')
  assert.deepEqual(taskMetadata.rows[0].metadata, { list: 'Most important', remind: 'Yes' })

  const otherRegistration = await post('/register', {
    name: 'Other User', email: 'normalized-other@example.test', password: 'safe-password',
  })
  const otherCookie = cookieFrom(otherRegistration)
  const deniedDelete = await post('/sync', {
    since: 0,
    changes: [{ collection: 'subjects', id: 'subject-1', at: Date.now(), data: { id: 'subject-1', name: 'Attempted takeover' } }],
  }, otherCookie)
  assert.equal(deniedDelete.status, 409)
  assert.match((await deniedDelete.json()).error, /ownership/)
  const stillOwned = await db.query('SELECT name FROM subjects WHERE id = $1 AND user_id = $2', ['subject-1', user.id])
  assert.deepEqual(stillOwned.rows, [{ name: 'Mathematics' }])

  const deletion = await post('/sync', {
    since: synced.cursor,
    changes: [{ collection: 'subjects', id: 'subject-1', at: Date.now(), data: null }],
  }, cookie)
  assert.equal(deletion.status, 200)
  const remainingStudy = await db.query('SELECT count(*) AS count FROM study_items WHERE user_id = $1', [user.id])
  assert.equal(Number(remainingStudy.rows[0].count), 0)
})

test('habits sync and remain isolated between accounts', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'habits-api-secret', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const post = (path, body, cookie = '') => fetch(url + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify(body),
  })
  const first = await post('/register', {
    name: 'First Habit User', email: 'first-habit@example.test', password: 'safe-password',
  })
  const second = await post('/register', {
    name: 'Second Habit User', email: 'second-habit@example.test', password: 'safe-password',
  })
  const firstCookie = cookieFrom(first)
  const secondCookie = cookieFrom(second)

  const created = await post('/sync', {
    since: 0,
    changes: [{
      collection: 'habits', id: 'private-habit', at: 10,
      data: { id: 'private-habit', title: 'Only the first account', completedDates: ['2027-01-02'] },
    }],
  }, firstCookie)
  assert.equal(created.status, 200)
  assert.equal((await created.json()).changes.some((change) =>
    change.collection === 'habits' && change.id === 'private-habit'), true)

  const otherAccount = await post('/sync', { since: 0, changes: [] }, secondCookie)
  assert.equal((await otherAccount.json()).changes.some((change) =>
    change.collection === 'habits' && change.id === 'private-habit'), false)

  const denied = await post('/sync', {
    since: 0,
    changes: [{
      collection: 'habits', id: 'private-habit', at: 20,
      data: { id: 'private-habit', title: 'Overwrite attempt' },
    }],
  }, secondCookie)
  assert.equal(denied.status, 409)
  const retained = await db.query('SELECT title FROM habits WHERE id = $1', ['private-habit'])
  assert.deepEqual(retained.rows, [{ title: 'Only the first account' }])
})

test('rejects state-changing requests from unapproved origins', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({
    db,
    secret: 'origin-check-secret',
    origins: ['https://focusflow.example'],
  }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const request = (origin) => fetch(url + '/logout', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: '{}',
  })

  assert.equal((await request('https://untrusted.example')).status, 403)
  const allowed = await request('https://focusflow.example')
  assert.equal(allowed.status, 200)
  assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true')
})

test('allows GitHub Pages bearer Authorization preflight without requiring cookies', async (t) => {
  const db = await createTestDatabase()
  const origin = 'https://abisha-aryal.github.io'
  const server = createApp({
    db,
    secret: 'bearer-preflight-secret',
    origins: [origin],
  }).listen(0)
  t.after(() => server.close())
  const response = await fetch(`http://localhost:${server.address().port}/sync`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  })

  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  assert.match(response.headers.get('access-control-allow-headers'), /authorization/i)
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true')
})

test('registered accounts keep synchronized data isolated', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'isolation-secret', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const post = (path, body, cookie = '') =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: JSON.stringify(body),
    })

  const first = await post('/register', { name: 'First User', email: 'first@example.com', password: 'password-one' })
  const second = await post('/register', { name: 'Second User', email: 'second@example.com', password: 'password-two' })
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  const aCookie = cookieFrom(first)
  const bCookie = cookieFrom(second)
  const a = await first.json()
  const b = await second.json()
  assert.equal('token' in a, false)
  assert.equal('token' in b, false)
  assert.match(first.headers.get('set-cookie'), /HttpOnly/)
  assert.match(first.headers.get('set-cookie'), /SameSite=Lax/)
  assert.match(first.headers.get('set-cookie'), /Max-Age=2592000/)
  const session = await fetch(url + '/session', { headers: { Cookie: aCookie } })
  assert.equal((await session.json()).user.id, a.user.id)
  assert.match(session.headers.get('set-cookie'), /Max-Age=2592000/)
  const savedUser = await db.query('SELECT password_hash FROM users WHERE id = $1', [a.user.id])
  assert.notEqual(savedUser.rows[0].password_hash, 'password-one')
  assert.equal(savedUser.rows[0].password_hash.length, 128)
  assert.equal((await post('/password-reset/request', { email: 'first@example.com' })).status, 503)

  await post('/sync', {
    since: 0,
    changes: [{ collection: 'todos', id: 'private-a', at: 10, data: { id: 'private-a', title: 'Only A' } }],
  }, aCookie)
  const bSync = await (await post('/sync', { since: 0, changes: [] }, bCookie)).json()
  assert.equal(bSync.changes.length, 0)

  await post('/sync', {
    since: 0,
    changes: [{ collection: 'todos', id: 'private-b', at: 10, data: { id: 'private-b', title: 'Only B' } }],
  }, bCookie)
  const aSync = await (await post('/sync', { since: 0, changes: [] }, aCookie)).json()
  assert.equal(aSync.changes.some((change) => change.id === 'private-b'), false)

  await db.query('UPDATE users SET password_salt = $2 WHERE id = $1', [a.user.id, 'rotated-salt'])
  assert.equal((await post('/sync', { since: 0, changes: [] }, aCookie)).status, 401)
})

test('bearer sessions refresh and keep synchronized data isolated between accounts', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({
    db,
    secret: 'bearer-session-secret',
    origins: ['https://abisha-aryal.github.io'],
  }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const register = async (email) => {
    const response = await fetch(`${url}/register`, {
      method: 'POST',
      headers: {
        Origin: 'https://abisha-aryal.github.io',
        'Content-Type': 'application/json',
        'X-Auth-Mode': 'bearer',
      },
      body: JSON.stringify({ name: 'Bearer User', email, password: 'safe-password' }),
    })
    assert.equal(response.status, 201)
    return response.json()
  }
  const first = await register('bearer-first@example.test')
  const second = await register('bearer-second@example.test')
  assert.equal(typeof first.token, 'string')
  assert.equal(typeof second.token, 'string')
  const call = (token, path, body) => fetch(`${url}${path}`, {
    method: 'POST',
    headers: {
      Origin: 'https://abisha-aryal.github.io',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  const refreshed = await fetch(`${url}/session`, {
    headers: {
      Origin: 'https://abisha-aryal.github.io',
      Authorization: `Bearer ${first.token}`,
    },
  })
  assert.equal(refreshed.status, 200)
  assert.equal(refreshed.headers.get('access-control-allow-origin'), 'https://abisha-aryal.github.io')
  assert.match(refreshed.headers.get('access-control-expose-headers'), /X-FocusFlow-Token/i)
  const firstToken = refreshed.headers.get('x-focusflow-token')
  assert.ok(firstToken)

  const save = await call(firstToken, '/sync', {
    since: 0,
    changes: [{ collection: 'todos', id: 'bearer-first-task', at: 1, data: { id: 'bearer-first-task', title: 'Private task' } }],
  })
  assert.equal(save.status, 200)
  const otherAccount = await call(second.token, '/sync', { since: 0, changes: [] })
  assert.equal((await otherAccount.json()).changes.length, 0)
  const firstAccount = await call(firstToken, '/sync', { since: 0, changes: [] })
  assert.ok((await firstAccount.json()).changes.some((change) => change.id === 'bearer-first-task'))
  assert.equal((await call('expired.invalid.token', '/sync', { since: 0, changes: [] })).status, 401)
})

test('secure deployments issue persistent cross-site cookies', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'secure-cookie-secret', origins: [], secureCookies: true }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const response = await fetch(url + '/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Cookie User',
      email: 'cookie@example.test',
      password: 'cookie-password',
    }),
  })
  const cookie = response.headers.get('set-cookie')
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=None/)
  assert.match(cookie, /Secure/)
  assert.match(cookie, /Max-Age=2592000/)
})

test('preferences persist per account and reject invalid settings', async (t) => {
  const db = await createTestDatabase()
  const server = createApp({ db, secret: 'preferences-secret', origins: [] }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const request = (path, method, body, cookie) =>
    fetch(url + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(cookie && { Cookie: cookie }),
      },
      ...(body && { body: JSON.stringify(body) }),
    })
  const firstResponse = await request('/register', 'POST', {
    name: 'First User', email: 'preferences-first@example.com', password: 'password-one',
  })
  const secondResponse = await request('/register', 'POST', {
    name: 'Second User', email: 'preferences-second@example.com', password: 'password-two',
  })
  const first = await firstResponse.json()
  const second = await secondResponse.json()
  const firstCookie = cookieFrom(firstResponse)
  const secondCookie = cookieFrom(secondResponse)

  assert.equal((await request('/preferences', 'GET')).status, 401)
  const saved = await request('/preferences', 'PUT', {
    name: 'First Updated',
    settings: {
      theme: 'dark',
      timeFormat: '24h',
      timezone: 'Asia/Kathmandu',
      notifications: { reminders: false, focus: true },
      schedule: {
        schoolDays: [0, 2, 4],
        schoolStart: '15:00',
        schoolEnd: '20:00',
        holidayStart: '07:00',
        holidayEnd: '21:00',
        studyMinutes: 30,
        breakMinutes: 10,
        assignmentHorizonDays: 5,
      },
    },
  }, firstCookie)
  assert.equal(saved.status, 200)
  assert.equal((await saved.json()).user.name, 'First Updated')
  const firstPreferences = await (await request('/preferences', 'GET', null, firstCookie)).json()
  const secondPreferences = await (await request('/preferences', 'GET', null, secondCookie)).json()
  assert.equal(firstPreferences.settings.theme, 'dark')
  assert.equal(firstPreferences.settings.timeFormat, '24h')
  assert.equal(firstPreferences.settings.timezone, 'Asia/Kathmandu')
  assert.equal(firstPreferences.settings.notifications.reminders, false)
  assert.deepEqual(firstPreferences.settings.schedule, {
    schoolDays: [0, 2, 4],
    schoolStart: '15:00',
    schoolEnd: '20:00',
    holidayStart: '07:00',
    holidayEnd: '21:00',
    studyMinutes: 30,
    breakMinutes: 10,
    assignmentHorizonDays: 5,
  })
  assert.equal(secondPreferences.user.name, 'Second User')
  assert.equal(secondPreferences.settings.theme, 'light')
  assert.deepEqual(secondPreferences.settings.schedule, {
    schoolDays: [1, 2, 3, 4, 5],
    schoolStart: '16:00',
    schoolEnd: '21:00',
    holidayStart: '08:00',
    holidayEnd: '20:00',
    studyMinutes: 25,
    breakMinutes: 5,
    assignmentHorizonDays: 3,
  })

  const invalid = await request('/preferences', 'PUT', {
    name: 'First Updated',
    settings: {
      theme: 'purple',
      timeFormat: '24h',
      timezone: 'Not/A_Timezone',
      notifications: { reminders: false, focus: true },
      schedule: { schoolDays: [1], schoolStart: '21:00', schoolEnd: '08:00' },
    },
  }, firstCookie)
  assert.equal(invalid.status, 400)
})

test('password reset stores a hash, expires, and consumes the token once', async (t) => {
  const db = await createTestDatabase()
  let delivered
  const server = createApp({
    db,
    secret: 'password-reset-secret',
    origins: [],
    appUrl: 'http://localhost:5173',
    sendReset: async (message) => { delivered = message },
  }).listen(0)
  t.after(() => server.close())
  const url = `http://localhost:${server.address().port}`
  const request = (path, method, body, cookie) =>
    fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      ...(body && { body: JSON.stringify(body) }),
    })
  const registration = await request('/register', 'POST', {
    name: 'Reset User', email: 'reset@example.com', password: 'old-password',
  })
  const cookie = cookieFrom(registration)
  const user = (await registration.json()).user
  const requested = await request('/password-reset/request', 'POST', { email: user.email })
  assert.equal(requested.status, 202)
  assert.equal(delivered.user.id, user.id)
  assert.match(delivered.url, /^http:\/\/localhost:5173\/\?reset=/)

  const hash = crypto.createHash('sha256').update(delivered.token).digest('hex')
  const stored = await db.query('SELECT token_hash, expires_at FROM password_reset WHERE user_id = $1', [user.id])
  assert.equal(stored.rows.length, 1)
  assert.equal(stored.rows[0].token_hash, hash)
  assert.ok(new Date(stored.rows[0].expires_at).getTime() > Date.now())

  const reset = await request('/password-reset/confirm', 'POST', {
    token: delivered.token, password: 'new-password',
  })
  assert.equal(reset.status, 200)
  assert.equal((await request('/session', 'GET', null, cookie)).status, 401)
  assert.equal((await request('/login', 'POST', {
    email: user.email, password: 'old-password',
  })).status, 401)
  assert.equal((await request('/password-reset/confirm', 'POST', {
    token: delivered.token, password: 'another-password',
  })).status, 400)
  const login = await request('/login', 'POST', { email: user.email, password: 'new-password' })
  assert.equal(login.status, 200)
  assert.ok(cookieFrom(login).includes('focusflow_session='))
})

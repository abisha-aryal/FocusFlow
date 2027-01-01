import { test, expect, navigateTo } from './fixtures.js'

test('asks before importing old device data, preserves old keys, and keeps it out of another account', async ({ page }) => {
  const today = await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const value = (type) => parts.find((part) => part.type === type).value
    return `${value('year')}-${value('month')}-${value('day')}`
  })
  const legacy = {
    assignments: [{ id: 'legacy-assignment', title: 'Old assignment', due: today }],
    subjects: [{ id: 'legacy-subject', name: 'Old subject' }],
    topics: [{ id: 'legacy-topic', subjectId: 'legacy-subject', kind: 'chapter', title: 'Old chapter' }],
    events: [{ id: 'legacy-event', title: 'Old event', date: today }],
    goals: [{ id: 'legacy-goal', title: 'Old goal', target: today }],
    todos: [{ id: 'legacy-task', title: 'Old task', date: today, done: false }],
    sessions: [{ id: 'legacy-session', date: today, seconds: 60, subjectId: 'legacy-subject' }],
    habits: [{ id: 'legacy-habit', title: 'Old habit', completedDates: [today] }],
  }
  await page.addInitScript((collections) => {
    for (const [name, records] of Object.entries(collections)) {
      localStorage.setItem(`focusflow:${name}`, JSON.stringify(records))
    }
  }, legacy)

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Legacy Account')
  await page.getByPlaceholder('Email address').fill(`legacy-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Move the data on this device into this account?')).toBeVisible()
  await dialog.getByRole('button', { name: 'Move data' }).click()
  await expect(page.getByText('Old task').first()).toBeVisible()

  const accountId = await page.evaluate(() => localStorage.getItem('focusflow:activeAccount'))
  await expect.poll(() => page.evaluate((id) =>
    JSON.parse(localStorage.getItem(`focusflow:account:${id}:outbox`) || '{}'),
  accountId)).toEqual({})
  const stored = await page.evaluate(({ id, names }) => ({
    old: Object.fromEntries(names.map((name) => [name, localStorage.getItem(`focusflow:${name}`)])),
    imported: Object.fromEntries(names.map((name) => [
      name, JSON.parse(localStorage.getItem(`focusflow:account:${id}:${name}`) || '[]'),
    ])),
  }), { id: accountId, names: Object.keys(legacy) })
  for (const name of Object.keys(legacy)) {
    expect(stored.old[name]).toBe(JSON.stringify(legacy[name]))
    expect(stored.imported[name]).toEqual(expect.arrayContaining(
      legacy[name].map((record) => expect.objectContaining(record)),
    ))
  }

  await navigateTo(page, 'Settings')
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Second Account')
  await page.getByPlaceholder('Email address').fill(`second-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await navigateTo(page, 'Settings')
  await expect(page.getByLabel('Full name')).toHaveValue('Second Account')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const secondId = await page.evaluate(() => localStorage.getItem('focusflow:activeAccount'))
  expect(secondId).not.toBe(accountId)
  expect(await page.evaluate((id) =>
    JSON.parse(localStorage.getItem(`focusflow:account:${id}:todos`) || '[]'),
  secondId)).toEqual([])
})

test('uses bearer auth without cookies and retries an import sync failure', async ({ page }) => {
  const legacyTodos = [{ id: 'retry-task', title: 'Retry this task', date: '2027-01-01', done: false }]
  await page.addInitScript((todos) => {
    localStorage.setItem('focusflow:todos', JSON.stringify(todos))
  }, legacyTodos)

  let syncRequests = 0
  let registerAuthMode
  let rejectSync = false
  const bearerHeaders = []
  await page.route('http://127.0.0.1:3300/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = request.headers()
    if (url.pathname === '/register') registerAuthMode = headers['x-auth-mode']
    if (url.pathname === '/sync' && request.method() === 'POST') {
      syncRequests += 1
      bearerHeaders.push(headers.authorization)
      if (rejectSync) {
        await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"temporarily unavailable"}' })
        return
      }
    }
    delete headers.cookie
    await route.continue({ headers })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Retry Import')
  await page.getByPlaceholder('Email address').fill(`retry-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  rejectSync = true
  await dialog.getByRole('button', { name: 'Move data' }).click()
  await expect(page.getByText('Offline, will sync later', { exact: true })).toBeVisible()
  const accountId = await page.evaluate(() => localStorage.getItem('focusflow:activeAccount'))
  await expect.poll(() => page.evaluate((id) =>
    Object.keys(JSON.parse(localStorage.getItem(`focusflow:account:${id}:outbox`) || '{}')).length,
  accountId)).toBeGreaterThan(0)
  expect(await page.evaluate(() => localStorage.getItem('focusflow:todos')))
    .toBe(JSON.stringify(legacyTodos))

  rejectSync = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => page.evaluate((id) =>
    JSON.parse(localStorage.getItem(`focusflow:account:${id}:outbox`) || '{}'),
  accountId)).toEqual({})
  expect(await page.evaluate((id) =>
    JSON.parse(localStorage.getItem(`focusflow:account:${id}:todos`) || '[]')
      .filter((todo) => todo.id === 'retry-task').length,
  accountId)).toBe(1)
  expect(registerAuthMode).toBe('bearer')
  expect(bearerHeaders.length).toBeGreaterThanOrEqual(3)
  expect(bearerHeaders.every((header) => /^Bearer \S+$/.test(header || ''))).toBe(true)
})

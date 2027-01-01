import { test, expect } from './fixtures.js'

const seedOfflineAccount = async (page) => {
  await page.addInitScript(() => {
    const id = 'offline-account'
    const key = (name) => `focusflow:account:${id}:${name}`
    if (!localStorage.getItem('focusflow:activeAccount')) {
      localStorage.setItem('focusflow:activeAccount', id)
      const dateParts = new Intl.DateTimeFormat('en', {
        timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date())
      const part = (type) => dateParts.find((value) => value.type === type).value
      const today = `${part('year')}-${part('month')}-${part('day')}`
      localStorage.setItem(key('user'), JSON.stringify({ id, name: 'Offline User', email: 'offline@example.test' }))
      localStorage.setItem(key('todos'), JSON.stringify([
        { id: 'offline-task', title: 'Saved offline task', date: today, done: false },
      ]))
      localStorage.setItem(key('outbox'), JSON.stringify({
        'todos/offline-task': {
          collection: 'todos',
          id: 'offline-task',
          data: { id: 'offline-task', title: 'Saved offline task', date: today, done: false },
          at: 100,
        },
      }))
      localStorage.setItem(key('cursor'), '0')
    }
  })
}

test('starts with saved account data when the session endpoint returns a server error', async ({ page }) => {
  await seedOfflineAccount(page)
  await page.route('**/session', (route) => route.fulfill({ status: 503, body: 'Unavailable' }))
  await page.route('**/preferences', (route) => route.fulfill({ status: 503, body: 'Unavailable' }))
  await page.route('**/sync', (route) => route.fulfill({ status: 503, body: 'Unavailable' }))

  await page.goto('/')

  await expect(page.getByRole('heading', { name: /Good .*?, Offline!/ })).toBeVisible()
  await expect(page.locator('p[role="status"]')).toContainText('Offline, will sync later')
  await expect(page.getByText('Saved offline task').last()).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: /Good .*?, Offline!/ })).toBeVisible()
  await expect(page.getByText('Saved offline task').last()).toBeVisible()
})

test('keeps the saved account available when the session request has a network failure', async ({ page }) => {
  await seedOfflineAccount(page)
  await page.route('**/session', (route) => route.abort())
  await page.route('**/preferences', (route) => route.abort())
  await page.route('**/sync', (route) => route.abort())

  await page.goto('/')

  await expect(page.getByRole('heading', { name: /Good .*?, Offline!/ })).toBeVisible()
  await expect(page.locator('p[role="status"]')).toContainText('Offline, will sync later')
  await expect(page.getByText('Saved offline task').last()).toBeVisible()
})

test('keeps unsynced account changes in the outbox through logout and refresh', async ({ page }) => {
  await seedOfflineAccount(page)
  await page.route('**/session', (route) => route.fulfill({ status: 503, body: 'Unavailable' }))
  await page.route('**/preferences', (route) => route.fulfill({ status: 503, body: 'Unavailable' }))
  await page.route('**/sync', (route) => route.fulfill({ status: 503, body: 'Unavailable' }))

  await page.goto('/')
  await expect(page.getByText('Saved offline task').last()).toBeVisible()
  const outboxKey = 'focusflow:account:offline-account:outbox'
  const before = await page.evaluate((key) => localStorage.getItem(key), outboxKey)
  expect(JSON.parse(before)['todos/offline-task'].data.title).toBe('Saved offline task')

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('heading', { name: 'Log In' })).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), outboxKey)).toBe(before)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Log In' })).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), outboxKey)).toBe(before)
  expect(JSON.parse(await page.evaluate(() =>
    localStorage.getItem('focusflow:account:offline-account:todos'),
  ))[0].title).toBe('Saved offline task')
})

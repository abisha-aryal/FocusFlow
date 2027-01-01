import { test, expect } from './fixtures.js'

test('imports a JSON backup by adding records without overwriting existing data', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Backup Tester')
  await page.getByPlaceholder('Email address').fill(`backup-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Backup!/ })).toBeVisible()

  const settings = page.getByRole('navigation', { name: 'Main navigation' })
  await settings.getByRole('button', { name: 'Settings' }).click()
  const backupCard = page.locator('.card').filter({ hasText: 'Back up or import your data' })
  const today = await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const value = (type) => parts.find((part) => part.type === type).value
    return `${value('year')}-${value('month')}-${value('day')}`
  })
  const importFile = async (backup, name = 'focusflow-backup.json') => {
    await backupCard.locator('input[type=file]').setInputFiles({
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    })
  }

  await importFile({
    format: 'focusflow-backup',
    version: 1,
    collections: { todos: [{ id: 'existing-id', title: 'Keep this version', date: today, done: false }] },
  })
  await backupCard.getByRole('button', { name: 'Merge data' }).click()
  await expect(backupCard.getByRole('status')).toContainText('1 new records added')

  await importFile({
    assignments: [],
    subjects: [],
    topics: [],
    events: [],
    goals: [],
    todos: [
      { id: 'existing-id', title: 'Do not replace this', date: today, done: false },
      { id: 'new-id', title: 'Imported legacy task', date: today, done: false },
    ],
    sessions: [],
  }, 'focusflow-old-backup.json')
  await backupCard.getByRole('button', { name: 'Merge data' }).click()
  await expect(backupCard.getByRole('status')).toContainText('1 existing records kept unchanged')

  await settings.getByRole('button', { name: 'General Tasks' }).click()
  await expect(page.getByText('Keep this version')).toBeVisible()
  await expect(page.getByText('Imported legacy task')).toBeVisible()
  await expect(page.getByText('Do not replace this')).toHaveCount(0)
})

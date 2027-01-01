import { test, expect } from './fixtures.js'

const register = async (page, name, email) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Log In' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill(name)
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: new RegExp(`Good .*?, ${name.split(' ')[0]}!`) })).toBeVisible()
}

test('registers, persists a login, rejects bad credentials, and logs out', async ({ page }) => {
  const email = `auth-${crypto.randomUUID()}@example.test`
  await register(page, 'Browser Runner', email)
  const sessionCookie = (await page.context().cookies()).find((cookie) => cookie.name === 'focusflow_session')
  expect(sessionCookie?.httpOnly).toBe(true)
  expect(sessionCookie?.expires).toBeGreaterThan(Date.now() / 1000)
  expect(await page.evaluate(() => localStorage.getItem('focusflow:token'))).toBeNull()
  await page.reload()
  await expect(page.getByRole('heading', { name: /Good .*?, Browser!/ })).toBeVisible()
  const calendar = page.locator('.calendar-widget')
  await expect(calendar).toContainText('Nepali & English Calendar')
  const shownDate = await calendar.locator('.calendar-date').innerText()
  await calendar.getByRole('button', { name: 'Previous day' }).click()
  await expect(calendar.locator('.calendar-date')).not.toHaveText(shownDate)
  await calendar.getByRole('button', { name: 'Today' }).click()
  await expect.poll(() => calendar.locator('.calendar-date').innerText()).toBe(shownDate)

  const reopenedContext = await page.context().browser().newContext({
    storageState: await page.context().storageState(),
  })
  try {
    const reopenedPage = await reopenedContext.newPage()
    await reopenedPage.goto('/')
    await expect(reopenedPage.getByRole('heading', { name: /Good .*?, Browser!/ })).toBeVisible()
  } finally {
    await reopenedContext.close()
  }
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect.poll(async () =>
    (await page.context().cookies()).some((cookie) => cookie.name === 'focusflow_session'),
  ).toBe(false)
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill('invalid-password')
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('incorrect')
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await expect(page.getByRole('button', { name: /Browser Runner/ })).toBeVisible()
})

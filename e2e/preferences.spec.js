import { test, expect, navigateTo } from './fixtures.js'

test('syncs profile and theme preferences between separate browser sessions', async ({ page, browser }) => {
  const email = `preferences-${crypto.randomUUID()}@example.test`
  const password = 'safe-test-password'
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Preference Tester')
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill(password)
  await page.getByPlaceholder('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Preference!/ })).toBeVisible()

  await navigateTo(page, 'Settings')
  await page.getByLabel('Full name').fill('Updated Preference Tester')
  await page.getByLabel('Theme').selectOption('dark')
  await page.getByLabel('Time format').selectOption('24h')
  await page.getByLabel('Timezone').selectOption('Asia/Kathmandu')
  await page.getByLabel('School-day free from').fill('15:30')
  await page.getByLabel('Study length (minutes)').fill('30')
  await page.getByLabel('Break length (minutes)').fill('10')
  await page.getByLabel('Schedule assignments due within (days)').fill('5')
  await page.getByLabel('Reminders').uncheck()
  await page.getByRole('button', { name: 'Save preferences' }).click()
  await expect(page.locator('.settings-save').getByRole('status')).toContainText('saved')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.card').first()).toHaveCSS('background-color', 'rgb(44, 35, 30)')
  await expect(page.getByLabel('Full name')).toHaveCSS('background-color', 'rgb(52, 41, 34)')
  await expect(page.getByText(email, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()

  const secondContext = await browser.newContext()
  try {
    const secondPage = await secondContext.newPage()
    await secondPage.goto('/')
    await secondPage.getByPlaceholder('Email address').fill(email)
    await secondPage.getByPlaceholder('Password', { exact: true }).fill(password)
    await secondPage.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(secondPage.locator('html')).toHaveAttribute('data-theme', 'dark')
    await navigateTo(secondPage, 'Settings')
    await expect(secondPage.getByLabel('Full name')).toHaveValue('Updated Preference Tester')
    await expect(secondPage.getByLabel('Theme')).toHaveValue('dark')
  } finally {
    await secondContext.close()
  }

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.locator('.auth-page')).toHaveCSS('background-color', 'rgb(31, 25, 22)')
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await navigateTo(page, 'Dashboard')
  await expect(page.getByRole('heading', { name: /Good .*?, Updated!/ })).toBeVisible()
  await navigateTo(page, 'Settings')

  await expect(page.getByLabel('Full name')).toHaveValue('Updated Preference Tester')
  await expect(page.getByLabel('Theme')).toHaveValue('dark')
  await expect(page.getByLabel('Time format')).toHaveValue('24h')
  await expect(page.getByLabel('Timezone')).toHaveValue('Asia/Kathmandu')
  await expect(page.getByLabel('School-day free from')).toHaveValue('15:30')
  await expect(page.getByLabel('Study length (minutes)')).toHaveValue('30')
  await expect(page.getByLabel('Break length (minutes)')).toHaveValue('10')
  await expect(page.getByLabel('Schedule assignments due within (days)')).toHaveValue('5')
  await expect(page.getByLabel('Reminders')).not.toBeChecked()
})

test('keeps preferences locally when offline, retries them, and refreshes an open session', async ({ page, browser }) => {
  test.setTimeout(60000)
  const email = `offline-preferences-${crypto.randomUUID()}@example.test`
  const password = 'safe-test-password'
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Offline Settings User')
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill(password)
  await page.getByPlaceholder('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Offline!/ })).toBeVisible()
  await navigateTo(page, 'Settings')

  await page.route('**/preferences', (route) =>
    route.request().method() === 'PUT' ? route.abort() : route.continue())
  await page.getByLabel('Full name').fill('Offline Saved Name')
  await page.getByLabel('Theme').selectOption('dark')
  await page.getByRole('button', { name: 'Save preferences' }).click()
  await expect(page.locator('.settings-save').getByRole('status'))
    .toContainText('Saved on this device')

  const accountId = await page.evaluate(() => localStorage.getItem('focusflow:activeAccount'))
  await expect.poll(() => page.evaluate((id) => {
    const queue = JSON.parse(localStorage.getItem(`focusflow:account:${id}:outbox`) || '{}')
    return queue.preferences?.data?.name
  }, accountId)).toBe('Offline Saved Name')
  expect(await page.evaluate((id) =>
    JSON.parse(localStorage.getItem(`focusflow:account:${id}:user`)).name,
  accountId)).toBe('Offline Saved Name')

  await page.unroute('**/preferences')
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => page.evaluate((id) => {
    const queue = JSON.parse(localStorage.getItem(`focusflow:account:${id}:outbox`) || '{}')
    return Boolean(queue.preferences)
  }, accountId), { timeout: 15000 }).toBe(false)

  const secondContext = await browser.newContext()
  try {
    const secondPage = await secondContext.newPage()
    await secondPage.goto('/')
    await secondPage.getByPlaceholder('Email address').fill(email)
    await secondPage.getByPlaceholder('Password', { exact: true }).fill(password)
    await secondPage.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(secondPage.locator('html')).toHaveAttribute('data-theme', 'dark')
    await navigateTo(secondPage, 'Settings')
    await expect(secondPage.getByLabel('Full name')).toHaveValue('Offline Saved Name')

    await secondPage.getByLabel('Full name').fill('Phone Updated Name')
    await secondPage.getByRole('button', { name: 'Save preferences' }).click()
    await expect(secondPage.locator('.settings-save').getByRole('status')).toContainText('saved')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByLabel('Full name')).toHaveValue('Phone Updated Name', { timeout: 10000 })
  } finally {
    await secondContext.close()
  }
})

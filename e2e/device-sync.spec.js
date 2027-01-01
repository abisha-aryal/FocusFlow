import { test, expect } from './fixtures.js'

const createAccount = async (page, email) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Two Device User')
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await page.locator('.desktop-nav').getByRole('button', { name: 'Dashboard' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Two!/ })).toBeVisible()
}

test('syncs new to-dos in both directions between two signed-in devices', async ({ page, browser }) => {
  const email = `two-device-${crypto.randomUUID()}@example.test`
  await createAccount(page, email)

  const firstNavigation = page.getByRole('navigation', { name: 'Main navigation' })
  await firstNavigation.getByRole('button', { name: 'To-Do List' }).click()
  await page.getByRole('button', { name: 'Add to-do' }).click()
  await page.getByLabel('To-do').fill('Laptop reading list')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await firstNavigation.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect(page.locator('main')).toContainText('Synced at')

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const phone = await phoneContext.newPage()
    await phone.goto('/')
    await phone.getByPlaceholder('Email address').fill(email)
    await phone.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
    await phone.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(phone.getByRole('heading', { name: /Good .*?, Two!/ })).toBeVisible()
    const phoneToken = await phone.evaluate(() => {
      const id = localStorage.getItem('focusflow:activeAccount')
      return localStorage.getItem(`focusflow:account:${id}:token`)
    })
    expect(phoneToken).toBeTruthy()

    const phoneNavigation = phone.getByRole('navigation', { name: 'Main navigation' })
    await phoneNavigation.getByRole('button', { name: 'Tasks' }).click()
    await expect(phone.getByText('Laptop reading list', { exact: true })).toBeVisible()
    await phone.getByRole('button', { name: 'Add to-do' }).click()
    await phone.getByLabel('To-do').fill('Phone study notes')
    await phone.getByRole('button', { name: 'Add', exact: true }).click()
    await phoneNavigation.getByRole('button', { name: 'More' }).click()
    await phone.getByRole('button', { name: 'Settings' }).click()
    await phone.getByRole('button', { name: 'Sync now' }).click()
    await expect(phone.locator('main')).toContainText('Synced at')

    await page.getByRole('button', { name: 'Sync now' }).click()
    await expect(page.locator('main')).toContainText('Synced at')
    await firstNavigation.getByRole('button', { name: 'To-Do List' }).click()
    await expect(page.getByText('Phone study notes', { exact: true })).toBeVisible()
    await expect(page.getByText('Laptop reading list', { exact: true })).toBeVisible()
    const laptopToken = await page.evaluate(() => {
      const id = localStorage.getItem('focusflow:activeAccount')
      return localStorage.getItem(`focusflow:account:${id}:token`)
    })
    expect(laptopToken).toBeTruthy()
    expect(phoneToken).not.toBe(laptopToken)
  } finally {
    await phoneContext.close()
  }
})

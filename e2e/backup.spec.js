import { test, expect } from './fixtures.js'

test('keeps account and sync settings without backup or import controls', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Settings Tester')
  await page.getByPlaceholder('Email address').fill(`settings-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()

  await page.locator('.desktop-nav')
    .getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByText('Use on laptop and phone')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sync now' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  await expect(page.getByText(/back up or import/i)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Export my data|Merge data/ })).toHaveCount(0)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
})

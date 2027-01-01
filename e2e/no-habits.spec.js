import { test, expect } from './fixtures.js'

test('habits are not reachable in desktop or mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('No Habits Tester')
  await page.getByPlaceholder('Email address').fill(`no-habits-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await page.getByRole('button', { name: 'Tasks', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'To-Do List' })).toBeVisible()
  await expect(page.locator('.mobile-nav').getByText('Habits')).toHaveCount(0)

  await page.getByRole('button', { name: 'More', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'More' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Habits' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Activities' })).toBeVisible()
})

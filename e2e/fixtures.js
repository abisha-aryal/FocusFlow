import { test as base, expect } from '@playwright/test'

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await use(page)
    expect(errors, 'uncaught browser errors').toEqual([])
  },
})

export async function navigateTo(page, route) {
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  const bottomRoutes = new Set(['Dashboard', 'Schedule', 'Tasks', 'Focus', 'More'])
  if (bottomRoutes.has(route)) {
    await navigation.getByRole('button', { name: route }).click()
    return
  }

  await navigation.getByRole('button', { name: 'More' }).click()
  if (route.startsWith('Review')) {
    await page.getByRole('button', { name: 'History' }).click()
    const tab = route.replace('Review', '') || 'Overview'
    await page.getByRole('tab', { name: tab }).click()
    return
  }

  const moreLabels = {
    Study: 'My Learning',
    Settings: 'Settings',
    Assignments: 'Assignments',
    Activities: 'Activities',
    History: 'History',
    'Learning goals': 'Learning goals',
  }
  await page.getByRole('button', { name: moreLabels[route] || route, exact: true }).click()
}

export { expect }

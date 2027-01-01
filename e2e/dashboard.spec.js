import { test, expect, navigateTo } from './fixtures.js'

test('shares bottom navigation and dashboard order across desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Dashboard Tester')
  await page.getByPlaceholder('Email address').fill(`dashboard-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()

  await expect(page.getByRole('heading', { name: /Good (Morning|Afternoon|Evening), Dashboard!/ })).toBeVisible()
  await expect(page.getByText("Let's make today productive.")).toHaveCount(0)
  await expect(page.getByText("Today's Schedule")).toBeVisible()
  await expect(page.getByText('Quick Actions')).toBeVisible()
  await expect(page.getByText('My Tasks')).toHaveCount(0)
  await expect(page.getByText('Review & Analytics')).toBeVisible()
  await expect(page.getByText(/holiday|location/i)).toHaveCount(0)
  await expect(page.locator('.desktop-nav')).toHaveCount(0)
  await expect(page.locator('.mobile-nav')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Schedule' })).toBeVisible()
  const desktopStyle = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    const navigation = getComputedStyle(document.querySelector('.mobile-nav').parentElement)
    const top = (selector) => document.querySelector(selector).getBoundingClientRect().top
    return {
      accent: root.getPropertyValue('--accent').trim(),
      pageBackground: root.backgroundColor,
      navigationPosition: navigation.position,
      cardTops: ['.calendar-widget', '.mobile-now-next', '.schedule-card', '.stat-grid', '.quick-card', '.analytics-card']
        .map(top),
    }
  })
  expect(desktopStyle.accent).toBe('#96593b')
  expect(desktopStyle.pageBackground).toBe('rgb(245, 238, 228)')
  expect(desktopStyle.navigationPosition).toBe('fixed')
  expect(desktopStyle.cardTops).toEqual([...desktopStyle.cardTops].sort((a, b) => a - b))

  await navigateTo(page, 'ReviewInsights')
  await expect(page.getByRole('tab', { name: 'Insights' })).toHaveAttribute('aria-selected', 'true')
  await navigateTo(page, 'Dashboard')

  const desktopWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(desktopWidth).toBeLessThanOrEqual(1440)
  await page.screenshot({ path: 'test-results/dashboard-desktop.png', fullPage: true })

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.mobile-nav')).toBeVisible()
  await expect(page.locator('.mobile-now-next')).toBeVisible()
  const mobileLayout = await page.evaluate(() => {
    const top = (selector) => document.querySelector(selector).getBoundingClientRect().top
    return {
      width: document.documentElement.scrollWidth,
      calendar: top('.calendar-widget'),
      nowNext: top('.mobile-now-next'),
      schedule: top('.schedule-card'),
      labels: [...document.querySelectorAll('.mobile-nav button span')].map((element) => element.textContent.trim()),
    }
  })
  expect(mobileLayout.width).toBeLessThanOrEqual(390)
  expect(mobileLayout.calendar).toBeLessThan(mobileLayout.nowNext)
  expect(mobileLayout.nowNext).toBeLessThan(mobileLayout.schedule)
  await expect(page.getByText('My Tasks')).toHaveCount(0)
  expect(mobileLayout.labels).toEqual(['Today', 'Plan', 'Tasks', 'Focus', 'More'])
  await page.screenshot({ path: 'test-results/dashboard-mobile-390.png', fullPage: true })
})

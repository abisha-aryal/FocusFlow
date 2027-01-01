import { test, expect } from './fixtures.js'

const signUp = async (page, name = 'Planner Tester', email = `planner-${crypto.randomUUID()}@example.test`) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill(name)
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await page.locator('.desktop-nav').getByRole('button', { name: 'Dashboard' }).click()
  await expect(page.getByRole('heading', { name: new RegExp(`Good .*?, ${name.split(' ')[0]}!`) })).toBeVisible()
  return email
}

const todayKey = (page) => page.evaluate(() => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const value = (type) => parts.find((part) => part.type === type).value
  return `${value('year')}-${value('month')}-${value('day')}`
})

test('plans learning and assignment work once, manages activities separately, and starts focus', async ({ page }) => {
  await signUp(page)
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })

  await navigation.getByRole('button', { name: 'My Learning' }).click()
  await page.getByRole('textbox', { name: 'New subject' }).fill('Database Systems')
  await page.getByRole('button', { name: 'Add subject' }).click()
  await page.getByRole('button', { name: 'Add topic' }).click()
  const topicForm = page.locator('.study-node-form')
  await topicForm.getByLabel('Topic title').fill('Relational model')
  await topicForm.getByLabel('Study day').fill(await todayKey(page))
  await topicForm.getByLabel('Study time').fill('09:00')
  await topicForm.getByLabel('Notes').fill('Read normalization notes')
  await topicForm.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Read normalization notes')).toBeVisible()

  await navigation.getByRole('button', { name: 'Assignments' }).click()
  await page.getByRole('button', { name: 'Add assignment' }).click()
  await page.getByLabel('Subject').selectOption({ label: 'Database Systems' })
  const dueToday = page.locator('.field-with-action').filter({ has: page.getByLabel('Due date') })
  await dueToday.getByRole('button', { name: 'Today' }).click()
  await page.getByLabel('Due time').fill('16:00')
  await page.getByLabel('Suggested work date (optional)').fill(await todayKey(page))
  await page.getByLabel('Suggested work start time (optional)').fill('10:00')
  await page.getByLabel('Suggested work end time (optional)').fill('10:25')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  const assignment = page.locator('.card.item').filter({ hasText: 'Database Systems' })
  await expect(assignment).toBeVisible()
  await expect(assignment.getByText('Work time:')).toBeVisible()

  await navigation.getByRole('button', { name: 'Planner', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'This Week' })).toBeVisible()
  const plannedDay = page.locator('.planner-date-section')
  await expect(plannedDay.getByText('Database Systems · Relational model')).toBeVisible()
  await expect(plannedDay.getByText('Planned work')).toBeVisible()
  await expect(plannedDay.getByText('Deadline')).toBeVisible()

  await navigation.getByRole('button', { name: 'Activities' }).click()
  await page.getByRole('button', { name: 'Add activity' }).click()
  await page.getByLabel('Activity').fill('Project presentation')
  await page.getByLabel('Date').fill(await todayKey(page))
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Project presentation', { exact: true })).toBeVisible()
  await navigation.getByRole('button', { name: 'Planner', exact: true }).click()
  await expect(page.locator('.planner-date-section').getByText('Project presentation')).toBeVisible()

  await navigation.getByRole('button', { name: 'Assignments' }).click()
  await page.getByRole('button', { name: 'Start working' }).click()
  await expect(page.getByLabel('Subject or task')).toHaveValue('Database Systems')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()

  const reviewNavigation = page.locator('.desktop-nav')
  await reviewNavigation.getByRole('button', { name: 'Tasks', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tasks and learning' })).toBeVisible()
  await expect(page.getByText('Database Systems')).toBeVisible()
  await reviewNavigation.getByRole('button', { name: 'Subjects', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'By subject' })).toBeVisible()
  await expect(page.getByText('Database Systems').last()).toBeVisible()
})

test('keeps each account separate and offers one undated to-do list', async ({ page }) => {
  const alphaEmail = await signUp(page, 'Account Alpha', `alpha-${crypto.randomUUID()}@example.test`)
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })

  await navigation.getByRole('button', { name: 'To-Do List' }).click()
  await page.getByRole('button', { name: 'Add to-do' }).click()
  await expect(page.getByLabel('To-do')).toBeVisible()
  await expect(page.locator('input[type=date], input[type=time]')).toHaveCount(0)
  await page.getByLabel('To-do').fill('Alpha private work')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Alpha private work', { exact: true })).toBeVisible()

  await navigation.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await signUp(page, 'Account Beta', `beta-${crypto.randomUUID()}@example.test`)
  await page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'To-Do List' }).click()
  await expect(page.getByText('Alpha private work', { exact: true })).toHaveCount(0)

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByPlaceholder('Email address').fill(alphaEmail)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'To-Do List' }).click()
  await expect(page.getByText('Alpha private work', { exact: true })).toBeVisible()
})

test('automatically schedules a planned learning topic and keeps it in Planner', async ({ page }) => {
  await signUp(page)
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await navigation.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('School-day free from').fill('00:00')
  await page.getByLabel('School-day free until').fill('23:59')
  await page.getByLabel('Holiday free from').fill('00:00')
  await page.getByLabel('Holiday free until').fill('23:59')
  await page.getByRole('button', { name: 'Save preferences' }).click()
  await expect(page.locator('.settings-save').getByRole('status')).toContainText('saved')

  await navigation.getByRole('button', { name: 'My Learning' }).click()
  await page.getByRole('textbox', { name: 'New subject' }).fill('Physics')
  await page.getByRole('button', { name: 'Add subject' }).click()
  await page.getByRole('button', { name: 'Add topic' }).click()
  await page.locator('.study-node-form').getByLabel('Topic title').fill('Motion')
  await page.locator('.study-node-form').getByRole('button', { name: 'Today' }).click()
  await page.locator('.study-node-form').getByRole('button', { name: 'Save', exact: true }).click()

  await navigation.getByRole('button', { name: 'Dashboard' }).click()
  const schedule = page.locator('.schedule-card')
  await expect(schedule.getByText('Motion')).toBeVisible()
  await expect(schedule.getByText(/\d{1,2}:\d{2} (AM|PM)/)).toBeVisible()
  await schedule.getByRole('button', { name: 'Rearrange' }).click()
  await navigation.getByRole('button', { name: 'My Learning' }).click()
  await expect(page.locator('.study-tree-node').filter({ has: page.getByLabel('Complete Motion') })
    .getByText(/\d{1,2}:\d{2} (AM|PM)/)).toBeVisible()
  await navigation.getByRole('button', { name: 'Planner', exact: true }).click()
  await expect(page.getByText('Physics · Motion', { exact: true })).toBeVisible()
})

import { test, expect } from './fixtures.js'

test('organizes topics and notes by subject, schedules them, and supports reordering', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Learning Tester')
  await page.getByPlaceholder('Email address').fill(`learning-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Learning!/ })).toBeVisible()

  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await navigation.getByRole('button', { name: 'My Learning' }).click()
  await page.getByRole('textbox', { name: 'New subject' }).fill('Java')
  await page.getByRole('button', { name: 'Add subject' }).click()

  await page.getByRole('button', { name: 'Add topic' }).click()
  const topicForm = page.locator('.study-node-form')
  await topicForm.getByLabel('Topic title').fill('Variables')
  await topicForm.getByLabel('Notes').fill('Read declarations and scope')
  await topicForm.getByLabel('Study day').fill(await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const value = (type) => parts.find((part) => part.type === type).value
    return `${value('year')}-${value('month')}-${value('day')}`
  }))
  await topicForm.getByLabel('Study time').fill('09:00')
  await topicForm.getByLabel('End time').fill('09:30')
  await topicForm.getByRole('button', { name: 'Save', exact: true }).click()

  const variables = page.locator('.study-tree > .study-tree-node')
    .filter({ has: page.getByLabel('Complete Variables') })
  await variables.getByRole('button', { name: 'Add subtopic' }).click()
  const subtopicForm = variables.locator('.study-node-form')
  await subtopicForm.getByLabel('Subtopic title').fill('UI')
  await subtopicForm.getByLabel('Notes').fill('Review Swing layouts')
  await subtopicForm.getByLabel('Study day').fill(await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const value = (type) => parts.find((part) => part.type === type).value
    return `${value('year')}-${value('month')}-${value('day')}`
  }))
  await subtopicForm.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Review Swing layouts')).toBeVisible()

  await page.getByRole('button', { name: 'Add topic' }).click()
  await page.locator('.study-node-form').getByLabel('Topic title').fill('Strings')
  await page.locator('.study-node-form').getByRole('button', { name: 'Save', exact: true }).click()
  const strings = page.locator('.study-tree > .study-tree-node')
    .filter({ has: page.getByLabel('Complete Strings') })
  await strings.getByRole('button', { name: 'Move Strings up' }).click()
  await expect(page.locator('.study-tree > .study-tree-node').first()).toContainText('Strings')

  await variables.getByRole('button', { name: 'Edit Variables' }).click()
  const editForm = variables.locator('.study-node-form')
  await expect(editForm.getByLabel('Study time')).toHaveValue('09:00')
  await editForm.getByLabel('Notes').fill('Read declarations, scope, and examples')
  await editForm.getByRole('button', { name: 'Save', exact: true }).click()
  await page.reload()
  await expect(page.getByText('Read declarations, scope, and examples')).toBeVisible()
  await expect(page.getByText('Review Swing layouts')).toBeVisible()

  await navigation.getByRole('button', { name: 'Planner', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'This Week' })).toBeVisible()
  const plannerEntries = page.locator('.planner-date-section')
  await expect(plannerEntries.getByText('Java · Variables', { exact: true })).toBeVisible()
  await expect(plannerEntries.getByText('Java · UI', { exact: true })).toBeVisible()
})

test('keeps imported task, subject, assignment, and learning records in the new views', async ({ page }) => {
  const today = await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const value = (type) => parts.find((part) => part.type === type).value
    return `${value('year')}-${value('month')}-${value('day')}`
  })
  const legacy = {
    subjects: [{ id: 'kept-subject', name: 'Existing Java' }],
    topics: [
      { id: 'kept-chapter', subjectId: 'kept-subject', kind: 'chapter', title: 'Collections' },
      { id: 'kept-topic', subjectId: 'kept-subject', parentId: 'kept-chapter', kind: 'topic', title: 'Lists' },
      { id: 'kept-flat-topic', subjectId: 'kept-subject', topic: 'Streams', notes: 'Read stream basics' },
    ],
    assignments: [{ id: 'kept-assignment', title: 'Old report', subject: 'Existing Java', due: today, status: 'Pending' }],
    todos: [{ id: 'kept-todo', title: 'Old saved task', date: today, done: false }],
  }
  await page.addInitScript((collections) => {
    for (const [name, records] of Object.entries(collections)) {
      localStorage.setItem(`focusflow:${name}`, JSON.stringify(records))
    }
  }, legacy)

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Existing Data Tester')
  await page.getByPlaceholder('Email address').fill(`existing-${crypto.randomUUID()}@example.test`)
  await page.getByPlaceholder('Password', { exact: true }).fill('safe-test-password')
  await page.getByPlaceholder('Confirm password').fill('safe-test-password')
  await page.getByRole('button', { name: 'Create Account' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Move data' }).click()

  const stored = await page.evaluate((names) => Object.fromEntries(names.map((name) =>
    [name, localStorage.getItem(`focusflow:${name}`)])), Object.keys(legacy))
  for (const [name, records] of Object.entries(legacy)) {
    expect(stored[name]).toBe(JSON.stringify(records))
  }

  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await navigation.getByRole('button', { name: 'To-Do List' }).click()
  await expect(page.getByText('Old saved task', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add to-do' })).toBeVisible()

  await navigation.getByRole('button', { name: 'My Learning' }).click()
  await expect(page.getByText('Collections', { exact: true })).toBeVisible()
  await expect(page.getByText('Lists', { exact: true })).toBeVisible()
  await expect(page.getByText('Streams', { exact: true })).toBeVisible()
  const collections = page.locator('.study-tree-node')
    .filter({ has: page.getByLabel('Complete Collections') })
  await collections.getByRole('button', { name: 'Add subtopic' }).first().click()
  await collections.locator('.study-node-form').getByLabel('Subtopic title').fill('Maps')
  await collections.locator('.study-node-form').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Maps', { exact: true })).toBeVisible()

  await navigation.getByRole('button', { name: 'Assignments' }).click()
  await expect(page.getByText('Existing Java', { exact: true })).toBeVisible()
  const accountId = await page.evaluate(() => localStorage.getItem('focusflow:activeAccount'))
  const savedAssignment = await page.evaluate((id) =>
    JSON.parse(localStorage.getItem(`focusflow:account:${id}:assignments`) || '[]')
      .find((assignment) => assignment.id === 'kept-assignment'),
  accountId)
  expect(savedAssignment.title).toBe('Old report')
})

import { test, expect, navigateTo } from './fixtures.js'

const waitForOutboxToClear = (page) => expect.poll(() => page.evaluate(() => {
  const id = localStorage.getItem('focusflow:activeAccount')
  const outbox = localStorage.getItem(`focusflow:account:${id}:outbox`)
  return Object.keys(outbox ? JSON.parse(outbox) : {}).length
}), { timeout: 15000 }).toBe(0)

test('syncs every server-backed collection to a separate device without losing old cursor history', async ({ page, browser }) => {
  test.setTimeout(90000)
  const email = `all-collections-${crypto.randomUUID()}@example.test`
  const password = 'safe-test-password'

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Collection Tester')
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill(password)
  await page.getByPlaceholder('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Collection!/ })).toBeVisible()

  const date = await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const value = (type) => parts.find((part) => part.type === type).value
    return `${value('year')}-${value('month')}-${value('day')}`
  })
  const subject = { id: 'sync-subject', name: 'Java' }
  const records = {
    subjects: [subject],
    topics: [
      { id: 'sync-chapter', subjectId: subject.id, kind: 'chapter', title: 'Variables' },
      {
        id: 'sync-topic', subjectId: subject.id, parentId: 'sync-chapter', kind: 'topic',
        title: 'Strings', notes: 'Read about string values', date, time: '09:00',
      },
    ],
    assignments: [{
      id: 'sync-assignment', subjectId: subject.id, title: 'Java homework', due: date,
      time: '12:00', workDate: date, workTime: '10:00', workEnd: '10:30',
    }],
    events: [{ id: 'sync-event', title: 'Project meeting', date, time: '13:00', category: 'Project' }],
    goals: [{ id: 'sync-goal', title: 'Finish Java basics', target: date, progress: 40 }],
    todos: [{ id: 'sync-todo', title: 'Review notes', date, time: '08:00', done: false }],
    sessions: [{ id: 'sync-session', date, seconds: 300, subjectId: subject.id }],
    habits: [{ id: 'sync-habit', title: 'Daily practice', targetDays: 5, completedDates: [date] }],
  }
  const accountId = await page.evaluate((collections) => {
    const id = localStorage.getItem('focusflow:activeAccount')
    const outbox = {}
    let at = Date.now()
    for (const [collection, items] of Object.entries(collections)) {
      localStorage.setItem(`focusflow:account:${id}:${collection}`, JSON.stringify(items))
      for (const item of items) {
        outbox[`${collection}/${item.id}`] = { collection, id: item.id, data: item, at: at++ }
      }
    }
    localStorage.setItem(`focusflow:account:${id}:outbox`, JSON.stringify(outbox))
    window.dispatchEvent(new StorageEvent('storage', {
      key: `focusflow:account:${id}:outbox`, newValue: JSON.stringify(outbox),
    }))
    window.dispatchEvent(new Event('focus'))
    return id
  }, records)
  await waitForOutboxToClear(page)

  const secondContext = await browser.newContext()
  try {
    const secondPage = await secondContext.newPage()
    await secondPage.addInitScript((id) => {
      localStorage.setItem('focusflow:activeAccount', id)
      localStorage.setItem(`focusflow:account:${id}:cursor`, '999999')
    }, accountId)
    await secondPage.goto('/')
    await secondPage.getByPlaceholder('Email address').fill(email)
    await secondPage.getByPlaceholder('Password', { exact: true }).fill(password)
    await secondPage.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(secondPage.getByRole('heading', { name: /Good .*?, Collection!/ })).toBeVisible()
    await expect.poll(() => secondPage.evaluate((id) =>
      Number(localStorage.getItem(`focusflow:account:${id}:cursor`) || 0),
    accountId), { timeout: 15000 }).toBeGreaterThan(0)

    const synced = await secondPage.evaluate(({ id, names }) => Object.fromEntries(names.map((name) => [
      name, JSON.parse(localStorage.getItem(`focusflow:account:${id}:${name}`) || '[]'),
    ])), { id: accountId, names: Object.keys(records) })
    expect(synced.subjects).toEqual(expect.arrayContaining([expect.objectContaining({ id: subject.id, name: 'Java' })]))
    expect(synced.topics).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'sync-topic', title: 'Strings', notes: 'Read about string values', date }),
    ]))
    expect(synced.assignments).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'sync-assignment', due: date, workDate: date, workTime: '10:00' }),
    ]))
    expect(synced.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'sync-event', title: 'Project meeting', date, time: '13:00' }),
    ]))
    expect(synced.goals).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sync-goal', progress: 40 })]))
    expect(synced.todos).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sync-todo', title: 'Review notes' })]))
    expect(synced.sessions).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sync-session', seconds: 300 })]))
    expect(synced.habits).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'sync-habit', completedDates: [date], targetDays: 5 }),
    ]))

    await navigateTo(secondPage, 'Schedule')
    await expect(secondPage.locator('.planner-date-section').getByText('Java · Strings')).toBeVisible()
    await expect(secondPage.locator('.planner-date-section').getByText('Project meeting')).toBeVisible()
    await expect(secondPage.locator('.planner-date-section').getByText('Java homework').first()).toBeVisible()
    await expect(secondPage.locator('.planner-date-section').getByText('Review notes')).toBeVisible()
  } finally {
    await secondContext.close()
  }
})

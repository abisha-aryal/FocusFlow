import { test, expect } from './fixtures.js'

const createAccount = async (page, email, password) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign Up' }).click()
  await page.getByPlaceholder('Full Name').fill('Two Device User')
  await page.getByPlaceholder('Email address').fill(email)
  await page.getByPlaceholder('Password', { exact: true }).fill(password)
  await page.getByPlaceholder('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await page.locator('.desktop-nav').getByRole('button', { name: 'Dashboard' }).click()
  await expect(page.getByRole('heading', { name: /Good .*?, Two!/ })).toBeVisible()
}

const waitForOutboxToClear = (page) => expect.poll(() => page.evaluate(() => {
  const id = localStorage.getItem('focusflow:activeAccount')
  const outbox = localStorage.getItem(`focusflow:account:${id}:outbox`)
  return Object.keys(outbox ? JSON.parse(outbox) : {}).length
}), { timeout: 10000 }).toBe(0)

const refreshOnFocus = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))

test('syncs add, edit, complete, and delete across two signed-in devices', async ({ page, browser }) => {
  test.setTimeout(60000)
  const email = `two-device-${crypto.randomUUID()}@example.test`
  const password = `test-${crypto.randomUUID()}!`
  await createAccount(page, email, password)

  const firstNavigation = page.getByRole('navigation', { name: 'Main navigation' })
  await firstNavigation.getByRole('button', { name: 'To-Do List' }).click()
  await page.getByRole('button', { name: 'Add to-do' }).click()
  await page.getByLabel('To-do').fill('Laptop reading list')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Laptop reading list', { exact: true })).toBeVisible()
  await waitForOutboxToClear(page)

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const phone = await phoneContext.newPage()
    await phone.goto('/')
    await phone.getByPlaceholder('Email address').fill(email)
    await phone.getByPlaceholder('Password', { exact: true }).fill(password)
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

    const laptopItem = page.locator('.card.item').filter({ hasText: 'Laptop reading list' })
    await laptopItem.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('To-do').fill('Laptop revised list')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await waitForOutboxToClear(page)
    await refreshOnFocus(phone)
    await expect(phone.getByText('Laptop revised list', { exact: true })).toBeVisible()
    await expect(phone.getByText('Laptop reading list', { exact: true })).toHaveCount(0)

    await page.getByLabel('Complete Laptop revised list').check()
    await waitForOutboxToClear(page)
    await refreshOnFocus(phone)
    await expect(phone.getByLabel('Complete Laptop revised list')).toBeChecked()

    page.once('dialog', (dialog) => dialog.accept())
    await page.locator('.card.item').filter({ hasText: 'Laptop revised list' })
      .getByRole('button', { name: 'Delete' }).click()
    await waitForOutboxToClear(page)
    await refreshOnFocus(phone)
    await expect(phone.getByText('Laptop revised list', { exact: true })).toHaveCount(0)

    await phone.getByRole('button', { name: 'Add to-do' }).click()
    await phone.getByLabel('To-do').fill('Phone study notes')
    await phone.getByRole('button', { name: 'Add', exact: true }).click()
    await waitForOutboxToClear(phone)
    await refreshOnFocus(page)
    await expect(page.getByText('Phone study notes', { exact: true })).toBeVisible()

    await page.route('**/sync', (route) => route.abort())
    await page.getByRole('button', { name: 'Add to-do' }).click()
    await page.getByLabel('To-do').fill('Saved until internet returns')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect.poll(() => page.evaluate(() => {
      const id = localStorage.getItem('focusflow:activeAccount')
      const outbox = localStorage.getItem(`focusflow:account:${id}:outbox`)
      return Object.keys(outbox ? JSON.parse(outbox) : {}).length
    })).toBeGreaterThan(0)
    await page.unroute('**/sync')
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await waitForOutboxToClear(page)
    await refreshOnFocus(phone)
    await expect(phone.getByText('Saved until internet returns', { exact: true })).toBeVisible()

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

test('queues a focus refresh that arrives during an in-flight sync', async ({ page, browser }) => {
  test.setTimeout(60000)
  const email = `sync-race-${crypto.randomUUID()}@example.test`
  const password = `test-${crypto.randomUUID()}!`
  await createAccount(page, email, password)

  let releaseResponse
  let notifyResponseReady
  const responseReady = new Promise((resolve) => { notifyResponseReady = resolve })
  const holdResponse = new Promise((resolve) => { releaseResponse = resolve })
  let holdNextSync = true
  await page.route('**/sync', async (route) => {
    if (!holdNextSync) {
      await route.continue()
      return
    }
    holdNextSync = false
    const response = await route.fetch()
    notifyResponseReady()
    await holdResponse
    await route.fulfill({ response })
  })

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const phone = await phoneContext.newPage()
    await phone.goto('/')
    await phone.getByPlaceholder('Email address').fill(email)
    await phone.getByPlaceholder('Password', { exact: true }).fill(password)
    await phone.getByRole('button', { name: 'Log In', exact: true }).click()
    await expect(phone.getByRole('heading', { name: /Good .*?, Two!/ })).toBeVisible()
    await phone.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Tasks' }).click()

    await refreshOnFocus(page)
    await responseReady

    await phone.getByRole('button', { name: 'Add to-do' }).click()
    await phone.getByLabel('To-do').fill('Arrived during refresh')
    await phone.getByRole('button', { name: 'Add', exact: true }).click()
    await waitForOutboxToClear(phone)
    await refreshOnFocus(page)
    releaseResponse()

    await expect(page.locator('.schedule-card').getByText('Arrived during refresh', { exact: true }))
      .toBeVisible({ timeout: 10000 })
  } finally {
    releaseResponse()
    await phoneContext.close()
  }
})

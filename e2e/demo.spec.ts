import { expect, test } from '@playwright/test'

test('add an account and an item, then switch it off', async ({ page }) => {
  const problems: string[] = []
  const apiRequests: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api')) apiRequests.push(request.url())
  })

  const response = await page.goto('/demo')
  expect(response?.headers()['content-security-policy']).toContain("default-src 'none'")
  const dialog = page.getByRole('dialog')

  await page.getByRole('button', { name: 'Add account' }).click()
  await dialog.getByLabel('Name').fill('Spare money')
  await dialog.getByLabel('Balance').fill('1,250.50')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Edit Spare money' })).toBeVisible()

  await page.getByRole('button', { name: 'Add item' }).click()
  await dialog.getByLabel('Name').fill('New bicycle')
  await dialog.getByLabel('From account').selectOption({ label: 'Spare money (EUR)' })
  await dialog.getByLabel('Amount').fill('400')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('row', { name: 'New bicycle' })).toContainText('−400 EUR')

  const secondLine = page.getByText('Total with everything on')
  await expect(secondLine).toHaveCount(0)
  await page.getByRole('switch', { name: 'Include New bicycle' }).click({ force: true })
  await expect(secondLine).toBeVisible()

  const stored = await page.evaluate(`Promise.all([
    localStorage.length,
    sessionStorage.length,
    navigator.serviceWorker.getRegistrations().then((list) => list.length),
  ])`)
  expect(stored).toEqual([0, 0, 0])
  expect(apiRequests).toEqual([])
  expect(problems).toEqual([])
})

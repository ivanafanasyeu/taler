import { expect, test } from '@playwright/test'

test('add an account, a category and items, then switch one off', async ({ page }) => {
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

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Add account' }).click()
  await dialog.getByLabel('Name').fill('Spare money')
  await dialog.getByLabel('Balance').fill('1,250.50')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Edit Spare money' })).toBeVisible()

  await page.getByRole('button', { name: 'Add expense category' }).click()
  await dialog.getByLabel('Name').fill('Cycling')
  await dialog.getByRole('radio', { name: 'Dots' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(dialog.getByRole('radio', { name: 'Shield' })).toBeChecked()
  await dialog.getByRole('radio', { name: 'Lime' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Back' }).click()

  await page.getByRole('button', { name: 'Add item' }).click()
  await dialog.getByLabel('Name').fill('New bicycle')
  await dialog.getByLabel('From account').selectOption({ label: 'Spare money (EUR)' })
  await dialog.getByLabel('Amount in EUR').fill('400')
  await dialog.getByLabel('Category').selectOption('Cycling')
  await dialog.getByRole('button', { name: 'Save' }).click()
  const row = page.getByRole('row', { name: 'New bicycle' })
  await expect(row).toContainText('Cycling')
  await expect(row).toContainText('−400 EUR')
  const expenses = page.getByRole('list', { name: 'Expenses' })
  await expect(expenses.getByRole('listitem').filter({ hasText: 'Cycling' })).toContainText(
    '400 EUR',
  )

  await page.getByRole('button', { name: 'Add item' }).click()
  await dialog.getByLabel('Category').selectOption('Cycling')
  await dialog.getByText('Transfer', { exact: true }).click()
  await dialog.getByLabel('Name').fill('Money for a trip')
  await dialog.getByLabel('From account').selectOption({ label: 'Spare money (EUR)' })
  await dialog.getByLabel('Amount in EUR').fill('100')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Choose an account', { exact: true }).last()).toBeVisible()
  await dialog.getByLabel('To account').selectOption({ label: 'Travel (PLN)' })
  await dialog.getByLabel('Arrives in PLN').fill('440')
  await dialog.getByRole('button', { name: 'Save' }).click()
  const transfer = page.getByRole('row', { name: 'Money for a trip' })
  await expect(transfer).toContainText('100 EUR→ 440 PLN')
  await transfer.getByRole('button', { name: 'Edit or delete' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await dialog.getByLabel('To account').selectOption({ label: 'Out of taler, such as cash' })
  await expect(dialog.getByLabel('Arrives')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(transfer).toContainText('From Spare money, out of taler')

  const secondLine = page.getByText('Total with everything on')
  await expect(secondLine).toHaveCount(0)
  await page.getByRole('switch', { name: 'Include New bicycle' }).click({ force: true })
  await expect(secondLine).toBeVisible()
  await expect(expenses.getByText('Cycling')).toHaveCount(0)

  const total = page.getByTestId('total-today')
  await expect(total).toContainText('~')
  await page.getByRole('switch', { name: 'Count Travel in the total' }).click({ force: true })
  await expect(total).toHaveText('12,591 EUR')

  const rows = page.getByRole('row')
  await expect(rows).toHaveCount(11)
  await page.getByRole('button', { name: 'Page 2' }).click()
  await expect(rows.filter({ hasText: 'New bicycle' })).toHaveCount(0)
  await page.getByText('Past', { exact: true }).click()
  await rows.getByRole('button', { name: 'Edit or delete Bicycle repair' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('No past items.')).toBeVisible()

  const chart = page.getByRole('slider')
  await chart.focus()
  await page.keyboard.press('Home')
  await expect(page.getByTestId('chart-tooltip')).toContainText('Spare money')

  const stored = await page.evaluate(`Promise.all([
    localStorage.length,
    sessionStorage.length,
    navigator.serviceWorker.getRegistrations().then((list) => list.length),
  ])`)
  expect(stored).toEqual([0, 0, 0])
  expect(apiRequests).toEqual([])
  expect(problems).toEqual([])
})

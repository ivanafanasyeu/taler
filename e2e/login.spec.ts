import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { setupCode } from './settings.ts'

async function addDevice(page: Page) {
  const client = await page.context().newCDPSession(page)
  await client.send('WebAuthn.enable')
  const { authenticatorId } = await client.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  return () => client.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId })
}

async function addFinances(page: Page) {
  const dialog = page.getByRole('dialog')
  const save = dialog.getByRole('button', { name: 'Save' })
  const total = page.getByTestId('total-today')

  await page.getByRole('button', { name: 'Add your first account' }).click()
  await page.getByRole('button', { name: 'Add account' }).click()
  await dialog.getByLabel('Name').fill('Rainy days')
  await dialog.getByLabel('Balance').fill('1,250.50')
  await save.click()
  await expect(dialog).toHaveCount(0)

  await page.getByRole('button', { name: 'Add expense category' }).click()
  await dialog.getByLabel('Name').fill('Cycling')
  await save.click()
  await page.getByRole('button', { name: 'Edit Cycling' }).click()
  await dialog.getByLabel('Name').fill('Sport')
  await dialog.getByRole('radio', { name: 'Sport' }).click()
  await save.click()
  await expect(page.getByRole('button', { name: 'Edit Sport' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(total).toHaveText('1,250.50 EUR')

  await page.getByRole('button', { name: 'Add item' }).click()
  await dialog.getByLabel('Name').fill('New bicycle')
  await dialog.getByLabel('From account').selectOption({ label: 'Rainy days (EUR)' })
  await dialog.getByLabel('Amount').fill('400')
  await dialog.getByLabel('Category').selectOption('Sport')
  await page.route('**/api/planned-items', (route) => route.abort(), { times: 1 })
  await save.click()
  await expect(dialog.getByText('This may still have been saved')).toBeVisible()
  await expect(save).toBeFocused()
  await save.click()
  await expect(dialog).toHaveCount(0)

  const include = page.getByRole('switch', { name: 'Include New bicycle' })
  const switched = page.waitForResponse((response) => response.request().method() === 'PUT')
  await include.click({ force: true })
  expect((await switched).ok()).toBe(true)

  const count = page.getByRole('switch', { name: 'Count Rainy days in the total' })
  const counted = page.waitForResponse((response) => response.request().method() === 'PUT')
  await count.click({ force: true })
  expect((await counted).ok()).toBe(true)

  await page.reload()
  await expect(total).toHaveText('0 EUR')
  await expect(page.getByText('Without Rainy days')).toBeVisible()
  await expect(count).not.toBeChecked()
  await expect(include).not.toBeChecked()
  await expect(page.getByRole('row', { name: 'New bicycle' })).toContainText('Sport')

  await page.getByRole('button', { name: 'Settings' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export to a file' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^taler-export-.*\.json$/)
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toMatchObject({
    accounts: [{ name: 'Rainy days', inTotal: false }],
    balances: [{ amount: 125050 }],
    categories: expect.arrayContaining([
      expect.objectContaining({ kind: 'expense', name: 'Sport', icon: 'sport' }),
    ]) as unknown,
    plannedItems: [{ name: 'New bicycle', enabled: false }],
  })
  await page.getByRole('button', { name: 'Edit Sport' }).click()
  await dialog.getByRole('button', { name: 'Delete category' }).click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(total).toBeVisible()
  await expect(page.getByRole('row', { name: 'New bicycle' })).toContainText('No category')
}

test('set up, plan, export, add a passkey, log out and back in', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of 403|ERR_FAILED/.test(message.text())) {
      problems.push(message.text())
    }
  })
  page.on('pageerror', (error) => problems.push(error.message))

  const removeDevice = await addDevice(page)
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toContain("default-src 'none'")
  await page.getByLabel('Setup code').fill('wrong')
  await page.getByRole('button', { name: 'Create a passkey' }).click()
  await expect(page.getByText('The setup code is wrong')).toBeVisible()

  await page.getByLabel('Setup code').fill(setupCode)
  await page.getByRole('button', { name: 'Create a passkey' }).click()
  await expect(page.getByText('Add an account to start your forecast.')).toBeVisible()
  await addFinances(page)

  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByText('Not used to log in yet')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Add a passkey' }).click()
  await expect(page.getByText('This device already has a passkey for taler.')).toBeVisible()

  await removeDevice()
  await addDevice(page)
  await page.getByRole('button', { name: 'Add a passkey' }).click()
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(2)

  await page.getByRole('button', { name: 'Delete' }).first().click()
  await page.getByRole('button', { name: 'Delete passkey' }).click()
  await expect(page.getByText('Not used to log in yet')).toHaveCount(1)

  await page.getByRole('button', { name: 'Log out on all devices' }).click()
  await page.getByRole('button', { name: 'Log in with a passkey' }).click()
  await expect(page.getByText('New bicycle')).toBeVisible()

  const stored = await page.evaluate('[localStorage.length, sessionStorage.length]')
  expect(stored).toEqual([0, 0])
  expect(problems).toEqual([])
})

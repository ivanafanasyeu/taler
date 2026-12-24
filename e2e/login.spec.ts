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

test('set up, stay logged in, add a backup, log out and back in', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('status of 403')) {
      problems.push(message.text())
    }
  })
  page.on('pageerror', (error) => problems.push(error.message))

  const removeDevice = await addDevice(page)
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toContain("default-src 'none'")
  await page.getByLabel('Setup code').fill('wrong')
  await page.getByRole('button', { name: 'Create a passkey' }).click()
  await expect(page.getByText('The setup code is wrong.')).toBeVisible()

  await page.getByLabel('Setup code').fill(setupCode)
  await page.getByRole('button', { name: 'Create a passkey' }).click()
  await expect(page.getByText('Nothing here yet.')).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByText('Add a second passkey as a backup')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Add a passkey' }).click()
  await expect(page.getByText('This device already has a passkey for taler.')).toBeVisible()

  await removeDevice()
  await addDevice(page)
  await page.getByRole('button', { name: 'Add a passkey' }).click()
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(2)

  await page.getByRole('button', { name: 'Delete' }).first().click()
  await page.getByRole('button', { name: 'Delete passkey' }).click()
  await expect(page.getByText('Add a second passkey as a backup')).toBeVisible()

  await page.getByRole('button', { name: 'Log out on all devices' }).click()
  await page.getByRole('button', { name: 'Log in with a passkey' }).click()
  await expect(page.getByText('Nothing here yet.')).toBeVisible()

  const stored = await page.evaluate('[localStorage.length, sessionStorage.length]')
  expect(stored).toEqual([0, 0])
  expect(problems).toEqual([])
})

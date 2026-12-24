import { expect, test, type Page } from '@playwright/test'

async function openDemo(page: Page) {
  const problems: string[] = []
  const requests: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('request', (request) => requests.push(new URL(request.url()).pathname))
  const response = await page.goto('/demo')
  expect(response?.headers()['content-security-policy']).toContain("default-src 'none'")
  return { problems, requests }
}

const secondLine = (page: Page) => page.getByText('Total with everything on')

test('add an account and an item, switch it off and change the range', async ({ page }) => {
  const { problems, requests } = await openDemo(page)
  await expect(page.locator('.uplot canvas')).toBeVisible()

  await page.getByRole('button', { name: 'Add account' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter a name of up to 80 characters')).toBeVisible()
  await expect(dialog.getByLabel('Name')).toBeFocused()
  await dialog.getByLabel('Name').fill('Spare money')
  await dialog.getByLabel('Balance').fill('1,250.50')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  const accounts = page.getByRole('region', { name: 'Accounts' })
  await expect(accounts.getByText('1,250.50 EUR', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Add item' }).click()
  await dialog.getByLabel('Name').fill('New bicycle')
  await dialog.getByLabel('Amount').fill('-5')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter an amount above 0')).toBeVisible()
  await expect(dialog.getByText('Choose an account', { exact: true }).last()).toBeVisible()
  await dialog.getByLabel('Amount').fill('400')
  await dialog.getByLabel('From account').selectOption({ label: 'Spare money (EUR)' })
  await dialog.getByLabel('Repeat').selectOption('Monthly')
  await dialog.getByLabel('Every').fill('2')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  const row = page.getByRole('row', { name: 'New bicycle' })
  await expect(row).toContainText('−400 EUR')
  await expect(row).toContainText('Every 2 months')

  await expect(secondLine(page)).toHaveCount(0)
  await page.getByRole('switch', { name: 'Include New bicycle' }).click({ force: true })
  await expect(secondLine(page)).toBeVisible()

  const shownDay = page.getByTestId('shown-day')
  const lastDay = await shownDay.textContent()
  await page.getByText('3 mo', { exact: true }).click()
  await expect(shownDay).not.toHaveText(lastDay ?? '')

  await page.getByRole('button', { name: 'Edit Spare money' }).click()
  await dialog.getByRole('button', { name: 'Delete account' }).click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByText('A planned item uses this account')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.getByRole('switch', { name: 'Include New bicycle' }).click({ force: true })
  await expect(secondLine(page)).toHaveCount(0)

  expect(requests.filter((path) => path.startsWith('/api'))).toEqual([])
  const kept = await page.evaluate(`Promise.all([
    localStorage.length,
    sessionStorage.length,
    indexedDB.databases().then((list) => list.length),
    caches.keys().then((list) => list.length),
    navigator.serviceWorker.getRegistrations().then((list) => list.length),
  ])`)
  expect(kept).toEqual([0, 0, 0, 0, 0])
  expect(problems).toEqual([])
})

test('the chart shows a day under the pointer and with the keyboard', async ({ page }) => {
  await openDemo(page)
  const shownDay = page.getByTestId('shown-day')
  const lastDay = (await shownDay.textContent()) ?? ''

  await page.locator('.u-over').hover()
  await expect(shownDay).not.toHaveText(lastDay)
  const pointedDay = (await shownDay.textContent()) ?? ''

  const chart = page.getByRole('slider', { name: 'Day on the forecast chart' })
  await chart.press('ArrowRight')
  await expect(shownDay).not.toHaveText(pointedDay)
  await expect(chart).toHaveAttribute('aria-valuetext', /total ~[\d,]+ EUR.*Travel [\d,.]+ PLN/)
  await chart.press('End')
  await expect(shownDay).toHaveText(lastDay)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('shows cards that fit, and values under the finger', async ({ page }) => {
    await openDemo(page)
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(page.getByRole('listitem').filter({ hasText: 'Summer vacation' })).toBeVisible()
    expect(await page.evaluate('document.documentElement.scrollWidth')).toBe(390)

    const shownDay = page.getByTestId('shown-day')
    const lastDay = (await shownDay.textContent()) ?? ''
    await page.locator('.u-over').tap()
    await expect(shownDay).not.toHaveText(lastDay)
  })
})

test('the app can be added to a home screen', async ({ page, request }) => {
  await page.goto('/demo')
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = (await (await request.get(href ?? '')).json()) as {
    display: string
    icons: { src: string }[]
  }
  expect(manifest.display).toBe('standalone')
  for (const { src } of [...manifest.icons, { src: '/apple-touch-icon.png' }]) {
    expect((await request.get(src)).headers()['content-type']).toBe('image/png')
  }
})

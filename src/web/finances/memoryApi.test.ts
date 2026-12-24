import { expect, test } from 'vitest'
import { financesSchema, type PlannedItemInput } from '../../shared/model.ts'
import { demoFinances } from './demoFinances.ts'
import { createMemoryApi } from './memoryApi.ts'

const today = '2026-01-31'
const unknown = '00000000-0000-4000-8000-999999999999'
const start = () => createMemoryApi({ ...demoFinances(today), plannedItems: [] })
const balance = { date: today, amount: 1000 }

async function withAccount() {
  const api = start()
  const account = await api.createAccount({ name: ' Spare ', currency: 'USD', balance })
  const item: PlannedItemInput = {
    name: 'Bike',
    amount: 500,
    currency: 'USD',
    fromAccountId: account.id,
    toAccountId: null,
    date: today,
    repeat: null,
    endDate: null,
    enabled: true,
  }
  return { api, account, item }
}

test.each(['2026-01-31', '2024-02-29', '2026-12-24'])('the invented data is valid on %s', (day) => {
  expect(financesSchema.safeParse(demoFinances(day)).error).toBeUndefined()
})

test('creates an account with its first balance and renames it', async () => {
  const { api, account } = await withAccount()
  expect(account.name).toBe('Spare')
  await api.updateAccount(account.id, { name: 'Other' })
  const { accounts, balances } = await api.getFinances()
  expect(accounts).toContainEqual({ ...account, name: 'Other' })
  expect(balances).toContainEqual({ accountId: account.id, ...balance })
})

test('keeps one balance per day and never deletes the only one', async () => {
  const { api, account } = await withAccount()
  const own = async () =>
    (await api.getFinances()).balances.filter(({ accountId }) => accountId === account.id)

  await api.setBalance(account.id, today, { amount: -70 })
  expect(await own()).toEqual([{ accountId: account.id, date: today, amount: -70 }])
  await expect(api.deleteBalance(account.id, today)).rejects.toMatchObject({ code: 'conflict' })

  await api.setBalance(account.id, '2026-01-01', { amount: 5 })
  await api.deleteBalance(account.id, today)
  expect(await own()).toEqual([{ accountId: account.id, date: '2026-01-01', amount: 5 }])
})

test('keeps an account that a planned item uses', async () => {
  const { api, account, item } = await withAccount()
  const { id } = await api.createPlannedItem(item)
  await expect(api.deleteAccount(account.id)).rejects.toMatchObject({ code: 'conflict' })

  await api.deletePlannedItem(id)
  await api.deleteAccount(account.id)
  const { accounts, balances } = await api.getFinances()
  expect(accounts).not.toContainEqual(account)
  expect(balances.some(({ accountId }) => accountId === account.id)).toBe(false)
})

test('refuses wrong input and names the field', async () => {
  const { api, item } = await withAccount()
  await expect(api.createPlannedItem({ ...item, amount: 0, name: '' })).rejects.toMatchObject({
    code: 'invalid',
    fields: { amount: 'Enter an amount above 0', name: 'Enter a name of up to 80 characters' },
  })
  await expect(
    api.createPlannedItem({ ...item, repeat: { unit: 'week', every: 0 } }),
  ).rejects.toMatchObject({ fields: { 'repeat.every': 'Enter a whole number from 1 to 100' } })
  await expect(api.createPlannedItem({ ...item, toAccountId: unknown })).rejects.toMatchObject({
    fields: { toAccountId: 'This account no longer exists' },
  })
})

test('does not find what is not there', async () => {
  const { api, item } = await withAccount()
  const missing = { code: 'not_found' }
  await expect(api.updateAccount(unknown, { name: 'A' })).rejects.toMatchObject(missing)
  await expect(api.updatePlannedItem(unknown, item)).rejects.toMatchObject(missing)
  await expect(api.deletePlannedItem(unknown)).rejects.toMatchObject(missing)
})

test('its answers are copies', async () => {
  const api = start()
  const before = await api.getFinances()
  before.accounts.length = 0
  expect((await api.getFinances()).accounts).toHaveLength(3)
})

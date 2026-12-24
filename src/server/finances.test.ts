import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { z } from 'zod'
import { errorSchema, errorStatus, routes, type ErrorCode, type RouteName } from '../shared/api.ts'
import type { Account, Category, Finances, PlannedItem, PlannedItemInput } from '../shared/model.ts'
import { Browser, createTestApp, SoftPasskey } from './testing.ts'

const UNKNOWN = '00000000-0000-4000-8000-000000000000'
const firstRates = [
  { currency: 'PLN', perEuro: 4.435, date: '2026-12-24' },
  { currency: 'USD', perEuro: 1.0686, date: '2026-12-24' },
]

let dir: string
let server: Awaited<ReturnType<typeof createTestApp>>
let browser: Browser
const fetchRates = vi.fn<typeof fetch>()

const startServer = () => createTestApp({ fetch: fetchRates, url: `file:${join(dir, 'test.db')}` })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') })
  vi.spyOn(console, 'info').mockImplementation(() => {})
  dir = mkdtempSync(join(tmpdir(), 'taler-test-'))
  fetchRates.mockReset()
  server = await startServer()
  browser = new Browser(server.app)
  await browser.setup(new SoftPasskey())
})
afterEach(() => {
  server.db.$client.close()
  rmSync(dir, { recursive: true })
  vi.restoreAllMocks()
  vi.useRealTimers()
})

type Params = Record<string, string>

const send = (name: RouteName, params: Params = {}, body?: unknown) => {
  const { method, path } = routes[name]
  return browser.send(
    method,
    path.replace(/:(\w+)/g, (_, key: string) => params[key] ?? ''),
    body,
  )
}

async function ok<Result>(name: RouteName, params?: Params, body?: unknown) {
  const response = await send(name, params, body)
  const schema: z.ZodType | null = routes[name].response
  expect(response.status).toBe(schema ? 200 : 204)
  return (schema ? schema.parse(await response.json()) : undefined) as Result
}

async function refused(code: ErrorCode, name: RouteName, params?: Params, body?: unknown) {
  const response = await send(name, params, body)
  expect(errorSchema.parse(await response.json()).error).toBe(code)
  expect(response.status).toBe(errorStatus[code])
}

const finances = () => ok<Finances>('getFinances')

const accountInput = {
  name: 'Invented savings',
  currency: 'EUR',
  balance: { date: '2026-12-01', amount: 100_000 },
}
const categoryInput = { kind: 'expense', name: 'Invented hobby', icon: 'music', color: 'teal' }
const addCategory = (changes: object = {}) =>
  ok<Category>('createCategory', {}, { ...categoryInput, ...changes })
const addAccount = (changes: object = {}) =>
  ok<Account>('createAccount', {}, { ...accountInput, ...changes })

const itemInput = (changes: Partial<PlannedItemInput>): PlannedItemInput => ({
  kind: 'expense',
  name: 'Invented trip',
  amount: 30_000,
  fromAccountId: null,
  toAccountId: null,
  toAmount: null,
  categoryId: null,
  date: '2027-06-01',
  repeat: null,
  endDate: null,
  enabled: true,
  ...changes,
})

test('accounts and balances', async () => {
  const { id } = await addAccount()
  await ok('updateAccount', { id }, { name: 'First' })
  await ok('updateAccount', { id }, { inTotal: false })
  expect(await ok('updateAccount', { id }, { name: 'Renamed' })).toMatchObject({ inTotal: false })
  await refused('conflict', 'deleteBalance', { id, date: '2026-12-01' })
  await ok('setBalance', { id, date: '2026-12-20' }, { amount: 1 })
  await ok('setBalance', { id, date: '2026-12-20' }, { amount: -5 })
  await ok('deleteBalance', { id, date: '2026-12-01' })
  expect(await finances()).toEqual({
    categories: expect.any(Array) as Category[],
    accounts: [{ id, name: 'Renamed', currency: 'EUR', inTotal: false }],
    balances: [{ accountId: id, date: '2026-12-20', amount: -5 }],
    plannedItems: [],
    rates: firstRates,
  })

  const item = await ok<PlannedItem>('createPlannedItem', {}, itemInput({ fromAccountId: id }))
  await refused('conflict', 'deleteAccount', { id })
  await ok('deletePlannedItem', { id: item.id })
  await ok('deleteAccount', { id })
  expect(await finances()).toMatchObject({ accounts: [], balances: [] })
})

test('planned items', async () => {
  const from = await addAccount()
  const to = await addAccount({ currency: 'USD' })
  const transfer = itemInput({
    kind: 'transfer',
    toAmount: 32_000,
    fromAccountId: from.id,
    toAccountId: to.id,
    repeat: { unit: 'month', every: 2 },
    endDate: '2027-12-31',
  })
  const { id } = await ok<PlannedItem>('createPlannedItem', {}, transfer)
  expect((await finances()).plannedItems).toEqual([{ id, ...transfer }])

  const change = itemInput({ name: 'Changed', fromAccountId: from.id, enabled: false })
  await ok('updatePlannedItem', { id }, change)
  await refused(
    'invalid',
    'updatePlannedItem',
    { id },
    itemInput({ kind: 'income', toAccountId: UNKNOWN }),
  )
  expect((await finances()).plannedItems).toEqual([{ id, ...change }])
})

test('categories, which leave their items when deleted', async () => {
  expect((await finances()).categories.map(({ kind, name }) => `${kind} ${name}`)).toEqual([
    'expense Food',
    'expense Fun',
    'expense Health',
    'expense Home',
    'expense Other',
    'expense Transport',
    'expense Travel',
    'income Gifts',
    'income Other',
    'income Salary',
  ])
  const { id } = await addCategory()
  const changes = { name: 'Renamed', icon: 'book', color: 'red' }
  await ok('updateCategory', { id }, changes)
  await refused('not_found', 'updateCategory', { id: UNKNOWN }, changes)
  expect((await finances()).categories).toContainEqual({ id, kind: 'expense', ...changes })

  const account = await addAccount()
  const input = itemInput({ fromAccountId: account.id, categoryId: id })
  const item = await ok<PlannedItem>('createPlannedItem', {}, input)
  await ok('deleteCategory', { id })
  await refused('not_found', 'deleteCategory', { id })
  const { categories, plannedItems } = await finances()
  expect(categories).toHaveLength(10)
  expect(plannedItems).toEqual([{ ...item, categoryId: null }])
})

test('an item must fit its accounts and category', async () => {
  const eur = (await addAccount()).id
  const eur2 = (await addAccount()).id
  const usd = (await addAccount({ currency: 'USD' })).id
  const salary = (await addCategory({ kind: 'income' })).id
  const expense = itemInput({ fromAccountId: eur })
  const transfer = itemInput({ kind: 'transfer', fromAccountId: eur, toAccountId: usd })
  const { id } = await ok<PlannedItem>('createPlannedItem', {}, expense)

  for (const [field, wrong] of [
    ['fromAccountId', { ...expense, fromAccountId: UNKNOWN }],
    ['toAccountId', { ...transfer, toAccountId: UNKNOWN }],
    ['categoryId', { ...expense, categoryId: UNKNOWN }],
    ['categoryId', { ...expense, categoryId: salary }],
    ['toAmount', transfer],
    ['toAmount', { ...transfer, toAccountId: eur2, toAmount: 1 }],
  ] as const) {
    for (const response of [
      await send('createPlannedItem', {}, wrong),
      await send('updatePlannedItem', { id }, wrong),
    ]) {
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        error: 'invalid',
        fields: { [field]: expect.any(String) as string },
      })
    }
  }
  expect((await finances()).plannedItems).toEqual([{ id, ...expense }])

  await ok('updatePlannedItem', { id }, { ...transfer, toAccountId: eur2 })
  await ok('updatePlannedItem', { id }, { ...transfer, toAccountId: null })
})

test('wrong input is refused and changes nothing', async () => {
  const { id } = await addAccount()
  const before = await finances()
  await refused('invalid', 'createAccount', {}, { ...accountInput, extra: 1 })
  await refused('invalid', 'updateAccount', { id }, { name: ' ' })
  await refused('invalid', 'updateAccount', { id }, {})
  await refused('invalid', 'setBalance', { id, date: '2026-12-20' }, { amount: 1.5 })
  await refused('invalid', 'createPlannedItem', {}, itemInput({}))
  await refused('not_found', 'setBalance', { id, date: '2026-02-30' }, { amount: 1 })
  await refused('not_found', 'deleteAccount', { id: 'x' })
  expect(await finances()).toEqual(before)
})

test('no server code builds SQL from strings', () => {
  const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
  for (const file of files.filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))) {
    const text = readFileSync(join(import.meta.dirname, file), 'utf8')
    expect(text, file).not.toMatch(
      /sql\s*\.raw|\$client|\.execute\(|\.executeMultiple\(|\bdb\.(run|all|get|values)\(\s*['"`]/,
    )
  }
})

test('an account or category deleted while an item is saved leaves no broken item', async () => {
  const kept = await addAccount()
  for (let round = 0; round < 10; round++) {
    const account = await addAccount()
    const category = await addCategory()
    const saved = await ok<PlannedItem>(
      'createPlannedItem',
      {},
      itemInput({ fromAccountId: kept.id }),
    )
    const withCategory = itemInput({ fromAccountId: kept.id, categoryId: category.id })
    const requests = [
      () => send('createPlannedItem', {}, itemInput({ fromAccountId: account.id })),
      () => send('createPlannedItem', {}, withCategory),
      () => send('updatePlannedItem', { id: saved.id }, withCategory),
      () => send('deleteAccount', { id: account.id }),
      () => send('deleteCategory', { id: category.id }),
    ]
    await Promise.all((round % 2 ? requests : requests.toReversed()).map((go) => go()))
  }
  const { accounts, categories, plannedItems } = await finances()
  const known = new Set<string | null>([null, ...[...accounts, ...categories].map(({ id }) => id)])
  expect(categories).toHaveLength(10)
  expect(
    plannedItems.filter((item) => !known.has(item.fromAccountId) || !known.has(item.categoryId)),
  ).toEqual([])
})

test('rates are refreshed after 7 days, and stay when that fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await finances()
  expect(fetchRates).not.toHaveBeenCalled()

  vi.setSystemTime(new Date('2027-01-01T00:00:00Z'))
  fetchRates.mockRejectedValue(new TypeError('fetch failed'))
  expect((await finances()).rates).toEqual(firstRates)

  vi.setSystemTime(new Date('2027-01-01T01:00:00Z'))
  fetchRates.mockResolvedValue(
    Response.json([
      { date: '2026-12-31', base: 'EUR', quote: 'PLN', rate: 4.5 },
      { date: '2026-12-31', base: 'EUR', quote: 'USD', rate: 1.1 },
    ]),
  )
  expect((await finances()).rates).toEqual([
    { currency: 'PLN', perEuro: 4.5, date: '2026-12-31' },
    { currency: 'USD', perEuro: 1.1, date: '2026-12-31' },
  ])
  expect(fetchRates).toHaveBeenCalledTimes(2)
})

test('data survives a restart, and an export holds it all and is not kept', async () => {
  const { id } = await addAccount()
  await ok('createPlannedItem', {}, itemInput({ kind: 'income', toAccountId: id }))
  const before = await finances()

  const files = () => readdirSync(dir).map((name) => [name, readFileSync(join(dir, name))])
  const stored = files()
  expect(await ok('exportData')).toEqual({
    version: 3,
    exportedAt: '2026-12-28T12:00:00.000Z',
    ...before,
  })
  expect(files()).toEqual(stored)

  server.db.$client.close()
  server = await startServer()
  browser.app = server.app
  expect(await finances()).toEqual(before)
  browser.cookie = ''
  await refused('unauthorized', 'exportData')
})

test('the log never holds names, amounts or bodies', async () => {
  const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  )
  const name = 'Hidden name'
  const amount = 87_654_321
  const { id } = await addAccount({ name, balance: { date: '2026-12-01', amount } })
  await ok('createPlannedItem', {}, itemInput({ kind: 'income', name, amount, toAccountId: id }))
  await refused('invalid', 'createAccount', {}, { [name]: amount })
  await server.db.$client.execute('drop table accounts')
  await refused('internal', 'createAccount', {}, { ...accountInput, name })

  const text = logs
    .flatMap((spy) => spy.mock.calls.flat() as unknown[])
    .map((part) => inspect(part))
    .join()
  expect(text).toContain('Request failed')
  expect(text).not.toContain(name)
  expect(text).not.toContain(String(amount))
})

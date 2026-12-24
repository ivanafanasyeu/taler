import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest'
import type { z } from 'zod'
import { errorSchema, errorStatus, routes, type ErrorCode, type RouteName } from '../shared/api.ts'
import {
  currencies,
  MAIN_CURRENCY,
  type Account,
  type Balance,
  type Finances,
  type PlannedItem,
  type PlannedItemInput,
} from '../shared/model.ts'
import { accounts, balances, plannedItems, rates } from './db/schema.ts'
import { RATES_URL } from './rates.ts'
import { Browser, createTestApp, SoftPasskey } from './testing.ts'

const UNKNOWN = '00000000-0000-4000-8000-000000000000'
const HOUR = 60 * 60 * 1000
const firstRates = [
  { currency: 'PLN', perEuro: 4.435, date: '2026-12-24' },
  { currency: 'USD', perEuro: 1.0686, date: '2026-12-24' },
]

let server: Awaited<ReturnType<typeof createTestApp>>
let browser: Browser
const fetchRates = vi.fn<typeof fetch>()

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') })
  vi.spyOn(console, 'info').mockImplementation(() => {})
  fetchRates.mockReset().mockRejectedValue(new Error('No answer was prepared'))
  server = await createTestApp({ fetch: fetchRates })
  browser = new Browser(server.app)
  await browser.setup(new SoftPasskey())
})
afterEach(() => {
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
  if (!schema) return undefined as Result
  const answer: unknown = await response.json()
  expect(schema.parse(answer)).toEqual(answer)
  return answer as Result
}

async function refused(code: ErrorCode, name: RouteName, params?: Params, body?: unknown) {
  const response = await send(name, params, body)
  const answer = errorSchema.parse(await response.json())
  expect(answer.error).toBe(code)
  expect(response.status).toBe(errorStatus[code])
  return answer.fields
}

const finances = () => ok<Finances>('getFinances')

const accountInput = {
  name: 'Invented savings',
  currency: 'EUR',
  balance: { date: '2026-12-01', amount: 100_000 },
}
const addAccount = (changes: object = {}) =>
  ok<Account>('createAccount', {}, { ...accountInput, ...changes })

const itemInput = (changes: Partial<PlannedItemInput>): PlannedItemInput => ({
  name: 'Invented trip',
  amount: 30_000,
  currency: 'EUR',
  fromAccountId: null,
  toAccountId: null,
  date: '2027-06-01',
  repeat: null,
  endDate: null,
  enabled: true,
  ...changes,
})
const addItem = (changes: Partial<PlannedItemInput>) =>
  ok<PlannedItem>('createPlannedItem', {}, itemInput(changes))

test('starts empty, with a rate for each other currency', async () => {
  expect(await finances()).toEqual({
    accounts: [],
    balances: [],
    plannedItems: [],
    rates: firstRates,
  })
  expect([MAIN_CURRENCY, ...firstRates.map((rate) => rate.currency)].toSorted()).toEqual(
    [...currencies].toSorted(),
  )
})

describe('accounts', () => {
  test('are created with their first balance', async () => {
    const account = await addAccount({ name: '  Invented savings ', currency: 'PLN' })
    expect(account).toMatchObject({ name: 'Invented savings', currency: 'PLN' })
    expect(await finances()).toMatchObject({
      accounts: [account],
      balances: [{ accountId: account.id, date: '2026-12-01', amount: 100_000 }],
    })
  })

  test('are not created when saving the balance fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await server.db.$client.execute(
      `create trigger stop before insert on balances begin select raise(abort, 'stop'); end`,
    )
    await refused('internal', 'createAccount', {}, accountInput)
    expect(await server.db.$count(accounts)).toBe(0)
  })

  test('can be renamed, and nothing else', async () => {
    const other = await addAccount({ name: 'Other' })
    const { id } = await addAccount()
    const renamed = await ok<Account>('updateAccount', { id }, { name: 'Renamed' })
    expect(renamed).toEqual({ id, name: 'Renamed', currency: 'EUR' })
    expect((await finances()).accounts).toEqual([other, renamed])
    await refused('invalid', 'updateAccount', { id }, { name: 'Renamed', currency: 'USD' })
  })

  test('are deleted with their balances only', async () => {
    const kept = await addAccount()
    const { id } = await addAccount()
    await ok('deleteAccount', { id })
    await refused('not_found', 'deleteAccount', { id })
    const left = await finances()
    expect(left.accounts).toEqual([kept])
    expect(left.balances.map((balance) => balance.accountId)).toEqual([kept.id])
  })

  test.each(['fromAccountId', 'toAccountId'] as const)(
    'are kept with their balances while an item uses them as %s',
    async (field) => {
      const { id } = await addAccount()
      const item = await addItem({ [field]: id, enabled: false })
      const before = await finances()
      await refused('conflict', 'deleteAccount', { id })
      expect(await finances()).toEqual(before)
      await ok('deletePlannedItem', { id: item.id })
      await ok('deleteAccount', { id })
    },
  )
})

describe('balances', () => {
  test('are added and replaced by day', async () => {
    const { id } = await addAccount()
    const params = { id, date: '2026-12-20' }
    const added = await ok<Balance>('setBalance', params, { amount: -5 })
    expect(added).toEqual({ accountId: id, date: '2026-12-20', amount: -5 })
    const replaced = await ok<Balance>('setBalance', params, { amount: 100_000_000_000 })
    expect(replaced.amount).toBe(100_000_000_000)
    expect((await finances()).balances).toEqual([
      { accountId: id, date: '2026-12-01', amount: 100_000 },
      replaced,
    ])
  })

  test('need an existing account', async () => {
    await refused('not_found', 'setBalance', { id: UNKNOWN, date: '2026-12-20' }, { amount: 1 })
    expect(await server.db.$count(balances)).toBe(0)
  })

  test('can be deleted, but not the only one', async () => {
    await addAccount()
    const { id } = await addAccount()
    await refused('conflict', 'deleteBalance', { id, date: '2026-12-01' })
    await ok('setBalance', { id, date: '2026-12-20' }, { amount: 1 })
    await refused('not_found', 'deleteBalance', { id, date: '2026-12-02' })
    await ok('deleteBalance', { id, date: '2026-12-01' })
    await refused('not_found', 'deleteBalance', { id, date: '2026-12-01' })
    await refused('conflict', 'deleteBalance', { id, date: '2026-12-20' })
  })
})

describe('planned items', () => {
  test('are created, changed and deleted', async () => {
    const from = await addAccount()
    const to = await addAccount({ currency: 'USD' })
    const kept = await addItem({ toAccountId: to.id, date: '2027-01-01' })
    const input = itemInput({
      fromAccountId: from.id,
      toAccountId: to.id,
      repeat: { unit: 'month', every: 2 },
      endDate: '2027-12-31',
    })
    const item = await ok<PlannedItem>('createPlannedItem', {}, input)
    expect(item).toEqual({ id: item.id, ...input })
    expect((await finances()).plannedItems).toEqual([kept, item])

    const change = itemInput({ name: 'Changed', fromAccountId: from.id, enabled: false })
    const changed = await ok<PlannedItem>('updatePlannedItem', { id: item.id }, change)
    expect(changed).toEqual({ id: item.id, ...change })
    expect((await finances()).plannedItems).toEqual([kept, changed])

    await ok('deletePlannedItem', { id: item.id })
    await refused('not_found', 'deletePlannedItem', { id: item.id })
    expect((await finances()).plannedItems).toEqual([kept])
  })

  test('need accounts that exist', async () => {
    const { id } = await addAccount()
    const item = await addItem({ fromAccountId: id })
    const cases: [Partial<PlannedItemInput>, string[]][] = [
      [{ fromAccountId: UNKNOWN }, ['fromAccountId']],
      [{ toAccountId: UNKNOWN }, ['toAccountId']],
      [{ fromAccountId: id, toAccountId: UNKNOWN }, ['toAccountId']],
      [{ fromAccountId: UNKNOWN, toAccountId: id }, ['fromAccountId']],
    ]
    for (const [changes, wrong] of cases) {
      const body = itemInput(changes)
      const created = await refused('invalid', 'createPlannedItem', {}, body)
      const updated = await refused('invalid', 'updatePlannedItem', { id: item.id }, body)
      expect([created, updated].map((fields) => Object.keys(fields ?? {}))).toEqual([wrong, wrong])
    }
    expect((await finances()).plannedItems).toEqual([item])
  })

  test('that do not exist cannot be changed', async () => {
    const { id } = await addAccount()
    const body = itemInput({ toAccountId: id })
    await refused('not_found', 'updatePlannedItem', { id: UNKNOWN }, body)
    const missing = itemInput({ toAccountId: UNKNOWN })
    await refused('not_found', 'updatePlannedItem', { id: UNKNOWN }, missing)
  })
})

describe('input', () => {
  test.each([
    ['createAccount', { ...accountInput, name: ' ' }, 'name'],
    ['createAccount', { ...accountInput, currency: 'GBP' }, 'currency'],
    ['createAccount', { ...accountInput, balance: undefined }, 'balance'],
    [
      'createAccount',
      { ...accountInput, balance: { date: '2026-02-30', amount: 1 } },
      'balance.date',
    ],
    ['createAccount', { ...accountInput, id: UNKNOWN }, ''],
    ['updateAccount', { name: 'x'.repeat(81) }, 'name'],
    ['setBalance', { amount: 1.5 }, 'amount'],
    ['setBalance', { amount: '1' }, 'amount'],
    ['setBalance', { amount: 100_000_000_001 }, 'amount'],
    ...(['createPlannedItem', 'updatePlannedItem'] as const).flatMap(
      (name) =>
        [
          [name, itemInput({}), 'toAccountId'],
          [name, itemInput({ fromAccountId: UNKNOWN, toAccountId: UNKNOWN }), 'toAccountId'],
          [name, itemInput({ toAccountId: UNKNOWN, amount: 0 }), 'amount'],
          [name, itemInput({ toAccountId: UNKNOWN, endDate: '2028-01-01' }), 'endDate'],
          [
            name,
            itemInput({
              toAccountId: UNKNOWN,
              repeat: { unit: 'week', every: 0 },
            }),
            'repeat.every',
          ],
        ] as const,
    ),
  ] as const)('%s refuses a wrong value %#', async (name, body, field) => {
    const { id } = await addAccount()
    const before = await finances()
    const fields = await refused('invalid', name, { id, date: '2026-12-20' }, body)
    expect(Object.keys(fields ?? {})).toContain(field)
    expect(await finances()).toEqual(before)
  })

  const withBody = [
    'createAccount',
    'updateAccount',
    'setBalance',
    'createPlannedItem',
    'updatePlannedItem',
  ] as const
  test.each(withBody)('%s refuses a missing body', async (name) => {
    await refused('invalid', name, { id: UNKNOWN, date: '2026-12-20' })
  })

  test('every badly formed id or date is not found', async () => {
    const { id } = await addAccount()
    const paths = [
      ['updateAccount', { id: 'x' }, { name: 'New' }],
      ['deleteAccount', { id: 'x' }],
      ['setBalance', { id: 'x', date: '2026-12-20' }, { amount: 1 }],
      ['setBalance', { id, date: '2026-02-30' }, { amount: 1 }],
      ['setBalance', { id, date: '1999-12-31' }, { amount: 1 }],
      ['deleteBalance', { id: 'x', date: '2026-12-01' }],
      ['deleteBalance', { id, date: 'x' }],
      ['updatePlannedItem', { id: 'x' }, itemInput({ toAccountId: id })],
      ['deletePlannedItem', { id: 'x' }],
    ] as const
    for (const [name, params, body] of paths) await refused('not_found', name, params, body)
    await refused('not_found', 'updateAccount', { id: UNKNOWN }, { name: 'New' })
  })

  test('SQL in a name is only text', async () => {
    const name = `'); drop table accounts; --`
    const { id } = await addAccount({ name })
    const item = await addItem({ name, toAccountId: id })
    await ok('updateAccount', { id }, { name: `${name}"` })
    expect(await finances()).toMatchObject({
      accounts: [{ id, name: `${name}"` }],
      plannedItems: [item],
    })
  })

  test('no server code builds SQL from strings', () => {
    const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
    const code = files.filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    expect(code).toContain('finances.ts')
    for (const file of code) {
      const text = readFileSync(join(import.meta.dirname, file), 'utf8')
      expect(text, file).not.toMatch(
        /sql\s*\.raw|\$client|\.execute\(|\.executeMultiple\(|\bdb\.(run|all|get|values)\(\s*['"`]/,
      )
    }
  })
})

describe('simultaneous requests', () => {
  const statuses = async (requests: Promise<Response>[]) =>
    (await Promise.all(requests)).map(({ status }) => status).toSorted((a, b) => a - b)

  test('never leave an account without a balance', async () => {
    const { id } = await addAccount()
    await ok('setBalance', { id, date: '2026-12-20' }, { amount: 1 })
    const requests = ['2026-12-01', '2026-12-20'].map((date) => send('deleteBalance', { id, date }))
    expect(await statuses(requests)).toEqual([204, 409])
    expect((await finances()).balances).toHaveLength(1)
  })

  test('never leave an item or a balance without its account', async () => {
    for (let round = 0; round < 10; round++) {
      const { id } = await addAccount()
      const other = await addAccount()
      const item = await addItem({ fromAccountId: other.id })
      const body = itemInput({ toAccountId: id })
      const change = [
        () => send('createPlannedItem', {}, body),
        () => send('updatePlannedItem', { id: item.id }, body),
        () => send('setBalance', { id, date: '2026-12-20' }, { amount: 1 }),
      ]
      const remove = () => send('deleteAccount', { id })
      await Promise.all((round % 2 ? [remove, ...change] : [...change, remove]).map((go) => go()))

      const now = await finances()
      const known = new Set(now.accounts.map((account) => account.id))
      const used = [
        ...now.balances.map((balance) => balance.accountId),
        ...now.plannedItems.flatMap((i) => [i.fromAccountId, i.toAccountId]),
      ].filter((used) => used !== null)
      expect(used.filter((used) => !known.has(used))).toEqual([])
    }
  })
})

describe('rates', () => {
  const answer = (date = '2027-01-01', pln = 4.5, usd = 1.1) => [
    { date, base: 'EUR', quote: 'PLN', rate: pln },
    { date, base: 'EUR', quote: 'USD', rate: usd },
  ]
  const answerWith = (body: unknown, init?: ResponseInit) =>
    fetchRates.mockImplementation(() => Promise.resolve(Response.json(body, init)))
  const newRates = [
    { currency: 'PLN', perEuro: 4.5, date: '2027-01-01' },
    { currency: 'USD', perEuro: 1.1, date: '2027-01-01' },
  ]
  const ratesNow = async () => (await finances()).rates
  const stale = new Date('2027-01-01T00:00:00Z')
  let log: MockInstance<typeof console.error>

  beforeEach(() => {
    log = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  test('are kept until they are more than 7 days old', async () => {
    vi.setSystemTime(stale.getTime() - 1)
    expect(await ratesNow()).toEqual(firstRates)
    expect(fetchRates).not.toHaveBeenCalled()
  })

  test('are refreshed once after that', async () => {
    vi.setSystemTime(stale)
    answerWith(answer())
    expect(await ratesNow()).toEqual(newRates)
    expect(await ratesNow()).toEqual(newRates)
    expect(fetchRates).toHaveBeenCalledTimes(1)
    vi.setSystemTime(stale.getTime() + 8 * 24 * HOUR)
    answerWith(answer('2027-01-09', 4.6, 1.2))
    expect(await ratesNow()).toMatchObject([{ perEuro: 4.6 }, { perEuro: 1.2 }])
  })

  test('are asked for without anything personal', async () => {
    vi.setSystemTime(stale)
    answerWith(answer())
    await addAccount()
    await finances()
    const [url, init] = fetchRates.mock.calls[0] ?? []
    expect(url).toBe('https://api.frankfurter.dev/v2/rates?base=EUR&quotes=PLN,USD&providers=ECB')
    expect(url).toBe(RATES_URL)
    expect(Object.keys(init ?? {}).toSorted()).toEqual(['redirect', 'signal'])
  })

  test('are asked for once by simultaneous requests', async () => {
    vi.setSystemTime(stale)
    answerWith(answer())
    await Promise.all([finances(), finances(), finances()])
    expect(fetchRates).toHaveBeenCalledTimes(1)
  })

  test('stay when the service is down, which is tried again after an hour', async () => {
    vi.setSystemTime(stale)
    fetchRates.mockRejectedValue(new TypeError('fetch failed'))
    expect(await ratesNow()).toEqual(firstRates)
    vi.setSystemTime(stale.getTime() + HOUR - 1)
    expect(await ratesNow()).toEqual(firstRates)
    expect(fetchRates).toHaveBeenCalledTimes(1)
    expect(log.mock.calls).toEqual([['Rates not refreshed:', 'TypeError']])

    vi.setSystemTime(stale.getTime() + HOUR)
    answerWith(answer())
    expect(await ratesNow()).toEqual(newRates)
  })

  test('stay when the service is too slow', async () => {
    vi.setSystemTime(stale)
    const soon = AbortSignal.timeout(20)
    const limit = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(soon)
    fetchRates.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          const stop = () => reject(new Error('Too slow'))
          if (init?.signal?.aborted) stop()
          init?.signal?.addEventListener('abort', stop)
        }),
    )
    expect(await ratesNow()).toEqual(firstRates)
    expect(limit).toHaveBeenCalledWith(3000)
  })

  const [pln, usd] = answer()
  test.each([
    ['an error', answer(), { status: 503 }],
    ['an error message', { status: 422, message: 'invalid currency' }],
    ['nothing', []],
    ['one rate', [pln]],
    ['the same currency twice', [pln, pln]],
    ['another currency', [pln, { ...usd, quote: 'GBP' }]],
    ['another base', [pln, { ...usd, base: 'USD' }]],
    ['zero', [pln, { ...usd, rate: 0 }]],
    ['text', [pln, { ...usd, rate: '1.1' }]],
    ['no real date', [pln, { ...usd, date: 'today' }]],
    ['a date far ahead', [pln, { ...usd, date: '2027-02-01' }]],
    ['older rates', answer('2026-12-23')],
  ])('stay when the service answers with %s', async (_, body, init?: ResponseInit) => {
    vi.setSystemTime(stale)
    answerWith(body, init)
    expect(await ratesNow()).toEqual(firstRates)
    expect(fetchRates).toHaveBeenCalledTimes(1)
  })

  test('stay when the answer is not JSON', async () => {
    vi.setSystemTime(stale)
    fetchRates.mockResolvedValue(new Response('<p>Sorry</p>'))
    expect(await ratesNow()).toEqual(firstRates)
  })

  test('stay when the new ones cannot be saved', async () => {
    vi.setSystemTime(stale)
    answerWith(answer())
    await server.db.$client.execute(
      `create trigger stop before update of per_euro on rates when new.currency = 'USD'
       begin select raise(abort, 'stop'); end`,
    )
    expect(await ratesNow()).toEqual(firstRates)
    expect(await server.db.$count(rates)).toBe(2)
    expect(await ratesNow()).toEqual(firstRates)
  })
})

test('the export holds everything and needs a session', async () => {
  const { id } = await addAccount()
  await addItem({ toAccountId: id, repeat: { unit: 'year', every: 1 } })
  expect(await ok('exportData')).toEqual({
    version: 1,
    exportedAt: '2026-12-28T12:00:00.000Z',
    ...(await finances()),
  })
  browser.cookie = ''
  await refused('unauthorized', 'exportData')
  await refused('unauthorized', 'getFinances')
})

describe('with a database file', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'taler-test-'))
  })
  afterEach(() => rmSync(dir, { recursive: true }))

  test('data survives a restart, and an export leaves nothing behind', async () => {
    const url = `file:${join(dir, 'test.db')}`
    server = await createTestApp({ url })
    browser.app = server.app
    browser.cookie = ''
    await browser.setup(new SoftPasskey())
    const { id } = await addAccount()
    await addItem({ fromAccountId: id })
    const before = await finances()

    const files = () => readdirSync(dir).map((name) => [name, readFileSync(join(dir, name))])
    const stored = files()
    await ok('exportData')
    expect(files()).toEqual(stored)
    server.db.$client.close()

    server = await createTestApp({ url })
    browser.app = server.app
    expect(await finances()).toEqual(before)
    expect(before.accounts).toHaveLength(1)
    server.db.$client.close()
  })
})

test('the log never holds names, amounts or bodies', async () => {
  const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  )
  const output = [process.stdout, process.stderr].map((stream) =>
    vi.spyOn(stream, 'write').mockReturnValue(true),
  )
  const name = 'Hidden name'
  const amount = 87_654_321
  const { id } = await addAccount({ name, balance: { date: '2026-12-01', amount } })
  const item = await addItem({ name, amount, toAccountId: id })
  await ok('updatePlannedItem', { id: item.id }, itemInput({ name, amount, fromAccountId: id }))
  await ok('setBalance', { id, date: '2026-12-20' }, { amount })
  await refused('invalid', 'createAccount', {}, { [name]: amount })
  await refused('conflict', 'deleteAccount', { id })
  await ok('exportData')
  for (const table of [accounts, balances, plannedItems]) await server.db.delete(table)
  await server.db.$client.execute('drop table accounts')
  await refused('internal', 'createAccount', {}, { ...accountInput, name })
  await refused('internal', 'updateAccount', { id }, { name })
  await refused('internal', 'createPlannedItem', {}, itemInput({ name, amount, toAccountId: id }))

  const calls = [...logs, ...output].flatMap((spy) => spy.mock.calls as unknown[][])
  const text = calls
    .flat()
    .map((part) => inspect(part))
    .join('\n')
  expect(text).toContain('Request failed')
  expect(text).not.toContain(name)
  expect(text).not.toContain(String(amount))
})

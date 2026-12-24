import { describe, expect, expectTypeOf, test } from 'vitest'
import { errorSchema, paramSchemas, routes, type RouteBody, type RouteResponse } from './api.ts'
import {
  centsSchema,
  isoDateSchema,
  plannedItemInputSchema,
  rateSchema,
  type Account,
  type PlannedItemInput,
} from './model.ts'

const a = '11111111-1111-4111-8111-111111111111'
const b = '22222222-2222-4222-8222-222222222222'
const vacation: PlannedItemInput = {
  kind: 'expense',
  name: 'Vacation',
  amount: 300_000,
  fromAccountId: a,
  toAccountId: null,
  toAmount: null,
  categoryId: b,
  date: '2027-06-15',
  repeat: null,
  endDate: null,
  enabled: true,
}
const transfer = { kind: 'transfer', toAccountId: b, categoryId: null } as const
const monthly = { unit: 'month', every: 1 } as const

describe('planned items', () => {
  const problems = (change: object) =>
    plannedItemInputSchema
      .safeParse({ ...vacation, ...change })
      .error?.issues.map((issue) => issue.path.join('.')) ?? []

  test.each([
    ['an expense', {}],
    ['no category', { categoryId: null }],
    ['income', { kind: 'income', fromAccountId: null, toAccountId: a }],
    ['a transfer', transfer],
    ['a transfer between currencies', { ...transfer, toAmount: 1 }],
    ['a transfer out of taler', { ...transfer, toAccountId: null }],
    ['repeating forever', { repeat: monthly }],
    ['repeating for one day', { repeat: monthly, endDate: vacation.date }],
  ])('%s is allowed', (_, change) => expect(problems(change)).toEqual([]))

  test.each([
    ['an expense from nowhere', { fromAccountId: null }, 'fromAccountId'],
    ['an expense to an account', { toAccountId: b }, 'toAccountId'],
    ['income to nowhere', { kind: 'income', fromAccountId: null }, 'toAccountId'],
    ['the same account twice', { ...transfer, toAccountId: a }, 'toAccountId'],
    ['a second amount on an expense', { toAmount: 1 }, 'toAmount'],
    ['a category on a transfer', { ...transfer, categoryId: b }, 'categoryId'],
    ['a zero amount', { amount: 0 }, 'amount'],
    ['a negative amount', { amount: -1 }, 'amount'],
    ['part of a cent', { amount: 10.5 }, 'amount'],
    ['an end date without repeating', { endDate: '2027-07-01' }, 'endDate'],
    ['an end before the start', { repeat: monthly, endDate: '2027-06-14' }, 'endDate'],
    ['repeating every 0 months', { repeat: { unit: 'month', every: 0 } }, 'repeat.every'],
    ['a blank name', { name: '  ' }, 'name'],
    ['an unknown field', { extra: 1 }, ''],
  ])('%s is refused', (_, change, field) => expect(problems(change)).toEqual([field]))
})

test('dates must exist and be YYYY-MM-DD', () => {
  expect(isoDateSchema.safeParse('2028-02-29').success).toBe(true)
  for (const date of [
    '2027-02-29',
    '2027-2-1',
    '2027-02-01T00:00:00Z',
    '1999-12-31',
    '2101-01-01',
  ]) {
    expect(isoDateSchema.safeParse(date).success, date).toBe(false)
  }
})

test('balances can be negative, but not beyond exact integers', () => {
  expect(centsSchema.safeParse(-50_000).success).toBe(true)
  expect(centsSchema.safeParse(Number.MAX_SAFE_INTEGER).success).toBe(false)
})

test('an account can change its name or its place in the total, but not nothing', () => {
  const { body } = routes.updateAccount
  for (const change of [{ name: 'A' }, { inTotal: false }, { name: 'A', inTotal: true }]) {
    expect(body.safeParse(change).success).toBe(true)
  }
  expect(body.safeParse({}).success).toBe(false)
  expect(body.safeParse({ currency: 'EUR' }).success).toBe(false)
})

test('EUR has no rate', () => {
  const rate = { perEuro: 4.435, date: '2026-12-24' }
  expect(rateSchema.safeParse({ ...rate, currency: 'PLN' }).success).toBe(true)
  expect(rateSchema.safeParse({ ...rate, currency: 'EUR' }).success).toBe(false)
})

describe('routes', () => {
  const all = Object.values(routes)

  test('only these work without a session', () => {
    const open = all.filter((r) => r.access === 'public').map((r) => `${r.method} ${r.path}`)
    expect(open).toEqual([
      'GET /api/health',
      'GET /api/session',
      'POST /api/setup/options',
      'POST /api/setup',
      'POST /api/login/options',
      'POST /api/login',
    ])
  })

  test('no two routes are the same', () => {
    const keys = all.map((r) => `${r.method} ${r.path}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  test('every path parameter has a check', () => {
    const names = all.flatMap((r) => [...r.path.matchAll(/:(\w+)/g)].map((m) => m[1]))
    expect(names.filter((name) => !Object.hasOwn(paramSchemas, name ?? ''))).toEqual([])
  })

  test('the types follow the schemas', () => {
    expectTypeOf<RouteBody<'createPlannedItem'>>().toEqualTypeOf<PlannedItemInput>()
    expectTypeOf<RouteResponse<'updateAccount'>>().toEqualTypeOf<Account>()
    expectTypeOf<RouteResponse<'login'>>().toEqualTypeOf<undefined>()
  })

  test('errors have a known code', () => {
    expect(errorSchema.safeParse({ error: 'conflict' }).success).toBe(true)
    expect(errorSchema.safeParse({ error: 'invalid', fields: { name: 'x' } }).success).toBe(true)
    expect(errorSchema.safeParse({ error: 'something else' }).success).toBe(false)
  })
})

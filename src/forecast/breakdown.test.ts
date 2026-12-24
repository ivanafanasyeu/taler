import { expect, test } from 'vitest'
import type { BreakdownInput } from '../shared/forecast.ts'
import type { PlannedItem } from '../shared/model.ts'
import { breakDown, breakdownStart } from './index.ts'
import { account, item, rates } from './testing.ts'

const monthly = { unit: 'month', every: 1 } as const

const expensesOf = (items: Partial<PlannedItem>[], fields: Partial<BreakdownInput> = {}) =>
  breakDown({
    accounts: [account('eur'), account('pln', 'PLN'), account('usd', 'USD')],
    plannedItems: items.map((fields) => item({ fromAccountId: 'eur', ...fields })),
    rates: rates(3, 2),
    from: '2027-01-01',
    until: '2027-12-31',
    ...fields,
  }).expense

test('income and expenses are added up by category, largest first', () => {
  const plannedItems = [
    item({ amount: 500, fromAccountId: 'eur', categoryId: 'food', repeat: monthly }),
    item({ amount: 700, fromAccountId: 'eur', categoryId: 'food' }),
    item({ amount: 9000, fromAccountId: 'eur' }),
    item({ amount: 8000, fromAccountId: 'eur', categoryId: 'fun', enabled: false }),
    item({ amount: 8000, fromAccountId: 'eur', categoryId: 'fun', date: '2028-01-01' }),
    item({ amount: 8000, fromAccountId: 'eur', kind: 'transfer' }),
    item({ amount: 8000, fromAccountId: 'eur', toAccountId: 'pln', toAmount: 24_000 }),
    item({ amount: 3000, toAccountId: 'pln', categoryId: 'salary' }),
  ]
  const result = breakDown({
    accounts: [account('eur'), account('pln', 'PLN')],
    plannedItems,
    rates: rates(3, 2),
    from: '2027-01-15',
    until: '2027-12-15',
  })
  expect(result).toEqual({
    income: [{ categoryId: 'salary', amount: 1000 }],
    expense: [
      { categoryId: null, amount: 9000 },
      { categoryId: 'food', amount: 6700 },
    ],
  })
})

test('a category is converted and rounded once', () => {
  // 33.33 euro cents three times, and half a euro cent.
  const items = [
    { fromAccountId: 'pln', repeat: { unit: 'week', every: 1 }, endDate: '2027-01-29' } as const,
    { fromAccountId: 'usd', amount: 1 },
  ]
  expect(expensesOf(items)).toEqual([{ categoryId: null, amount: 101 }])
})

test.each<[string, Partial<PlannedItem>, string, string, number]>([
  [
    'weekly',
    { date: '2020-01-01', repeat: { unit: 'week', every: 2 } },
    '2027-01-06',
    '2027-02-03',
    3,
  ],
  ['monthly on the 31st', { date: '2020-01-31', repeat: monthly }, '2027-02-28', '2027-04-30', 3],
  ['monthly, just missed', { date: '2020-01-31', repeat: monthly }, '2027-03-01', '2027-03-30', 0],
  [
    'every 5 months',
    { date: '2026-01-10', repeat: { unit: 'month', every: 5 } },
    '2026-06-11',
    '2027-04-10',
    2,
  ],
  [
    'yearly',
    { date: '2024-02-29', repeat: { unit: 'year', every: 1 } },
    '2027-02-28',
    '2028-02-29',
    2,
  ],
  [
    'ended before',
    { date: '2020-01-01', repeat: monthly, endDate: '2026-12-31' },
    '2027-01-01',
    '2027-12-31',
    0,
  ],
])('an old item counts only inside the range: %s', (_, fields, from, until, times) => {
  const amounts = expensesOf([{ amount: 1, ...fields }], { from, until }).map((row) => row.amount)
  expect(amounts).toEqual(times ? [times] : [])
})

test('where the breakdown starts', () => {
  const items = [item({ date: '2026-03-05', enabled: false }), item({ date: '2028-01-01' })]
  const starts = (['3m', '6m', '12m', 'year', 'all'] as const).map((range) =>
    breakdownStart(range, items, '2027-05-10'),
  )
  expect(starts).toEqual(['2027-05-10', '2027-05-10', '2027-05-10', '2027-01-01', '2026-03-05'])
  expect(breakdownStart('all', [item({ date: '2028-01-01' })], '2027-05-10')).toBe('2027-05-10')
})

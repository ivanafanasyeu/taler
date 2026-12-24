import { afterEach, describe, expect, test, vi } from 'vitest'
import type { ForecastInput } from '../shared/forecast.ts'
import type { PlannedItem } from '../shared/model.ts'
import { forecast } from './index.ts'
import { account, amountsOf, balance, input, item, rates, steps } from './testing.ts'

const stepsOf = (fields: Partial<ForecastInput>, accountId = 'a') => {
  const result = forecast(input(fields))
  return steps(result.days, amountsOf(result, accountId))
}

const lastOf = (fields: Partial<ForecastInput>) => {
  const result = forecast(input(fields))
  return {
    total: result.total.at(-1),
    accounts: result.accounts.map((line) => line.amounts.at(-1)),
  }
}

describe('the example in the plan', () => {
  const vacation = item({ amount: 300_000, fromAccountId: 'a', date: '2027-06-15' })
  const savings = item({
    amount: 50_000,
    toAccountId: 'a',
    date: '2027-01-20',
    repeat: { unit: 'month', every: 1 },
  })
  const year = { balances: [balance('a', '2027-01-10', 1_000_000)], until: '2028-01-10' }

  test('with the vacation', () => {
    expect(lastOf({ ...year, plannedItems: [savings, vacation] }).total).toBe(1_300_000)
  })

  test('with the vacation switched off', () => {
    const plannedItems = [savings, { ...vacation, enabled: false }]
    expect(lastOf({ ...year, plannedItems }).total).toBe(1_600_000)
  })
})

describe('the result', () => {
  test('has every day from today to the last day', () => {
    const result = forecast(input({ today: '2028-02-27', until: '2028-03-02' }))
    expect(result.days).toEqual([
      '2028-02-27',
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
      '2028-03-02',
    ])
    expect(result.total).toHaveLength(5)
    expect(amountsOf(result, 'a')).toHaveLength(5)
  })

  test('has one day when the last day is today', () => {
    const result = forecast(
      input({ balances: [balance('a', '2027-01-10', 700)], until: '2027-01-10' }),
    )
    expect(result).toEqual({
      days: ['2027-01-10'],
      accounts: [{ accountId: 'a', amounts: [700] }],
      total: [700],
    })
  })

  test('is 0 without accounts', () => {
    const result = forecast(input({ accounts: [], balances: [], until: '2027-01-12' }))
    expect(result.accounts).toEqual([])
    expect(result.total).toEqual([0, 0, 0])
  })

  test('lists accounts in the order they were given', () => {
    const result = forecast(
      input({
        accounts: [account('b'), account('a')],
        balances: [balance('a', '2027-01-10', 1), balance('b', '2027-01-10', 2)],
      }),
    )
    expect(result.accounts.map((line) => [line.accountId, line.amounts[0]])).toEqual([
      ['b', 2],
      ['a', 1],
    ])
  })
})

describe('where an account starts', () => {
  test('at its latest balance up to today, in any order', () => {
    const balances = [
      balance('a', '2026-12-01', 100),
      balance('a', '2027-01-08', 300),
      balance('a', '2027-01-15', 900),
      balance('a', '2026-12-20', 200),
    ]
    expect(stepsOf({ balances })).toEqual([['2027-01-10', 300]])
    expect(stepsOf({ balances: balances.toReversed() })).toEqual([['2027-01-10', 300]])
  })

  test('a balance dated today counts', () => {
    const balances = [balance('a', '2027-01-09', 100), balance('a', '2027-01-10', 200)]
    expect(stepsOf({ balances })).toEqual([['2027-01-10', 200]])
  })

  test('at its earliest later balance if it has no other, and is 0 before', () => {
    const balances = [balance('a', '2027-01-18', 900), balance('a', '2027-01-14', 500)]
    const expected = [
      ['2027-01-10', 0],
      ['2027-01-14', 500],
    ]
    expect(stepsOf({ balances })).toEqual(expected)
    expect(stepsOf({ balances: balances.toReversed() })).toEqual(expected)
  })

  test('a later start ignores items up to that day', () => {
    const plannedItems = ['2027-01-12', '2027-01-14', '2027-01-15'].map((date) =>
      item({ date, toAccountId: 'a' }),
    )
    expect(stepsOf({ balances: [balance('a', '2027-01-14', 500)], plannedItems })).toEqual([
      ['2027-01-10', 0],
      ['2027-01-14', 500],
      ['2027-01-15', 600],
    ])
  })

  test('is 0 throughout when it starts after the last day', () => {
    expect(stepsOf({ balances: [balance('a', '2027-01-21', 500)] })).toEqual([['2027-01-10', 0]])
  })

  test('balances of other accounts do not matter', () => {
    const fields = {
      accounts: [account('a'), account('b')],
      balances: [balance('a', '2027-01-05', 100), balance('b', '2027-01-09', 200)],
    }
    expect(stepsOf(fields, 'a')).toEqual([['2027-01-10', 100]])
    expect(stepsOf(fields, 'b')).toEqual([['2027-01-10', 200]])
  })
})

describe('which items count', () => {
  test('items after the balance, not on its day or before', () => {
    const plannedItems = ['2027-01-09', '2027-01-10', '2027-01-11'].map((date) =>
      item({ date, toAccountId: 'a' }),
    )
    expect(stepsOf({ plannedItems })).toEqual([
      ['2027-01-10', 0],
      ['2027-01-11', 100],
    ])
  })

  test('items between an old balance and today are already in the first amount', () => {
    const plannedItems = [
      item({ amount: 1, date: '2026-12-31', toAccountId: 'a' }),
      item({ amount: 10, date: '2027-01-01', toAccountId: 'a' }),
      item({ amount: 100, date: '2027-01-02', toAccountId: 'a' }),
      item({ amount: 1000, date: '2027-01-10', toAccountId: 'a' }),
    ]
    const balances = [balance('a', '2027-01-01', 5000)]
    expect(stepsOf({ balances, plannedItems })).toEqual([['2027-01-10', 6100]])
  })

  test('a repeating item that began before the balance continues after it', () => {
    const plannedItems = [
      item({ date: '2026-12-09', repeat: { unit: 'week', every: 1 }, toAccountId: 'a' }),
    ]
    // Wednesdays: 30 December is before the balance, 6 January is between it and today.
    const balances = [balance('a', '2027-01-01', 0)]
    expect(stepsOf({ balances, plannedItems })).toEqual([
      ['2027-01-10', 100],
      ['2027-01-13', 200],
      ['2027-01-20', 300],
    ])
  })

  test('an item on the last day counts, one after it does not', () => {
    const plannedItems = [
      item({ date: '2027-01-20', toAccountId: 'a' }),
      item({ date: '2027-01-21', toAccountId: 'a' }),
    ]
    expect(lastOf({ plannedItems }).total).toBe(100)
  })

  test('income adds, spending subtracts, and the amount can go below 0', () => {
    const plannedItems = [
      item({ amount: 250, date: '2027-01-12', toAccountId: 'a' }),
      item({ amount: 700, date: '2027-01-14', fromAccountId: 'a' }),
    ]
    expect(stepsOf({ balances: [balance('a', '2027-01-10', 100)], plannedItems })).toEqual([
      ['2027-01-10', 100],
      ['2027-01-12', 350],
      ['2027-01-14', -350],
    ])
  })

  test('an account can start below 0', () => {
    const result = lastOf({
      balances: [balance('a', '2027-01-10', -500)],
      plannedItems: [item({ toAccountId: 'a' })],
    })
    expect(result).toEqual({ total: -400, accounts: [-400] })
  })

  test('items that are switched off do nothing', () => {
    expect(lastOf({ plannedItems: [item({ toAccountId: 'a', enabled: false })] }).total).toBe(0)
  })

  test('several items on one day are added up', () => {
    const plannedItems = [
      item({ amount: 500, toAccountId: 'a' }),
      item({ amount: 30, fromAccountId: 'a' }),
    ]
    expect(stepsOf({ plannedItems })).toEqual([
      ['2027-01-10', 0],
      ['2027-01-15', 470],
    ])
  })
})

describe('repeating', () => {
  const datesOf = (fields: Partial<PlannedItem>, until: string) =>
    stepsOf({
      balances: [balance('a', '2026-01-01', 0)],
      today: '2026-01-01',
      until,
      plannedItems: [item({ toAccountId: 'a', ...fields })],
    })
      .slice(1)
      .map(([date]) => date)

  test.each<[string, Partial<PlannedItem>, string, string[]]>([
    [
      'every week',
      { date: '2027-02-22', repeat: { unit: 'week', every: 1 } },
      '2027-03-10',
      ['2027-02-22', '2027-03-01', '2027-03-08'],
    ],
    [
      'every 2 weeks, over a year end',
      { date: '2026-12-15', repeat: { unit: 'week', every: 2 } },
      '2027-01-26',
      ['2026-12-15', '2026-12-29', '2027-01-12', '2027-01-26'],
    ],
    [
      'every month',
      { date: '2026-11-15', repeat: { unit: 'month', every: 1 } },
      '2027-02-14',
      ['2026-11-15', '2026-12-15', '2027-01-15'],
    ],
    [
      'every month on the 31st',
      { date: '2027-01-31', repeat: { unit: 'month', every: 1 } },
      '2027-06-30',
      ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30'],
    ],
    [
      'every month on the 31st in a leap year',
      { date: '2028-01-31', repeat: { unit: 'month', every: 1 } },
      '2028-03-31',
      ['2028-01-31', '2028-02-29', '2028-03-31'],
    ],
    [
      'every month on the 30th',
      { date: '2027-01-30', repeat: { unit: 'month', every: 1 } },
      '2027-03-31',
      ['2027-01-30', '2027-02-28', '2027-03-30'],
    ],
    [
      'every 3 months from the end of November',
      { date: '2026-11-30', repeat: { unit: 'month', every: 3 } },
      '2027-08-31',
      ['2026-11-30', '2027-02-28', '2027-05-30', '2027-08-30'],
    ],
    [
      'every year',
      { date: '2026-05-10', repeat: { unit: 'year', every: 1 } },
      '2028-05-10',
      ['2026-05-10', '2027-05-10', '2028-05-10'],
    ],
    [
      'every 2 years',
      { date: '2027-05-10', repeat: { unit: 'year', every: 2 } },
      '2032-01-01',
      ['2027-05-10', '2029-05-10', '2031-05-10'],
    ],
    [
      'every year on 29 February',
      { date: '2028-02-29', repeat: { unit: 'year', every: 1 } },
      '2032-12-31',
      ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'],
    ],
    [
      'every 4 years on 29 February, and 2100 is not a leap year',
      { date: '2092-02-29', repeat: { unit: 'year', every: 4 } },
      '2100-12-31',
      ['2092-02-29', '2096-02-29', '2100-02-28'],
    ],
    [
      'until an end date, which counts',
      { date: '2027-01-05', repeat: { unit: 'week', every: 1 }, endDate: '2027-01-19' },
      '2027-03-01',
      ['2027-01-05', '2027-01-12', '2027-01-19'],
    ],
    [
      'until an end date between two dates',
      { date: '2027-01-05', repeat: { unit: 'week', every: 1 }, endDate: '2027-01-18' },
      '2027-03-01',
      ['2027-01-05', '2027-01-12'],
    ],
    [
      'until an end date on a shortened month',
      { date: '2027-01-31', repeat: { unit: 'month', every: 1 }, endDate: '2027-02-28' },
      '2027-06-01',
      ['2027-01-31', '2027-02-28'],
    ],
    [
      'for one day',
      { date: '2027-01-05', repeat: { unit: 'month', every: 1 }, endDate: '2027-01-05' },
      '2027-06-01',
      ['2027-01-05'],
    ],
    ['never', { date: '2027-01-05' }, '2028-12-31', ['2027-01-05']],
  ])('%s', (_, fields, until, expected) => expect(datesOf(fields, until)).toEqual(expected))
})

describe('transfers', () => {
  const two = {
    accounts: [account('a'), account('b')],
    balances: [balance('a', '2027-01-10', 1000), balance('b', '2027-01-10', 50)],
  }

  test('move money and leave the total alone', () => {
    const plannedItems = [item({ amount: 300, fromAccountId: 'a', toAccountId: 'b' })]
    const result = forecast(input({ ...two, plannedItems }))
    expect(steps(result.days, amountsOf(result, 'a'))).toEqual([
      ['2027-01-10', 1000],
      ['2027-01-15', 700],
    ])
    expect(steps(result.days, amountsOf(result, 'b'))).toEqual([
      ['2027-01-10', 50],
      ['2027-01-15', 350],
    ])
    expect(steps(result.days, result.total)).toEqual([['2027-01-10', 1050]])
  })

  test('count only for the account whose balance is older', () => {
    const balances = [balance('a', '2027-01-05', 1000), balance('b', '2027-01-08', 50)]
    const plannedItems = [
      item({ amount: 300, date: '2027-01-07', fromAccountId: 'a', toAccountId: 'b' }),
    ]
    expect(lastOf({ ...two, balances, plannedItems })).toEqual({ total: 750, accounts: [700, 50] })
  })
})

describe('currencies', () => {
  test('an item in the currency of its account is not converted', () => {
    const fields = {
      accounts: [account('a', 'PLN')],
      rates: rates(4.435, 1.0686),
      plannedItems: [item({ amount: 12_345, currency: 'PLN', toAccountId: 'a' })],
    }
    expect(lastOf(fields).accounts).toEqual([12_345])
  })

  test.each([
    ['EUR', 'PLN', 4000],
    ['PLN', 'EUR', 250],
    ['USD', 'PLN', 3200],
    ['PLN', 'USD', 313],
  ] as const)('1000 from %s to %s', (currency, accountCurrency, expected) => {
    const fields = {
      accounts: [account('a', accountCurrency)],
      plannedItems: [item({ amount: 1000, currency, toAccountId: 'a' })],
    }
    expect(lastOf(fields).accounts).toEqual([expected])
  })

  test('a transfer between currencies', () => {
    const fields = {
      accounts: [account('a', 'EUR'), account('b', 'PLN')],
      balances: [balance('a', '2027-01-10', 10_000), balance('b', '2027-01-10', 0)],
      plannedItems: [item({ amount: 2000, fromAccountId: 'a', toAccountId: 'b' })],
    }
    expect(lastOf(fields)).toEqual({ total: 10_000, accounts: [8000, 8000] })
  })

  test('a transfer in a third currency is rounded separately for each account', () => {
    const fields = {
      accounts: [account('a', 'EUR'), account('b', 'PLN')],
      balances: [balance('a', '2027-01-10', 0), balance('b', '2027-01-10', 0)],
      rates: rates(3, 2),
      // 50.5 euro cents and 151.5 grosze.
      plannedItems: [item({ amount: 101, currency: 'USD', fromAccountId: 'a', toAccountId: 'b' })],
    }
    expect(lastOf(fields).accounts).toEqual([-51, 152])
  })

  test('each time an item happens is rounded', () => {
    const fields = {
      rates: rates(3, 2),
      until: '2027-01-31',
      // 33.33 euro cents, three times.
      plannedItems: [
        item({ currency: 'PLN', toAccountId: 'a', repeat: { unit: 'week', every: 1 } }),
      ],
    }
    expect(lastOf(fields).accounts).toEqual([99])
  })

  const totalOf = (pln: number, usd: number) =>
    lastOf({
      accounts: [account('a', 'PLN'), account('b', 'USD')],
      balances: [balance('a', '2027-01-10', pln), balance('b', '2027-01-10', usd)],
      rates: rates(3, 2),
    }).total

  test('the total is in EUR', () => expect(totalOf(300, 1000)).toBe(600))

  test('the total is rounded once', () => expect(totalOf(101, 1)).toBe(34))

  test('half a cent rounds away from 0 on both sides', () => {
    expect(totalOf(0, 101)).toBe(51)
    expect(totalOf(0, -101)).toBe(-51)
  })

  test('a total just below 0 is 0, not -0', () => expect(totalOf(-1, 0)).toBe(0))
})

test('an amount that returns to 0 is not -0', () => {
  const result = lastOf({
    balances: [balance('a', '2027-01-10', -100)],
    plannedItems: [item({ toAccountId: 'a' })],
  })
  expect(result.total).toBe(0)
  expect(result.accounts[0]).toBe(0)
})

const mixed = input({
  accounts: [account('a'), account('b', 'PLN'), account('c', 'USD')],
  balances: [
    balance('a', '2027-01-01', 1000),
    balance('a', '2027-01-05', 2000),
    balance('b', '2027-01-08', 777),
    balance('c', '2027-01-12', 333),
  ],
  plannedItems: [
    item({ fromAccountId: 'a', toAccountId: 'b', repeat: { unit: 'week', every: 1 } }),
    item({ currency: 'USD', date: '2027-01-07', toAccountId: 'a' }),
    item({ currency: 'PLN', date: '2027-01-14', fromAccountId: 'c' }),
  ],
  rates: rates(4.435, 1.0686),
})

test('the order of balances, items and rates does not matter', () => {
  const reversed = {
    ...mixed,
    balances: mixed.balances.toReversed(),
    plannedItems: mixed.plannedItems.toReversed(),
    rates: mixed.rates.toReversed(),
  }
  expect(forecast(reversed)).toEqual(forecast(mixed))
})

test('the input is not changed', () => {
  const before = structuredClone(mixed)
  forecast(mixed)
  expect(mixed).toEqual(before)
})

describe('time zones', () => {
  afterEach(() => void vi.unstubAllEnvs())

  test.each([
    ['America/Los_Angeles', 480],
    ['Europe/Warsaw', -60],
    ['Pacific/Kiritimati', -840],
  ])('%s gives the same days', (zone, offset) => {
    vi.stubEnv('TZ', zone)
    expect(new Date(2027, 0, 1).getTimezoneOffset()).toBe(offset)

    const plannedItems = [
      item({ date: '2027-01-31', repeat: { unit: 'month', every: 1 }, toAccountId: 'a' }),
      item({
        amount: 7,
        date: '2027-02-01',
        repeat: { unit: 'month', every: 1 },
        toAccountId: 'a',
      }),
    ]
    const result = forecast(input({ plannedItems, until: '2027-12-31' }))
    expect(new Set(result.days).size).toBe(356)
    expect(result.days.at(-1)).toBe('2027-12-31')
    expect(steps(result.days, result.total).slice(0, 6)).toEqual([
      ['2027-01-10', 0],
      ['2027-01-31', 100],
      ['2027-02-01', 107],
      ['2027-02-28', 207],
      ['2027-03-01', 214],
      ['2027-03-31', 314],
    ])
  })
})

describe('broken input is refused', () => {
  test.each<[string, Partial<ForecastInput>, string]>([
    [
      'no rate for an account',
      { accounts: [account('a', 'PLN')], rates: [] },
      'Forecast: an exchange rate is missing',
    ],
    [
      'no rate for an item',
      { plannedItems: [item({ currency: 'USD', toAccountId: 'a' })], rates: [] },
      'Forecast: an exchange rate is missing',
    ],
    [
      'an unknown account',
      { plannedItems: [item({ fromAccountId: 'a', toAccountId: 'x' })] },
      'Forecast: an item refers to an unknown account',
    ],
    [
      'an unknown account in an item that is off',
      { plannedItems: [item({ toAccountId: 'x', enabled: false })] },
      'Forecast: an item refers to an unknown account',
    ],
    ['an account without a balance', { balances: [] }, 'Forecast: an account has no balance'],
    ['a last day before today', { until: '2027-01-09' }, 'Forecast: the last day is before today'],
  ])('%s', (_, fields, message) => {
    expect(() => forecast(input(fields))).toThrow(new Error(message))
  })

  test('rates are not needed when everything is in EUR', () => {
    expect(lastOf({ rates: [], plannedItems: [item({ toAccountId: 'a' })] }).total).toBe(100)
  })
})

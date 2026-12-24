import dayjs from 'dayjs'
import type { Finances, IsoDate } from '../../shared/model.ts'

const id = (last: number) => `00000000-0000-4000-8000-${String(last).padStart(12, '0')}`
const everyday = id(1)
const savings = id(2)
const travel = id(3)

/** Invented data around today, so the demo never looks out of date. */
export function demoFinances(today: IsoDate): Finances {
  const inDays = (days: number) => dayjs(today).add(days, 'day').format('YYYY-MM-DD')
  const inMonths = (months: number) => dayjs(today).add(months, 'month').format('YYYY-MM-DD')
  const monthly = { unit: 'month', every: 1 } as const
  const once = { repeat: null, endDate: null, enabled: true } as const
  const forever = { endDate: null, enabled: true } as const

  return {
    accounts: [
      { id: everyday, name: 'Everyday', currency: 'EUR' },
      { id: savings, name: 'Savings', currency: 'EUR' },
      { id: travel, name: 'Travel', currency: 'PLN' },
    ],
    balances: [
      { accountId: everyday, date: today, amount: 1_840_50 },
      { accountId: savings, date: today, amount: 9_500_00 },
      { accountId: travel, date: today, amount: 2_600_00 },
    ],
    plannedItems: [
      {
        ...forever,
        id: id(11),
        name: 'Salary',
        amount: 2_900_00,
        currency: 'EUR',
        fromAccountId: null,
        toAccountId: everyday,
        date: inDays(6),
        repeat: monthly,
      },
      {
        ...forever,
        id: id(12),
        name: 'Rent',
        amount: 1_050_00,
        currency: 'EUR',
        fromAccountId: everyday,
        toAccountId: null,
        date: inDays(9),
        repeat: monthly,
      },
      {
        ...forever,
        id: id(13),
        name: 'Food and transport',
        amount: 210_00,
        currency: 'EUR',
        fromAccountId: everyday,
        toAccountId: null,
        date: inDays(2),
        repeat: { unit: 'week', every: 1 },
      },
      {
        ...forever,
        id: id(14),
        name: 'Monthly saving',
        amount: 700_00,
        currency: 'EUR',
        fromAccountId: everyday,
        toAccountId: savings,
        date: inDays(10),
        repeat: monthly,
      },
      {
        ...forever,
        id: id(15),
        name: 'Insurance',
        amount: 380_00,
        currency: 'EUR',
        fromAccountId: savings,
        toAccountId: null,
        date: inMonths(3),
        repeat: { unit: 'year', every: 1 },
      },
      {
        ...once,
        id: id(16),
        name: 'Summer vacation',
        amount: 3_000_00,
        currency: 'EUR',
        fromAccountId: savings,
        toAccountId: null,
        date: inMonths(6),
      },
      {
        ...once,
        id: id(17),
        name: 'Mountain weekend',
        amount: 1_400_00,
        currency: 'PLN',
        fromAccountId: travel,
        toAccountId: null,
        date: inMonths(2),
      },
    ],
    rates: [
      { currency: 'PLN', perEuro: 4.435, date: inDays(-3) },
      { currency: 'USD', perEuro: 1.0686, date: inDays(-3) },
    ],
  }
}

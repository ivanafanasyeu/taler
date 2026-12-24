import dayjs from 'dayjs'
import type { Category, Finances, IsoDate, PlannedItem } from '../../shared/model.ts'

const id = (last: number) => `00000000-0000-4000-8000-${String(last).padStart(12, '0')}`
const everyday = id(1)
const savings = id(2)
const travel = id(3)

const salary = id(21)
const sideWork = id(22)
const home = id(31)
const food = id(32)
const transport = id(33)
const insurance = id(34)
const trips = id(35)

const categories: Category[] = [
  { id: salary, kind: 'income', name: 'Salary', icon: 'briefcase', color: 'green' },
  { id: sideWork, kind: 'income', name: 'Side work', icon: 'chart', color: 'violet' },
  { id: home, kind: 'expense', name: 'Home', icon: 'home', color: 'blue' },
  { id: food, kind: 'expense', name: 'Food', icon: 'food', color: 'orange' },
  { id: transport, kind: 'expense', name: 'Transport', icon: 'bus', color: 'teal' },
  { id: insurance, kind: 'expense', name: 'Insurance', icon: 'shield', color: 'indigo' },
  { id: trips, kind: 'expense', name: 'Travel', icon: 'plane', color: 'pink' },
]

const monthly = { unit: 'month', every: 1 } as const

const item = (
  fields: Pick<PlannedItem, 'id' | 'kind' | 'name' | 'amount' | 'date'> & Partial<PlannedItem>,
): PlannedItem => ({
  fromAccountId: null,
  toAccountId: null,
  toAmount: null,
  categoryId: null,
  repeat: null,
  endDate: null,
  enabled: true,
  ...fields,
})

/** Invented data around today, so the demo never looks out of date. */
export function demoFinances(today: IsoDate): Finances {
  const inDays = (days: number) => dayjs(today).add(days, 'day').format('YYYY-MM-DD')
  const inMonths = (months: number) => dayjs(today).add(months, 'month').format('YYYY-MM-DD')
  const since = (days: number) =>
    dayjs(today).add(days, 'day').subtract(4, 'month').format('YYYY-MM-DD')

  return {
    accounts: [
      { id: everyday, name: 'Everyday', currency: 'EUR', inTotal: true },
      { id: savings, name: 'Savings', currency: 'EUR', inTotal: true },
      { id: travel, name: 'Travel', currency: 'PLN', inTotal: true },
    ],
    balances: [
      { accountId: everyday, date: today, amount: 1_840_50 },
      { accountId: savings, date: today, amount: 9_500_00 },
      { accountId: travel, date: today, amount: 2_600_00 },
    ],
    categories,
    plannedItems: [
      item({
        id: id(11),
        kind: 'income',
        name: 'Salary',
        amount: 2_900_00,
        toAccountId: everyday,
        categoryId: salary,
        date: since(6),
        repeat: monthly,
      }),
      item({
        id: id(12),
        kind: 'income',
        name: 'Weekend lessons',
        amount: 240_00,
        toAccountId: everyday,
        categoryId: sideWork,
        date: since(14),
        repeat: { unit: 'month', every: 2 },
      }),
      item({
        id: id(13),
        kind: 'expense',
        name: 'Rent',
        amount: 1_050_00,
        fromAccountId: everyday,
        categoryId: home,
        date: since(9),
        repeat: monthly,
      }),
      item({
        id: id(14),
        kind: 'expense',
        name: 'Groceries',
        amount: 110_00,
        fromAccountId: everyday,
        categoryId: food,
        date: inDays(2 - 17 * 7),
        repeat: { unit: 'week', every: 1 },
      }),
      item({
        id: id(15),
        kind: 'expense',
        name: 'Train pass',
        amount: 49_00,
        fromAccountId: everyday,
        categoryId: transport,
        date: since(4),
        repeat: monthly,
      }),
      item({
        id: id(16),
        kind: 'transfer',
        name: 'Monthly saving',
        amount: 700_00,
        fromAccountId: everyday,
        toAccountId: savings,
        date: inDays(10),
        repeat: monthly,
      }),
      item({
        id: id(17),
        kind: 'transfer',
        name: 'Pocket cash',
        amount: 120_00,
        fromAccountId: everyday,
        date: inDays(5),
        repeat: monthly,
      }),
      item({
        id: id(18),
        kind: 'transfer',
        name: 'Money for the mountains',
        amount: 250_00,
        fromAccountId: savings,
        toAccountId: travel,
        toAmount: 1_100_00,
        date: inMonths(1),
      }),
      item({
        id: id(19),
        kind: 'expense',
        name: 'Mountain weekend',
        amount: 1_400_00,
        fromAccountId: travel,
        categoryId: trips,
        date: inMonths(2),
      }),
      item({
        id: id(20),
        kind: 'expense',
        name: 'Home insurance',
        amount: 380_00,
        fromAccountId: savings,
        categoryId: insurance,
        date: inMonths(3),
        repeat: { unit: 'year', every: 1 },
      }),
      item({
        id: id(23),
        kind: 'expense',
        name: 'Birthday party',
        amount: 260_00,
        fromAccountId: everyday,
        date: inMonths(4),
      }),
      item({
        id: id(24),
        kind: 'expense',
        name: 'Summer vacation',
        amount: 3_000_00,
        fromAccountId: savings,
        categoryId: trips,
        date: inMonths(6),
      }),
      item({
        id: id(25),
        kind: 'expense',
        name: 'Bicycle repair',
        amount: 85_00,
        fromAccountId: everyday,
        categoryId: transport,
        date: inDays(-20),
      }),
    ],
    rates: [
      { currency: 'PLN', perEuro: 4.435, date: inDays(-3) },
      { currency: 'USD', perEuro: 1.0686, date: inDays(-3) },
    ],
  }
}

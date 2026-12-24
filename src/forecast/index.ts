import type {
  BreakDown,
  BreakdownStart,
  ChartRange,
  Forecast,
  RangeEnd,
} from '../shared/forecast.ts'
import type { Balance, Cents, Currency, Id, PlannedItem } from '../shared/model.ts'
import { addMonths, monthsBetween, toDay, toIsoDate, type DayNumber } from './dates.ts'
import { createConverter } from './money.ts'

const occurrences = (
  { date, repeat, endDate }: PlannedItem,
  from: DayNumber,
  until: DayNumber,
): DayNumber[] => {
  const first = toDay(date)
  if (repeat === null) return first >= from && first <= until ? [first] : []

  const last = endDate === null ? until : Math.min(until, toDay(endDate))
  const months = repeat.unit === 'year' ? repeat.every * 12 : repeat.every
  const [dayOf, skipped] =
    repeat.unit === 'week'
      ? [
          (count: number) => first + count * repeat.every * 7,
          Math.floor((from - first) / (repeat.every * 7)),
        ]
      : [
          (count: number) => addMonths(first, count * months),
          Math.floor(monthsBetween(first, from) / months),
        ]

  const days: DayNumber[] = []
  for (let count = Math.max(skipped, 0), day = dayOf(count); day <= last; day = dayOf(++count)) {
    if (day >= from) days.push(day)
  }
  return days
}

const findStart = (balances: Balance[], today: string): Balance => {
  let start: Balance | undefined
  for (const balance of balances) {
    const isBetter =
      start === undefined ||
      (balance.date <= today
        ? start.date > today || balance.date > start.date
        : start.date > today && balance.date < start.date)
    if (isBetter) start = balance
  }
  if (start === undefined) throw new Error('Forecast: an account has no balance')
  return start
}

export const forecast: Forecast = ({ accounts, balances, plannedItems, rates, today, until }) => {
  const firstDay = toDay(today)
  const lastDay = toDay(until)
  if (until < today) throw new Error('Forecast: the last day is before today')
  const length = lastDay - firstDay + 1
  const { checkRate, totalInMain } = createConverter(rates)

  // Everything up to today is already part of today's amount.
  const add = (changes: Cents[], day: DayNumber, amount: Cents) => {
    const index = Math.max(day - firstDay, 0)
    if (index < length) changes[index] = (changes[index] ?? 0) + amount
  }

  const lines = new Map(
    accounts.map(({ id, currency }) => {
      checkRate(currency)
      const start = findStart(
        balances.filter((balance) => balance.accountId === id),
        today,
      )
      const line = {
        currency,
        startDay: toDay(start.date),
        changes: Array.from<Cents>({ length }).fill(0),
      }
      add(line.changes, line.startDay, start.amount)
      return [id, line] as const
    }),
  )

  const findLine = (accountId: Id) => {
    const line = lines.get(accountId)
    if (line === undefined) throw new Error('Forecast: an item refers to an unknown account')
    return line
  }

  for (const item of plannedItems) {
    const sides = [
      { accountId: item.fromAccountId, amount: -item.amount },
      { accountId: item.toAccountId, amount: item.toAmount ?? item.amount },
    ].flatMap(({ accountId, amount }) =>
      accountId === null ? [] : { line: findLine(accountId), amount },
    )
    if (!item.enabled) continue

    const from = Math.min(...sides.map(({ line }) => line.startDay)) + 1
    for (const day of occurrences(item, from, lastDay)) {
      for (const { line, amount } of sides) {
        if (day > line.startDay) add(line.changes, day, amount)
      }
    }
  }

  const results = accounts.map(({ id, currency, inTotal }) => {
    let amount = 0
    return {
      accountId: id,
      currency,
      inTotal,
      amounts: findLine(id).changes.map((change) => (amount += change)),
    }
  })

  const counted = results.filter(({ inTotal }) => inTotal)
  const total = Array.from({ length }, (_, index) => {
    const sums = new Map<Currency, Cents>()
    for (const { currency, amounts } of counted) {
      sums.set(currency, (sums.get(currency) ?? 0) + (amounts[index] ?? 0))
    }
    return totalInMain(sums)
  })

  return {
    days: Array.from({ length }, (_, index) => toIsoDate(firstDay + index)),
    accounts: results.map(({ accountId, amounts }) => ({ accountId, amounts })),
    total,
  }
}

const rangeMonths: Record<Exclude<ChartRange, 'year'>, number> = {
  '3m': 3,
  '6m': 6,
  '12m': 12,
  all: 12,
}

export const rangeEnd: RangeEnd = (range, items, today) => {
  if (range === 'year') return `${today.slice(0, 4)}-12-31`
  const end = toIsoDate(addMonths(toDay(today), rangeMonths[range]))
  if (range !== 'all') return end
  return items.reduce((latest, { date, endDate }) => {
    const last = endDate ?? date
    return last > latest ? last : latest
  }, end)
}

export const breakDown: BreakDown = ({ accounts, plannedItems, rates, from, until }) => {
  const { totalInMain } = createConverter(rates)
  const currencyOf = new Map(accounts.map(({ id, currency }) => [id, currency]))

  const totalsOf = (kind: 'income' | 'expense') => {
    const categories = new Map<Id | null, Map<Currency, Cents>>()
    for (const item of plannedItems) {
      if (item.kind !== kind || !item.enabled) continue
      const currency = currencyOf.get(
        (kind === 'income' ? item.toAccountId : item.fromAccountId) ?? '',
      )
      if (currency === undefined) throw new Error('Breakdown: an item refers to an unknown account')
      const sums = categories.get(item.categoryId) ?? new Map<Currency, Cents>()
      const times = occurrences(item, toDay(from), toDay(until)).length
      sums.set(currency, (sums.get(currency) ?? 0) + item.amount * times)
      categories.set(item.categoryId, sums)
    }
    return Array.from(categories, ([categoryId, sums]) => ({
      categoryId,
      amount: totalInMain(sums),
    }))
      .filter(({ amount }) => amount > 0)
      .toSorted((a, b) => b.amount - a.amount)
  }

  return { income: totalsOf('income'), expense: totalsOf('expense') }
}

export const breakdownStart: BreakdownStart = (range, items, today) => {
  if (range === 'year') return `${today.slice(0, 4)}-01-01`
  if (range !== 'all') return today
  return items.reduce((earliest, { date }) => (date < earliest ? date : earliest), today)
}

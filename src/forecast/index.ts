import type { ChartRange, Forecast, RangeEnd } from '../shared/forecast.ts'
import type { Balance, Cents, Currency, Id, PlannedItem } from '../shared/model.ts'
import { addMonths, toDay, toIsoDate, type DayNumber } from './dates.ts'
import { createConverter } from './money.ts'

const occurrences = ({ date, repeat, endDate }: PlannedItem, until: DayNumber): DayNumber[] => {
  const first = toDay(date)
  if (repeat === null) return first <= until ? [first] : []

  const last = endDate === null ? until : Math.min(until, toDay(endDate))
  const dayOf = (count: number) => {
    const step = count * repeat.every
    if (repeat.unit === 'week') return first + step * 7
    return addMonths(first, repeat.unit === 'year' ? step * 12 : step)
  }
  const days: DayNumber[] = []
  for (let count = 0, day = first; day <= last; day = dayOf(++count)) days.push(day)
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
  const { checkRate, convert, totalInMain } = createConverter(rates)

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
      { accountId: item.fromAccountId, sign: -1 },
      { accountId: item.toAccountId, sign: 1 },
    ].flatMap(({ accountId, sign }) => {
      if (accountId === null) return []
      const line = findLine(accountId)
      return { line, amount: sign * convert(item.amount, item.currency, line.currency) }
    })
    if (!item.enabled) continue

    for (const day of occurrences(item, lastDay)) {
      for (const { line, amount } of sides) {
        if (day > line.startDay) add(line.changes, day, amount)
      }
    }
  }

  const results = accounts.map(({ id, currency }) => {
    let amount = 0
    return {
      accountId: id,
      currency,
      amounts: findLine(id).changes.map((change) => (amount += change)),
    }
  })

  const total = Array.from({ length }, (_, index) => {
    const sums = new Map<Currency, Cents>()
    for (const { currency, amounts } of results) {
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

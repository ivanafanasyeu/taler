import dayjs from 'dayjs'
import type { Forecast, RangeEnd } from '../../shared/forecast.ts'
import type { Currency, IsoDate, PlannedItem, Rate } from '../../shared/model.ts'

// Stands in for src/forecast until that is merged. Delete this file then.

const iso = (day: dayjs.Dayjs) => day.format('YYYY-MM-DD')

function datesOf(item: PlannedItem, until: IsoDate): IsoDate[] {
  const last = item.endDate !== null && item.endDate < until ? item.endDate : until
  const dates: IsoDate[] = []
  for (let i = 0; ; i++) {
    const date = item.repeat
      ? iso(dayjs(item.date).add(i * item.repeat.every, item.repeat.unit))
      : item.date
    if (date > last) return dates
    dates.push(date)
    if (!item.repeat) return dates
  }
}

function convert(cents: number, from: Currency, to: Currency, rates: Rate[]) {
  if (from === to) return cents
  const perEuro = (currency: Currency) =>
    rates.find((rate) => rate.currency === currency)?.perEuro ?? 1
  return Math.round((cents / perEuro(from)) * perEuro(to))
}

export const forecast: Forecast = ({ today, until, ...finances }) => {
  const days: IsoDate[] = []
  for (let day = dayjs(today); iso(day) <= until; day = day.add(1, 'day')) days.push(iso(day))

  const accounts = finances.accounts.map(({ id, currency }) => {
    const own = finances.balances
      .filter(({ accountId }) => accountId === id)
      .toSorted((a, b) => a.date.localeCompare(b.date))
    const start = own.findLast(({ date }) => date <= today) ?? own[0]
    const changes = new Map<IsoDate, number>()
    const add = (date: IsoDate, cents: number) => {
      const day = date < today ? today : date
      changes.set(day, (changes.get(day) ?? 0) + cents)
    }
    if (start) add(start.date, start.amount)
    for (const item of finances.plannedItems) {
      const sign = item.toAccountId === id ? 1 : item.fromAccountId === id ? -1 : 0
      if (!item.enabled || sign === 0) continue
      const amount = sign * convert(item.amount, item.currency, currency, finances.rates)
      for (const date of datesOf(item, until)) {
        if (start && date > start.date) add(date, amount)
      }
    }
    let amount = 0
    return {
      accountId: id,
      currency,
      amounts: days.map((day) => (amount += changes.get(day) ?? 0)),
    }
  })

  return {
    days,
    accounts: accounts.map(({ accountId, amounts }) => ({ accountId, amounts })),
    total: days.map((_, i) =>
      accounts.reduce(
        (sum, { amounts, currency }) =>
          sum + convert(amounts[i] ?? 0, currency, 'EUR', finances.rates),
        0,
      ),
    ),
  }
}

export const rangeEnd: RangeEnd = (range, items, today) => {
  if (range === 'year') return `${today.slice(0, 4)}-12-31`
  const months = { '3m': 3, '6m': 6, '12m': 12, all: 12 }[range]
  const end = iso(dayjs(today).add(months, 'month'))
  if (range !== 'all') return end
  return items.reduce((last, item) => {
    const date = item.endDate ?? item.date
    return date > last ? date : last
  }, end)
}

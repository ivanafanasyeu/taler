import type { ChartRange } from '../../shared/forecast.ts'
import {
  MAIN_CURRENCY,
  type Category,
  type Cents,
  type Finances,
  type IsoDate,
} from '../../shared/model.ts'
import { breakDown, breakdownStart, rangeEnd } from '../../forecast/index.ts'

export interface Slice {
  category: Category | null
  amount: Cents
  /** Of the whole, from 0 to 1. */
  share: number
  isConverted: boolean
}

export interface Spread {
  from: IsoDate
  until: IsoDate
  income: Slice[]
  expense: Slice[]
}

/** Income and expenses by category, for the pie charts. */
export function buildSpread(finances: Finances, range: ChartRange, today: IsoDate): Spread {
  const { accounts, categories, plannedItems, rates } = finances
  const from = breakdownStart(range, plannedItems, today)
  const until = rangeEnd(range, plannedItems, today)
  const all = breakDown({ accounts, plannedItems, rates, from, until })

  const foreign = new Set(
    accounts.filter(({ currency }) => currency !== MAIN_CURRENCY).map(({ id }) => id),
  )
  const converted = breakDown({
    accounts,
    plannedItems: plannedItems.filter(({ kind, fromAccountId, toAccountId }) =>
      foreign.has((kind === 'income' ? toAccountId : fromAccountId) ?? ''),
    ),
    rates,
    from,
    until,
  })

  const slicesOf = (kind: Category['kind']) => {
    const total = totalOf(all[kind])
    return all[kind].map(({ categoryId, amount }) => ({
      category: categories.find(({ id }) => id === categoryId) ?? null,
      amount,
      share: amount / total,
      isConverted: converted[kind].some((entry) => entry.categoryId === categoryId),
    }))
  }
  return { from, until, income: slicesOf('income'), expense: slicesOf('expense') }
}

export const totalOf = (slices: { amount: Cents }[]): Cents =>
  slices.reduce((sum, { amount }) => sum + amount, 0)

export function showShare(share: number) {
  const percent = Math.round(share * 100)
  if (percent === 0) return '<1%'
  return percent === 100 && share < 1 ? '>99%' : `${percent}%`
}

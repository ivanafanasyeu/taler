import type { Category, Cents, Finances, Id, IsoDate, PlannedItem } from './model.ts'

export interface ForecastInput extends Finances {
  today: IsoDate
  until: IsoDate
}

export interface ForecastResult {
  days: IsoDate[]
  accounts: { accountId: Id; amounts: Cents[] }[]
  total: Cents[]
}

/**
 * - An account starts from its latest balance dated `today` or earlier. If it has none, it starts
 *   from its earliest later balance, and is 0 before that day.
 * - Items dated after that balance are applied, including those before `today`.
 * - A monthly item on the 31st falls on the last day of shorter months and returns to the 31st.
 *   A yearly item on 29 February falls on the 28th in other years.
 * - An item takes `amount` from one account and adds `toAmount`, or `amount` without one, to the
 *   other. Only the total uses `rates`, and it adds up only the accounts with `inTotal`.
 */
export type Forecast = (input: ForecastInput) => ForecastResult

export const chartRanges = ['3m', '6m', '12m', 'year', 'all'] as const
export type ChartRange = (typeof chartRanges)[number]

/**
 * The last day a chart range shows. `year` ends on 31 December. `all` ends on the last date or end
 * date of any item, switched on or off, and at least 12 months after `today`. An item that repeats
 * forever counts only with its first date.
 */
export type RangeEnd = (range: ChartRange, items: PlannedItem[], today: IsoDate) => IsoDate

export interface BreakdownInput extends Pick<Finances, 'accounts' | 'plannedItems' | 'rates'> {
  from: IsoDate
  until: IsoDate
}

/** Largest first. In EUR, converted and rounded once for each category. */
export type Breakdown = Record<Category['kind'], { categoryId: Id | null; amount: Cents }[]>

/**
 * Adds up income and expenses by category, counting every time an item happens from `from` to
 * `until`. Leaves out transfers and items that are switched off. Balances play no part.
 */
export type BreakDown = (input: BreakdownInput) => Breakdown

/**
 * The first day the breakdown counts: `today` for 3, 6 and 12 months, 1 January for `year`, and the
 * earliest item date for `all`, if that is before `today`. The last day is `RangeEnd`.
 */
export type BreakdownStart = (range: ChartRange, items: PlannedItem[], today: IsoDate) => IsoDate

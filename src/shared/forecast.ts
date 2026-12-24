import type { Cents, Finances, Id, IsoDate, PlannedItem } from './model.ts'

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
 * - An item in another currency than its account is converted with `rates` and rounded once,
 *   separately for each account it touches and each time it happens.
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

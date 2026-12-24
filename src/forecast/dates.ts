import type { IsoDate } from '../shared/model.ts'

const DAY_MS = 86_400_000

/** Whole days since 1 January 1970. */
export type DayNumber = number

export const toDay = (date: IsoDate): DayNumber => Date.parse(date) / DAY_MS

export const toIsoDate = (day: DayNumber): IsoDate =>
  new Date(day * DAY_MS).toISOString().slice(0, 10)

export const addMonths = (day: DayNumber, months: number): DayNumber => {
  const start = new Date(day * DAY_MS)
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth() + months
  const sameDate = Date.UTC(year, month, start.getUTCDate())
  const endOfMonth = Date.UTC(year, month + 1, 0)
  return Math.min(sameDate, endOfMonth) / DAY_MS
}

/** Counts calendar months and ignores the day of the month. */
export const monthsBetween = (start: DayNumber, end: DayNumber): number => {
  const [from, to] = [new Date(start * DAY_MS), new Date(end * DAY_MS)]
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth()
}

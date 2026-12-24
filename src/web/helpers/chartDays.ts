import dayjs from 'dayjs'
import type { IsoDate } from '../../shared/model.ts'

const HALF_A_YEAR = 186
const TWO_YEARS = 732

const isSunday = (day: IsoDate) => dayjs(day).day() === 0
const isMonthEnd = (day: IsoDate) => dayjs(day).add(1, 'day').date() === 1

/**
 * The positions of the days the chart shows: every day up to half a year, then the ends of weeks,
 * and the ends of months beyond two years. The first and last day are always there.
 */
export function chartDays(days: IsoDate[]): number[] {
  const all = days.map((_, index) => index)
  if (days.length <= HALF_A_YEAR) return all
  const isShown = days.length <= TWO_YEARS ? isSunday : isMonthEnd
  return all.filter(
    (index) => index === 0 || index === days.length - 1 || isShown(days[index] ?? ''),
  )
}

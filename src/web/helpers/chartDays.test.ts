import { expect, test } from 'vitest'
import { rangeEnd } from '../../forecast/index.ts'
import { item } from '../../forecast/testing.ts'
import { demoFinances } from '../api/demoFinances.ts'
import { buildOutlook } from './outlook.ts'

const today = '2026-12-24'
const daysOf = (range: Parameters<typeof rangeEnd>[0], start = today) =>
  buildOutlook(demoFinances(start), range, start).days

test('the chart steps by day, week or month, and keeps the first and last day', () => {
  expect(daysOf('6m')).toHaveLength(183)
  expect(daysOf('year')).toHaveLength(8)
  const year = daysOf('12m')
  expect(year.slice(0, 3)).toEqual([today, '2026-12-27', '2027-01-03'])
  expect(year.slice(-2)).toEqual(['2027-12-19', '2027-12-24'])

  const finances = demoFinances(today)
  const late = item({ date: '2030-02-10', toAccountId: finances.accounts[0]!.id })
  const plannedItems = [...finances.plannedItems, late]
  const { days, total, accounts } = buildOutlook({ ...finances, plannedItems }, 'all', today)
  expect(days.slice(0, 3)).toEqual([today, '2026-12-31', '2027-01-31'])
  expect(days.slice(-2)).toEqual(['2030-01-31', '2030-02-10'])
  expect([total, ...accounts].map(({ amounts }) => amounts.length)).toEqual(
    Array(4).fill(days.length),
  )
})

test('the shown amounts belong to the shown days', () => {
  const demo = demoFinances(today)
  const plannedItems = demo.plannedItems.map((one, index) => ({ ...one, enabled: index > 0 }))
  const daily = buildOutlook({ ...demo, plannedItems }, '6m', today)
  const weekly = buildOutlook({ ...demo, plannedItems }, '12m', today)
  for (const [index, day] of weekly.days.entries()) {
    const sameDay = daily.days.indexOf(day)
    if (sameDay < 0) continue
    expect(weekly.total.amounts[index]).toBe(daily.total.amounts[sameDay])
    expect(weekly.everythingOn?.amounts[index]).toBe(daily.everythingOn?.amounts[sameDay])
  }
})

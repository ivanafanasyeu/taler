import { describe, expect, test } from 'vitest'
import type { ChartRange } from '../shared/forecast.ts'
import type { PlannedItem } from '../shared/model.ts'
import { rangeEnd } from './index.ts'
import { item } from './testing.ts'

test.each<[ChartRange, string, string]>([
  ['3m', '2027-01-10', '2027-04-10'],
  ['3m', '2026-12-24', '2027-03-24'],
  ['3m', '2026-11-30', '2027-02-28'],
  ['3m', '2027-11-30', '2028-02-29'],
  ['6m', '2027-01-10', '2027-07-10'],
  ['6m', '2027-08-31', '2028-02-29'],
  ['6m', '2027-03-31', '2027-09-30'],
  ['12m', '2027-01-10', '2028-01-10'],
  ['12m', '2028-02-29', '2029-02-28'],
  ['12m', '2027-02-28', '2028-02-28'],
  ['year', '2027-01-01', '2027-12-31'],
  ['year', '2027-12-31', '2027-12-31'],
  ['all', '2027-01-10', '2028-01-10'],
  ['all', '2028-02-29', '2029-02-28'],
])('%s from %s ends on %s', (range, today, expected) => {
  expect(rangeEnd(range, [], today)).toBe(expected)
})

test('only "all" looks at the items', () => {
  const items = [item({ date: '2040-01-01' })]
  const ends = (['3m', '6m', '12m', 'year'] as const).map((range) =>
    rangeEnd(range, items, '2027-01-10'),
  )
  expect(ends).toEqual(['2027-04-10', '2027-07-10', '2028-01-10', '2027-12-31'])
})

describe('"all" ends on', () => {
  const monthly = { unit: 'month', every: 1 } as const

  test.each<[string, Partial<PlannedItem>[], string]>([
    ['the last date of a one-off item', [{ date: '2030-05-05' }], '2030-05-05'],
    [
      'an end date, even if nothing happens that day',
      [{ date: '2027-02-01', repeat: monthly, endDate: '2031-06-15' }],
      '2031-06-15',
    ],
    [
      'the first date of an item that repeats forever',
      [{ date: '2029-03-01', repeat: monthly }],
      '2029-03-01',
    ],
    [
      '12 months when a repeat began long ago',
      [{ date: '2020-03-01', repeat: monthly }],
      '2028-01-10',
    ],
    ['12 months when every item is earlier', [{ date: '2028-01-09' }], '2028-01-10'],
    ['the date of an item that is off', [{ date: '2030-05-05', enabled: false }], '2030-05-05'],
    [
      'the latest of several, in any order',
      [{ date: '2029-01-01' }, { date: '2033-01-01' }, { date: '2031-01-01' }],
      '2033-01-01',
    ],
  ])('%s', (_, items, expected) => {
    expect(rangeEnd('all', items.map(item), '2027-01-10')).toBe(expected)
  })
})

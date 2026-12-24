import { expect, test } from 'vitest'
import { item } from '../../forecast/testing.ts'
import { listItems, openPage, pageWith } from './itemList.ts'

const today = '2027-01-10'
const repeat = { unit: 'month', every: 1 } as const

test('upcoming and past split the items around today, sorted by date', () => {
  const items = [
    item({ id: 'ended', date: '2026-01-01', repeat, endDate: '2027-01-09' }),
    item({ id: 'endless', date: '2026-02-01', repeat }),
    item({ id: 'last day', date: '2026-03-01', repeat, endDate: today }),
    item({ id: 'yesterday', date: '2027-01-09' }),
    item({ id: 'today', date: today }),
  ]
  const ids = (
    ...[filter, order]: [Parameters<typeof listItems>[1], Parameters<typeof listItems>[2]]
  ) => listItems(items, filter, order, today).map(({ id }) => id)

  expect(ids('all', 'newest')).toEqual(['today', 'yesterday', 'last day', 'endless', 'ended'])
  expect(ids('upcoming', 'oldest')).toEqual(['endless', 'last day', 'today'])
  expect(ids('past', 'newest')).toEqual(['yesterday', 'ended'])
})

test('a page has 10 items, and the last page is shown when a page is gone', () => {
  const items = Array.from({ length: 21 }, (_, index) => item({ id: String(index) }))
  expect(openPage(items, 3)).toEqual({ pages: 3, page: 3, shown: [items[20]] })
  expect(openPage(items.slice(0, 20), 3)).toMatchObject({ pages: 2, page: 2 })
  expect(openPage([], 1)).toEqual({ pages: 1, page: 1, shown: [] })
  expect([pageWith(items, '9'), pageWith(items, '10'), pageWith(items, 'x')]).toEqual([1, 2, null])
})

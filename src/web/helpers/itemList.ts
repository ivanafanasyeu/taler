import type { Id, IsoDate, PlannedItem } from '../../shared/model.ts'

export type ItemFilter = 'all' | 'upcoming' | 'past'
export type DateOrder = 'newest' | 'oldest'

const PAGE_SIZE = 10

const isPast = ({ date, repeat, endDate }: PlannedItem, today: IsoDate) => {
  const last = repeat === null ? date : endDate
  return last !== null && last < today
}

export function listItems(
  items: PlannedItem[],
  filter: ItemFilter,
  order: DateOrder,
  today: IsoDate,
): PlannedItem[] {
  const direction = order === 'newest' ? -1 : 1
  return items
    .filter((item) => filter === 'all' || isPast(item, today) === (filter === 'past'))
    .toSorted((a, b) => direction * a.date.localeCompare(b.date))
}

export function openPage(items: PlannedItem[], wantedPage: number) {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const page = Math.min(wantedPage, pages)
  return { pages, page, shown: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) }
}

/** Null when the list does not have the item. */
export function pageWith(items: PlannedItem[], id: Id): number | null {
  const index = items.findIndex((item) => item.id === id)
  return index === -1 ? null : Math.floor(index / PAGE_SIZE) + 1
}

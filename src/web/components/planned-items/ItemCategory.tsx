import type { Category, PlannedItem } from '../../../shared/model.ts'
import { CategoryName } from '../categories/CategoryName.tsx'

export function ItemCategory({ item, categories }: { item: PlannedItem; categories: Category[] }) {
  if (item.kind === 'transfer') return null
  return <CategoryName category={categories.find(({ id }) => id === item.categoryId) ?? null} />
}

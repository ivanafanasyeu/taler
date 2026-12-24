import type { Category } from '../../../shared/model.ts'
import { categoryIconMap, noCategoryIcon } from '../../helpers/categoryIcons.ts'
import { useCategoryColors } from '../../hooks/useCategoryColors.ts'

export function CategoryIcon({ category, size }: { category: Category | null; size: number }) {
  const colors = useCategoryColors()
  const Icon = category ? categoryIconMap[category.icon] : noCategoryIcon
  return (
    <Icon
      aria-hidden
      size={size}
      color={colors[category?.color ?? 'none']}
      style={{ flex: 'none' }}
    />
  )
}

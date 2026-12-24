import { Group, Text } from '@mantine/core'
import type { Category } from '../../../shared/model.ts'
import { NO_CATEGORY } from '../../helpers/labels.ts'
import { CategoryIcon } from './CategoryIcon.tsx'

export function CategoryName({ category }: { category: Category | null }) {
  return (
    <Group gap={6} wrap="nowrap">
      <CategoryIcon category={category} size={16} />
      <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
        {category?.name ?? NO_CATEGORY}
      </Text>
    </Group>
  )
}

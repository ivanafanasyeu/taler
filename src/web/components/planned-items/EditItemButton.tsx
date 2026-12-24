import { Button } from '@mantine/core'
import type { PlannedItem } from '../../../shared/model.ts'
import type { ItemListProps } from './ItemTable.tsx'

export function EditItemButton({
  item,
  onEdit,
}: {
  item: PlannedItem
  onEdit: ItemListProps['onEdit']
}) {
  return (
    <Button
      size="compact-md"
      variant="subtle"
      flex="none"
      aria-label={`Edit ${item.name}`}
      onClick={() => onEdit(item)}
    >
      Edit
    </Button>
  )
}

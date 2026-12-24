import { ActionIcon, Menu } from '@mantine/core'
import { IconDots, IconPencil, IconTrash } from '@tabler/icons-react'
import { useRef } from 'react'
import type { PlannedItem } from '../../../shared/model.ts'

export interface ItemActions {
  onEdit: (item: PlannedItem) => void
  onDelete: (item: PlannedItem) => void
}

export function ItemMenu({ item, onEdit, onDelete }: ItemActions & { item: PlannedItem }) {
  const button = useRef<HTMLButtonElement>(null)
  // The dialog gives the focus back to what had it, and the menu is gone by then.
  const open = (action: (item: PlannedItem) => void) => () => {
    button.current?.focus()
    action(item)
  }
  return (
    <Menu position="bottom-end" transitionProps={{ duration: 0 }}>
      <Menu.Target>
        <ActionIcon
          ref={button}
          size={36}
          variant="subtle"
          flex="none"
          aria-label={`Edit or delete ${item.name}`}
        >
          <IconDots size={20} aria-hidden />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<IconPencil size={16} aria-hidden />} onClick={open(onEdit)}>
          Edit
        </Menu.Item>
        <Menu.Item
          color="red"
          leftSection={<IconTrash size={16} aria-hidden />}
          onClick={open(onDelete)}
        >
          Delete
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}

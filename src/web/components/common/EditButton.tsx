import { ActionIcon, Tooltip } from '@mantine/core'
import { IconPencil } from '@tabler/icons-react'

export function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <Tooltip label="Edit">
      <ActionIcon
        size={36}
        variant="subtle"
        flex="none"
        aria-label={`Edit ${name}`}
        onClick={onClick}
      >
        <IconPencil size={20} aria-hidden />
      </ActionIcon>
    </Tooltip>
  )
}

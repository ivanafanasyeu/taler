import { Button, Group } from '@mantine/core'
import { use } from 'react'
import { DialogContext } from '../../hooks/useDialogAction.ts'

export function FormButtons({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  const dialog = use(DialogContext)
  return (
    <Group justify="flex-end">
      <Button variant="default" disabled={dialog.busy} onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" loading={busy} disabled={dialog.busy}>
        Save
      </Button>
    </Group>
  )
}

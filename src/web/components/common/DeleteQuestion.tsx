import { Alert, Button, Group, Stack, Text } from '@mantine/core'
import type { Messages } from '../../hooks/useAction.ts'
import { useDialogAction } from '../../hooks/useDialogAction.ts'

interface DeleteQuestionProps {
  label: string
  question: string
  onDelete: () => Promise<void>
  onKeep: () => void
  messages?: Messages
  /** For a dialog that is already open. A new dialog moves the focus itself. */
  takesFocus?: boolean
}

export function DeleteQuestion({
  label,
  question,
  onDelete,
  onKeep,
  messages,
  takesFocus = false,
}: DeleteQuestionProps) {
  const remove = useDialogAction(onDelete, messages)
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      <Text style={{ overflowWrap: 'anywhere' }}>{question}</Text>
      {remove.error && <Alert color="red">{remove.error}</Alert>}
      <Group>
        <Button
          variant="default"
          autoFocus={takesFocus}
          data-autofocus
          disabled={remove.dialogBusy}
          onClick={onKeep}
        >
          Keep
        </Button>
        <Button
          color="red"
          loading={remove.busy}
          disabled={remove.dialogBusy}
          onClick={() => remove.run()}
        >
          Delete
        </Button>
      </Group>
    </Stack>
  )
}

import { Alert, Button, Group, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import type { Messages } from '../../hooks/useAction.ts'
import { useDialogAction } from '../../hooks/useDialogAction.ts'

interface DeleteSectionProps {
  label: string
  question: string
  onDelete: () => Promise<void>
  messages?: Messages
}

export function DeleteSection({ label, question, onDelete, messages }: DeleteSectionProps) {
  const [step, setStep] = useState<'start' | 'asking' | 'kept'>('start')
  const remove = useDialogAction(onDelete, messages)
  if (step !== 'asking') {
    return (
      <Button
        variant="subtle"
        color="red"
        style={{ alignSelf: 'flex-start' }}
        autoFocus={step === 'kept'}
        disabled={remove.dialogBusy}
        onClick={() => setStep('asking')}
      >
        {label}
      </Button>
    )
  }
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      <Text>{question}</Text>
      {remove.error && <Alert color="red">{remove.error}</Alert>}
      <Group>
        <Button
          variant="default"
          autoFocus
          disabled={remove.dialogBusy}
          onClick={() => setStep('kept')}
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

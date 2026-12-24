import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { use, useMemo, useState, type ReactNode } from 'react'
import type { Messages } from '../useAction.ts'
import { DialogContext, useDialogAction } from './dialogAction.ts'
import { useIsPhone } from './useIsPhone.ts'

interface DialogProps {
  title: string
  opened: boolean
  onClose: () => void
  children: ReactNode
}

export function Dialog({ title, opened, onClose, children }: DialogProps) {
  const [busy, setBusy] = useState(false)
  const state = useMemo(() => ({ busy, setBusy }), [busy])
  return (
    <Modal
      title={title}
      opened={opened}
      onClose={() => {
        if (!busy) onClose()
      }}
      fullScreen={useIsPhone()}
      transitionProps={{ duration: 0 }}
      closeButtonProps={{ 'aria-label': 'Close', disabled: busy }}
    >
      <DialogContext value={state}>{children}</DialogContext>
    </Modal>
  )
}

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

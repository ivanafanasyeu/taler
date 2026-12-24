import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { useState, type ReactNode } from 'react'
import { useAction, type Messages } from '../useAction.ts'
import { useIsPhone } from './useIsPhone.ts'

interface DialogProps {
  title: string
  opened: boolean
  onClose: () => void
  children: ReactNode
}

export function Dialog({ title, opened, onClose, children }: DialogProps) {
  return (
    <Modal
      title={title}
      opened={opened}
      onClose={onClose}
      fullScreen={useIsPhone()}
      transitionProps={{ duration: 0 }}
      closeButtonProps={{ 'aria-label': 'Close' }}
    >
      {children}
    </Modal>
  )
}

export function FormButtons({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <Group justify="flex-end">
      <Button variant="default" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" loading={busy}>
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
  const [asking, setAsking] = useState(false)
  const remove = useAction(onDelete, messages)
  if (!asking) {
    return (
      <Button
        variant="subtle"
        color="red"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => setAsking(true)}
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
        <Button variant="default" data-autofocus autoFocus onClick={() => setAsking(false)}>
          Keep
        </Button>
        <Button color="red" loading={remove.busy} onClick={() => remove.run()}>
          Delete
        </Button>
      </Group>
    </Stack>
  )
}

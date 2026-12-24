import { Modal } from '@mantine/core'
import { useMemo, useState, type ReactNode } from 'react'
import { DialogContext } from '../../hooks/useDialogAction.ts'
import { useIsPhone } from '../../hooks/useIsPhone.ts'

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

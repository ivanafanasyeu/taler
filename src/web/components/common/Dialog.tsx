import { Modal } from '@mantine/core'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DialogContext } from '../../hooks/useDialogAction.ts'
import { useIsPhone } from '../../hooks/useIsPhone.ts'

interface DialogProps {
  title: string
  opened: boolean
  onClose: () => void
  children: ReactNode
  /** Does not fill the screen of a phone. */
  compact?: boolean
}

export function Dialog({ title, opened, onClose, children, compact = false }: DialogProps) {
  const isPhone = useIsPhone()
  const [busy, setBusy] = useState(false)
  const focused = useRef<Element | null>(null)
  const state = useMemo(
    () => ({
      busy,
      setBusy: (next: boolean) => {
        if (next) focused.current = document.activeElement
        setBusy(next)
      },
    }),
    [busy],
  )

  // A button loses the focus while it is disabled.
  useEffect(() => {
    if (busy || document.activeElement !== document.body) return
    if (focused.current instanceof HTMLElement) focused.current.focus()
  }, [busy])

  return (
    <Modal
      title={title}
      opened={opened}
      onClose={() => {
        if (!busy) onClose()
      }}
      fullScreen={isPhone && !compact}
      transitionProps={{ duration: 0 }}
      closeButtonProps={{ 'aria-label': 'Close', disabled: busy }}
    >
      <DialogContext value={state}>{children}</DialogContext>
    </Modal>
  )
}

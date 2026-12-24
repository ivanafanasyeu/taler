import { createContext, use } from 'react'
import { useAction, type Messages } from '../useAction.ts'

interface DialogState {
  busy: boolean
  setBusy: (busy: boolean) => void
}

export const DialogContext = createContext<DialogState>({ busy: false, setBusy: () => {} })

/** A `useAction` that keeps its dialog open until the answer is there. */
export function useDialogAction<Args extends unknown[]>(
  action: (...args: Args) => Promise<void>,
  messages?: Messages,
) {
  const { busy, setBusy } = use(DialogContext)
  const own = useAction(async (...args: Args) => {
    setBusy(true)
    try {
      await action(...args)
    } finally {
      setBusy(false)
    }
  }, messages)
  return { ...own, dialogBusy: busy }
}

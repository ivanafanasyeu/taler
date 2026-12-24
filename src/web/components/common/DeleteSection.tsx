import { Button } from '@mantine/core'
import { use, useState } from 'react'
import type { Messages } from '../../hooks/useAction.ts'
import { DialogContext } from '../../hooks/useDialogAction.ts'
import { DeleteQuestion } from './DeleteQuestion.tsx'

interface DeleteSectionProps {
  label: string
  question: string
  onDelete: () => Promise<void>
  messages?: Messages
}

export function DeleteSection({ label, ...props }: DeleteSectionProps) {
  const [step, setStep] = useState<'start' | 'asking' | 'kept'>('start')
  const { busy } = use(DialogContext)
  if (step === 'asking') {
    return <DeleteQuestion takesFocus label={label} {...props} onKeep={() => setStep('kept')} />
  }
  return (
    <Button
      variant="subtle"
      color="red"
      style={{ alignSelf: 'flex-start' }}
      autoFocus={step === 'kept'}
      disabled={busy}
      onClick={() => setStep('asking')}
    >
      {label}
    </Button>
  )
}

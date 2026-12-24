import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiFailure } from '../api/client.ts'
import type { Messages } from './useAction.ts'
import { useDialogAction } from './useDialogAction.ts'
import type { FieldErrors } from '../helpers/fieldErrors.ts'

interface Form<Value> {
  read: () => { value: Value | null; errors: FieldErrors }
  save: (value: Value) => Promise<void>
  messages?: Messages
}

export function useForm<Value>({ read, save, messages }: Form<Value>) {
  const ref = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const action = useDialogAction(async (value: Value) => {
    try {
      await save(value)
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.fields) setErrors(failure.fields)
      throw failure
    }
  }, messages)

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (action.dialogBusy) return
    const { value, errors: found } = read()
    setErrors(found)
    if (value !== null) action.run(value)
  }
  return { ref, errors, onSubmit, busy: action.busy, error: action.error }
}

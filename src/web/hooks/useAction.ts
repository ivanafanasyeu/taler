import { useState } from 'react'
import { ApiFailure } from '../api/client.ts'

const messages: Record<ApiFailure['code'], string> = {
  invalid: 'Something in the form is not right.',
  unauthorized: 'That did not work. Please log in again.',
  forbidden: 'This was refused.',
  not_found: 'This no longer exists. Reload the page.',
  conflict: 'This is not possible right now.',
  rate_limited: 'Too many attempts. Wait 10 minutes and try again.',
  internal: 'Something went wrong on the server. Try again later.',
  offline: 'The server could not be reached. Check your connection.',
}

export type Messages = Partial<typeof messages>

const maybeSaved =
  'No clear answer from the server. This may still have been saved, so reload the page before you try again.'

export const createMessages: Messages = { offline: maybeSaved, internal: maybeSaved }

function describe(error: unknown, own: Messages) {
  if (error instanceof ApiFailure) return own[error.code] ?? messages[error.code]
  if (error instanceof Error && error.name === 'NotAllowedError') {
    return 'The passkey was cancelled or timed out.'
  }
  if (error instanceof Error && error.name === 'InvalidStateError') {
    return 'This device already has a passkey for taler.'
  }
  return 'Something went wrong. Try again.'
}

export function useAction<Args extends unknown[]>(
  action: (...args: Args) => Promise<void>,
  own: Messages = {},
) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (...args: Args) => {
    setBusy(true)
    setError(null)
    try {
      await action(...args)
    } catch (failure) {
      setError(describe(failure, own))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run: (...args: Args) => void run(...args) }
}

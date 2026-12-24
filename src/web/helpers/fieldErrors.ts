import type { ZodError } from 'zod'

export type FieldErrors = Partial<Record<string, string>>

const messages: Record<string, string> = {
  name: 'Enter a name of up to 80 characters',
  amount: 'Enter an amount, for example 1250.50',
  date: 'Choose a date',
  endDate: 'Choose a date',
  every: 'Enter a whole number from 1 to 100',
}

export function fieldErrors(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const path = issue.path.join('.')
    const field = String(issue.path.at(-1))
    let message = messages[field] ?? issue.message
    if (issue.code === 'custom') message = issue.message
    if (/^(a|toA)mount$/.test(field) && (issue.code === 'too_small' || issue.code === 'too_big')) {
      const needsMore = issue.code === 'too_small' && issue.minimum === 0
      message = needsMore ? 'Enter an amount above 0' : 'This amount is too large'
    }
    errors[path] ??= message
  }
  return errors
}

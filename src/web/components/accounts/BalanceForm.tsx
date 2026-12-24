import { Stack, Text, TextInput, Alert } from '@mantine/core'
import { useState } from 'react'
import { routes } from '../../../shared/api.ts'
import type { Account, Balance, IsoDate } from '../../../shared/model.ts'
import { notInFuture } from '../../helpers/dates.ts'
import { fieldErrors } from '../../helpers/fieldErrors.ts'
import { editableAmount, explainAmount, parseAmount } from '../../helpers/money.ts'
import { useForm } from '../../hooks/useForm.ts'
import { DateField } from '../common/DateField.tsx'
import { FormButtons } from '../common/FormButtons.tsx'
import type { FormProps } from './FormProps.ts'

interface BalanceFormProps extends FormProps {
  account: Account
  latest: Balance | undefined
  today: IsoDate
}

export function BalanceForm({ store, account, latest, today, onClose }: BalanceFormProps) {
  const [amount, setAmount] = useState(latest ? editableAmount(latest.amount) : '')
  const [date, setDate] = useState<IsoDate | null>(today)

  const form = useForm({
    read: () => {
      const result = routes.setBalance.body.safeParse({ amount: parseAmount(amount) })
      const unclear = explainAmount(amount)
      const wrongDate = date === null ? 'Choose a date' : notInFuture(date, today)
      if (result.success && date !== null && !wrongDate) {
        return { value: { date, amount: result.data.amount }, errors: {} }
      }
      return {
        value: null,
        errors: {
          ...(result.error && fieldErrors(result.error)),
          ...(unclear && { amount: unclear }),
          ...(wrongDate && { date: wrongDate }),
        },
      }
    },
    save: async (value) => {
      await store.setBalance(account.id, value.date, value.amount)
      onClose()
    },
  })

  return (
    <form ref={form.ref} onSubmit={form.onSubmit} noValidate>
      <Stack>
        <Text size="sm" c="dimmed">
          The forecast continues from the latest balance you enter.
        </Text>
        {form.error && <Alert color="red">{form.error}</Alert>}
        <TextInput
          label={`Balance in ${account.currency}`}
          data-autofocus
          autoComplete="off"
          value={amount}
          error={form.errors.amount}
          onChange={(event) => setAmount(event.currentTarget.value)}
        />
        <DateField
          label="On"
          description="What the account held at the end of this day."
          maxDate={today}
          value={date}
          error={form.errors.date}
          onChange={setDate}
        />
        <FormButtons busy={form.busy} onCancel={onClose} />
      </Stack>
    </form>
  )
}

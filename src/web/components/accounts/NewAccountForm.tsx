import { NativeSelect, Stack, TextInput, Alert } from '@mantine/core'
import { useState } from 'react'
import { routes } from '../../../shared/api.ts'
import { currencies, type Currency, type IsoDate } from '../../../shared/model.ts'
import { notInFuture } from '../../helpers/dates.ts'
import { fieldErrors } from '../../helpers/fieldErrors.ts'
import { explainAmount, parseAmount } from '../../helpers/money.ts'
import { createMessages } from '../../hooks/useAction.ts'
import { useForm } from '../../hooks/useForm.ts'
import { DateField } from '../common/DateField.tsx'
import { FormButtons } from '../common/FormButtons.tsx'
import type { FormProps } from './FormProps.ts'

export function NewAccountForm({ store, today, onClose }: FormProps & { today: IsoDate }) {
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState<Currency>('EUR')
  const [amount, setAmount] = useState('0')
  const [date, setDate] = useState<IsoDate | null>(today)

  const form = useForm({
    read: () => {
      const balance = { date, amount: parseAmount(amount) }
      const result = routes.createAccount.body.safeParse({ name, currency, balance })
      const future = notInFuture(date, today)
      const unclear = explainAmount(amount)
      if (result.success && !future) return { value: result.data, errors: {} }
      return {
        value: null,
        errors: {
          ...(result.error && fieldErrors(result.error)),
          ...(unclear && { 'balance.amount': unclear }),
          ...(future && { 'balance.date': future }),
        },
      }
    },
    save: async (value) => {
      await store.createAccount(value)
      onClose()
    },
    messages: createMessages,
  })

  return (
    <form ref={form.ref} onSubmit={form.onSubmit} noValidate>
      <Stack>
        {form.error && <Alert color="red">{form.error}</Alert>}
        <TextInput
          label="Name"
          data-autofocus
          autoComplete="off"
          value={name}
          error={form.errors.name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <NativeSelect
          label="Currency"
          description="This can’t be changed later."
          data={currencies}
          value={currency}
          error={form.errors.currency}
          onChange={(event) => setCurrency(event.currentTarget.value as Currency)}
        />
        <TextInput
          label="Balance"
          autoComplete="off"
          value={amount}
          error={form.errors['balance.amount']}
          onChange={(event) => setAmount(event.currentTarget.value)}
        />
        <DateField
          label="On"
          maxDate={today}
          value={date}
          error={form.errors['balance.date']}
          onChange={setDate}
        />
        <FormButtons busy={form.busy} onCancel={onClose} />
      </Stack>
    </form>
  )
}

import { Stack, TextInput, Alert } from '@mantine/core'
import { useState } from 'react'
import { routes } from '../../../shared/api.ts'
import type { Account } from '../../../shared/model.ts'
import { fieldErrors } from '../../helpers/fieldErrors.ts'
import { useForm } from '../../hooks/useForm.ts'
import { DeleteSection } from '../common/DeleteSection.tsx'
import { FormButtons } from '../common/FormButtons.tsx'
import type { FormProps } from './FormProps.ts'

interface EditAccountFormProps extends FormProps {
  account: Account
  onDeleted: () => void
}

export function EditAccountForm({ store, account, onClose, onDeleted }: EditAccountFormProps) {
  const [name, setName] = useState(account.name)
  const form = useForm({
    read: () => {
      const result = routes.updateAccount.body.safeParse({ name })
      return result.success
        ? { value: result.data, errors: {} }
        : { value: null, errors: fieldErrors(result.error) }
    },
    save: async (value) => {
      await store.renameAccount(account.id, value.name)
      onClose()
    },
  })

  return (
    <Stack>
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
          <FormButtons busy={form.busy} onCancel={onClose} />
        </Stack>
      </form>
      <DeleteSection
        label="Delete account"
        question={`Delete “${account.name}” and its balances?`}
        messages={{
          conflict: 'A planned item uses this account. Change or delete the item first.',
        }}
        onDelete={async () => {
          await store.deleteAccount(account.id)
          onDeleted()
        }}
      />
    </Stack>
  )
}

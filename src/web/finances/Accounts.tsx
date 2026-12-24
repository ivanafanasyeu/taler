import {
  Button,
  Card,
  Group,
  NativeSelect,
  Stack,
  Text,
  TextInput,
  Title,
  Alert,
} from '@mantine/core'
import { useRef, useState } from 'react'
import { routes } from '../../shared/api.ts'
import {
  currencies,
  type Account,
  type Balance,
  type Currency,
  type IsoDate,
} from '../../shared/model.ts'
import { startBalance } from './balances.ts'
import { showDate } from './dates.ts'
import { DateField } from './DateField.tsx'
import { DeleteSection, Dialog, FormButtons } from './Dialog.tsx'
import { fieldErrors } from './fieldErrors.ts'
import type { FinancesStore } from './financesStore.ts'
import { editableAmount, explainAmount, formatAmount, parseAmount } from './money.ts'
import { showAccount, type AccountLine } from './outlook.ts'
import { useForm } from './useForm.ts'

interface FormProps {
  store: FinancesStore
  onClose: () => void
}

const notInFuture = (date: IsoDate | null, today: IsoDate) =>
  date !== null && date > today ? 'Choose today or an earlier date' : undefined

function NewAccountForm({ store, today, onClose }: FormProps & { today: IsoDate }) {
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

interface BalanceFormProps extends FormProps {
  account: Account
  latest: Balance | undefined
  today: IsoDate
}

function BalanceForm({ store, account, latest, today, onClose }: BalanceFormProps) {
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

interface EditAccountFormProps extends FormProps {
  account: Account
  onDeleted: () => void
}

function EditAccountForm({ store, account, onClose, onDeleted }: EditAccountFormProps) {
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

interface AccountsProps {
  store: FinancesStore
  lines: AccountLine[]
  balances: Balance[]
  today: IsoDate
}

type OpenForm = { form: 'new' } | { form: 'balance' | 'edit'; account: Account }

export function Accounts({ store, lines, balances, today }: AccountsProps) {
  const [open, setOpen] = useState<OpenForm | null>(null)
  const close = () => setOpen(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const titles = { new: 'Add an account', edit: 'Edit account' }

  return (
    <Card withBorder component="section" aria-labelledby="accounts-title">
      <Stack>
        <Group justify="space-between">
          <Title order={2} size="h3" id="accounts-title">
            Accounts
          </Title>
          <Button ref={addButton} variant="light" onClick={() => setOpen({ form: 'new' })}>
            Add account
          </Button>
        </Group>
        {lines.length === 0 && <Text c="dimmed">Add an account to start your forecast.</Text>}
        <Stack component="ul" gap="md" m={0} p={0} style={{ listStyle: 'none' }}>
          {lines.map((line) => {
            const { account } = line
            const latest = startBalance(balances, account.id, today)
            return (
              <li key={account.id}>
                <Group justify="space-between" wrap="nowrap" align="baseline">
                  <Text fw={500} style={{ overflowWrap: 'anywhere' }}>
                    {account.name}
                  </Text>
                  <Text fw={500} style={{ whiteSpace: 'nowrap' }}>
                    {showAccount(line, 0)}
                  </Text>
                </Group>
                {latest && (
                  <Text size="sm" c="dimmed">
                    {formatAmount(latest.amount, account.currency)} entered for{' '}
                    {showDate(latest.date)}
                  </Text>
                )}
                <Group gap="xs" mt={4} ml={-12}>
                  <Button
                    size="compact-md"
                    variant="subtle"
                    aria-label={`Enter a balance for ${account.name}`}
                    onClick={() => setOpen({ form: 'balance', account })}
                  >
                    Enter balance
                  </Button>
                  <Button
                    size="compact-md"
                    variant="subtle"
                    aria-label={`Edit ${account.name}`}
                    onClick={() => setOpen({ form: 'edit', account })}
                  >
                    Edit
                  </Button>
                </Group>
              </li>
            )
          })}
        </Stack>
      </Stack>
      <Dialog
        title={
          open?.form === 'balance' ? `Balance of ${open.account.name}` : titles[open?.form ?? 'new']
        }
        opened={open !== null}
        onClose={close}
      >
        {open?.form === 'new' && <NewAccountForm store={store} today={today} onClose={close} />}
        {open?.form === 'edit' && (
          <EditAccountForm
            store={store}
            account={open.account}
            onClose={close}
            onDeleted={() => {
              close()
              addButton.current?.focus()
            }}
          />
        )}
        {open?.form === 'balance' && (
          <BalanceForm
            store={store}
            account={open.account}
            latest={startBalance(balances, open.account.id, today)}
            today={today}
            onClose={close}
          />
        )}
      </Dialog>
    </Card>
  )
}

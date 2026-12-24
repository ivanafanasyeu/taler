import {
  Alert,
  Group,
  NativeSelect,
  NumberInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { useState } from 'react'
import {
  currencies,
  plannedItemInputSchema,
  type Account,
  type Balance,
  type Currency,
  type IsoDate,
  type PlannedItem,
  type Repeat,
} from '../../../shared/model.ts'
import { startBalance } from '../../helpers/balances.ts'
import { showDate, tomorrowOf } from '../../helpers/dates.ts'
import { DateField } from '../common/DateField.tsx'
import { DeleteSection } from '../common/DeleteSection.tsx'
import { FormButtons } from '../common/FormButtons.tsx'
import { fieldErrors, type FieldErrors } from '../../helpers/fieldErrors.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { editableAmount, explainAmount, parseAmount } from '../../helpers/money.ts'
import { itemKind, type ItemKind } from '../../helpers/labels.ts'
import { createMessages } from '../../hooks/useAction.ts'
import { useForm } from '../../hooks/useForm.ts'

interface Draft {
  kind: ItemKind
  name: string
  amount: string
  currency: Currency | null
  fromAccountId: string
  toAccountId: string
  date: IsoDate | null
  unit: Repeat['unit'] | ''
  every: number | string
  endDate: IsoDate | null
}

function startDraft(item: PlannedItem | null, accounts: Account[], today: IsoDate): Draft {
  const onlyAccount = accounts.length === 1 ? (accounts[0]?.id ?? '') : ''
  return {
    kind: item ? itemKind(item) : 'spending',
    name: item?.name ?? '',
    amount: item ? editableAmount(item.amount) : '',
    currency: item?.currency ?? null,
    fromAccountId: item ? (item.fromAccountId ?? '') : onlyAccount,
    toAccountId: item ? (item.toAccountId ?? '') : onlyAccount,
    date: item?.date ?? tomorrowOf(today),
    unit: item?.repeat?.unit ?? '',
    every: item?.repeat?.every ?? 1,
    endDate: item?.endDate ?? null,
  }
}

interface PlannedItemFormProps {
  store: FinancesStore
  item: PlannedItem | null
  accounts: Account[]
  balances: Balance[]
  today: IsoDate
  onClose: () => void
  onDeleted: () => void
}

export function PlannedItemForm({
  store,
  item,
  accounts,
  balances,
  today,
  onClose,
  onDeleted,
}: PlannedItemFormProps) {
  const [draft, setDraft] = useState(() => startDraft(item, accounts, today))
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }))

  const usesFrom = draft.kind !== 'income'
  const usesTo = draft.kind !== 'spending'
  const mainAccountId = usesFrom ? draft.fromAccountId : draft.toAccountId
  const currency =
    draft.currency ?? accounts.find(({ id }) => id === mainAccountId)?.currency ?? 'EUR'

  const form = useForm({
    read: () => {
      const result = plannedItemInputSchema.safeParse({
        name: draft.name,
        amount: parseAmount(draft.amount),
        currency,
        fromAccountId: (usesFrom && draft.fromAccountId) || null,
        toAccountId: (usesTo && draft.toAccountId) || null,
        date: draft.date,
        repeat: draft.unit ? { unit: draft.unit, every: draft.every } : null,
        endDate: draft.unit ? draft.endDate : null,
        enabled: true,
      })
      const errors: FieldErrors = result.error ? fieldErrors(result.error) : {}
      const unclear = explainAmount(draft.amount)
      if (unclear) errors.amount = unclear
      if (!usesTo) delete errors.toAccountId
      if (usesFrom && !draft.fromAccountId) errors.fromAccountId = 'Choose an account'
      if (usesTo && !draft.toAccountId) errors.toAccountId = 'Choose an account'
      const value = Object.keys(errors).length === 0 ? (result.data ?? null) : null
      return { value, errors }
    },
    save: async (input) => {
      await (item ? store.updateItem(item.id, input) : store.createItem(input))
      onClose()
    },
    messages: item ? undefined : createMessages,
  })

  const alreadyCounted = accounts.flatMap(({ id, name }) => {
    const isUsed = (usesFrom && id === draft.fromAccountId) || (usesTo && id === draft.toAccountId)
    const start = isUsed && startBalance(balances, id, today)
    if (!start || draft.date === null || draft.date > start.date) return []
    return [{ id, name, date: showDate(start.date) }]
  })

  const accountChoices = [
    { value: '', label: 'Choose an account' },
    ...accounts.map(({ id, name, currency: own }) => ({ value: id, label: `${name} (${own})` })),
  ]

  return (
    <Stack>
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate>
        <Stack>
          {form.error && <Alert color="red">{form.error}</Alert>}
          <SegmentedControl
            fullWidth
            aria-label="Kind"
            data={[
              { value: 'spending', label: 'Spending' },
              { value: 'income', label: 'Income' },
              { value: 'transfer', label: 'Transfer' },
            ]}
            value={draft.kind}
            onChange={(kind) => set({ kind })}
          />
          <TextInput
            label="Name"
            data-autofocus
            autoComplete="off"
            value={draft.name}
            error={form.errors.name}
            onChange={(event) => set({ name: event.currentTarget.value })}
          />
          {usesFrom && (
            <NativeSelect
              label="From account"
              data={accountChoices}
              value={draft.fromAccountId}
              error={form.errors.fromAccountId}
              onChange={(event) => set({ fromAccountId: event.currentTarget.value })}
            />
          )}
          {usesTo && (
            <NativeSelect
              label="To account"
              data={accountChoices}
              value={draft.toAccountId}
              error={form.errors.toAccountId}
              onChange={(event) => set({ toAccountId: event.currentTarget.value })}
            />
          )}
          <Group grow align="flex-start">
            <TextInput
              label="Amount"
              inputMode="decimal"
              autoComplete="off"
              value={draft.amount}
              error={form.errors.amount}
              onChange={(event) => set({ amount: event.currentTarget.value })}
            />
            <NativeSelect
              label="Currency"
              data={currencies}
              value={currency}
              error={form.errors.currency}
              onChange={(event) => set({ currency: event.currentTarget.value as Currency })}
            />
          </Group>
          <DateField
            label={draft.unit ? 'First date' : 'Date'}
            value={draft.date}
            error={form.errors.date}
            onChange={(date) => set({ date })}
          />
          <div aria-live="polite">
            {alreadyCounted.map(({ id, name, date }) => (
              <Text key={id} size="sm">
                {draft.unit
                  ? `Dates up to ${date} are not counted for ${name}, because its balance of that day already includes them.`
                  : `This is not counted for ${name}, because its balance of ${date} already includes it.`}
              </Text>
            ))}
          </div>
          <Group grow align="flex-start">
            <NativeSelect
              label="Repeat"
              data={[
                { value: '', label: 'Never' },
                { value: 'week', label: 'Weekly' },
                { value: 'month', label: 'Monthly' },
                { value: 'year', label: 'Yearly' },
              ]}
              value={draft.unit}
              error={form.errors['repeat.unit']}
              onChange={(event) => set({ unit: event.currentTarget.value as Draft['unit'] })}
            />
            {draft.unit && (
              <NumberInput
                label={`Every … ${draft.unit}s`}
                allowDecimal={false}
                min={1}
                max={100}
                value={draft.every}
                error={form.errors['repeat.every']}
                onChange={(every) => set({ every })}
              />
            )}
          </Group>
          {draft.unit && (
            <DateField
              label="End date"
              description="Optional"
              placeholder="No end date"
              clearable
              clearButtonProps={{ 'aria-label': 'Remove the end date' }}
              value={draft.endDate}
              error={form.errors.endDate}
              onChange={(endDate) => set({ endDate })}
            />
          )}
          <FormButtons busy={form.busy} onCancel={onClose} />
        </Stack>
      </form>
      {item && (
        <DeleteSection
          label="Delete item"
          question={`Delete “${item.name}”?`}
          onDelete={async () => {
            await store.deleteItem(item.id)
            onDeleted()
          }}
        />
      )}
    </Stack>
  )
}

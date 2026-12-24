import { Button, Card, Group, Stack, Text, Title } from '@mantine/core'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Account } from '../../../shared/model.ts'
import { startBalance } from '../../helpers/balances.ts'
import { showDate } from '../../helpers/dates.ts'
import { formatAmount } from '../../helpers/money.ts'
import { buildOutlook, showAccount } from '../../helpers/outlook.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { useToday } from '../../hooks/useToday.ts'
import { Dialog } from '../common/Dialog.tsx'
import { EditButton } from '../common/EditButton.tsx'
import { BalanceForm } from './BalanceForm.tsx'
import { EditAccountForm } from './EditAccountForm.tsx'
import { NewAccountForm } from './NewAccountForm.tsx'

type OpenForm = { form: 'new' } | { form: 'balance' | 'edit'; account: Account }

export function AccountsSection({ store }: { store: FinancesStore }) {
  const { finances } = useSyncExternalStore(store.subscribe, store.getView)
  const today = useToday()
  const { balances } = finances
  const lines = useMemo(() => buildOutlook(finances, '3m', today).accounts, [finances, today])
  const [open, setOpen] = useState<OpenForm | null>(null)
  const close = () => setOpen(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const titles = { new: 'Add an account', edit: 'Edit account' }

  return (
    <Stack component="section" aria-labelledby="accounts-title">
      <Group justify="space-between">
        <Title order={2} id="accounts-title">
          Accounts
        </Title>
        <Button ref={addButton} variant="light" onClick={() => setOpen({ form: 'new' })}>
          Add account
        </Button>
      </Group>
      <Card withBorder>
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
                <Group justify="space-between" mt={4} ml={-12} mr={-8}>
                  <Button
                    size="compact-md"
                    variant="subtle"
                    aria-label={`Enter a balance for ${account.name}`}
                    onClick={() => setOpen({ form: 'balance', account })}
                  >
                    Enter balance
                  </Button>
                  <EditButton
                    name={account.name}
                    onClick={() => setOpen({ form: 'edit', account })}
                  />
                </Group>
              </li>
            )
          })}
        </Stack>
      </Card>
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
    </Stack>
  )
}

import { Button, Card, Group, Stack, Text, Title } from '@mantine/core'
import { useRef, useState } from 'react'
import type { Account, Balance, Category, IsoDate, PlannedItem } from '../../../shared/model.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { useIsPhone } from '../../hooks/useIsPhone.ts'
import { Dialog } from '../common/Dialog.tsx'
import { ItemCards } from './ItemCards.tsx'
import { ItemTable } from './ItemTable.tsx'
import { PlannedItemForm } from './PlannedItemForm.tsx'

interface PlannedItemsCardProps {
  store: FinancesStore
  accounts: Account[]
  balances: Balance[]
  categories: Category[]
  items: PlannedItem[]
  today: IsoDate
}

export function PlannedItemsCard({
  store,
  accounts,
  balances,
  categories,
  items,
  today,
}: PlannedItemsCardProps) {
  const [open, setOpen] = useState<{ item: PlannedItem | null } | null>(null)
  const close = () => setOpen(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const isPhone = useIsPhone()
  const List = isPhone ? ItemCards : ItemTable

  return (
    <Card withBorder component="section" aria-labelledby="items-title">
      <Stack>
        <Group justify="space-between">
          <Title order={2} size="h3" id="items-title">
            Planned items
          </Title>
          <Button
            ref={addButton}
            variant="light"
            disabled={accounts.length === 0}
            onClick={() => setOpen({ item: null })}
          >
            Add item
          </Button>
        </Group>
        {items.length === 0 ? (
          <Text c="dimmed">
            {accounts.length === 0
              ? 'Add an account first, then plan income and expenses here.'
              : 'Nothing planned yet.'}
          </Text>
        ) : (
          <List
            store={store}
            accounts={accounts}
            categories={categories}
            items={items}
            onEdit={(item) => setOpen({ item })}
          />
        )}
      </Stack>
      <Dialog
        title={open?.item ? 'Edit planned item' : 'Add a planned item'}
        opened={open !== null}
        onClose={close}
      >
        {open && (
          <PlannedItemForm
            store={store}
            item={open.item}
            accounts={accounts}
            balances={balances}
            categories={categories}
            today={today}
            onClose={close}
            onDeleted={() => {
              close()
              addButton.current?.focus()
            }}
          />
        )}
      </Dialog>
    </Card>
  )
}

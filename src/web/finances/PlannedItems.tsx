import { Button, Card, Group, Stack, Switch, Table, Text, Title } from '@mantine/core'
import { useRef, useState } from 'react'
import type { Account, Balance, IsoDate, PlannedItem } from '../../shared/model.ts'
import { showDate } from './dates.ts'
import { Dialog } from './Dialog.tsx'
import type { FinancesStore } from './financesStore.ts'
import { PlannedItemForm } from './PlannedItemForm.tsx'
import { showItemAccounts, showItemAmount, showRepeat } from './plannedItemText.ts'
import { useIsPhone } from './useIsPhone.ts'

interface PlannedItemsProps {
  store: FinancesStore
  accounts: Account[]
  balances: Balance[]
  items: PlannedItem[]
  today: IsoDate
}

interface ItemListProps {
  store: FinancesStore
  accounts: Account[]
  items: PlannedItem[]
  onEdit: (item: PlannedItem) => void
}

function ItemSwitch({ store, item }: { store: FinancesStore; item: PlannedItem }) {
  return (
    <Switch
      size="md"
      aria-label={`Include ${item.name}`}
      checked={item.enabled}
      onChange={(event) => store.switchItem(item.id, event.currentTarget.checked)}
    />
  )
}

function EditButton({ item, onEdit }: { item: PlannedItem; onEdit: ItemListProps['onEdit'] }) {
  return (
    <Button
      size="compact-md"
      variant="subtle"
      aria-label={`Edit ${item.name}`}
      onClick={() => onEdit(item)}
    >
      Edit
    </Button>
  )
}

const inkOf = (item: PlannedItem) => (item.enabled ? undefined : 'dimmed')

function ItemTable({ store, accounts, items, onEdit }: ItemListProps) {
  return (
    <Table verticalSpacing="sm" aria-labelledby="items-title">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>On</Table.Th>
          <Table.Th>Name</Table.Th>
          <Table.Th ta="right">Amount</Table.Th>
          <Table.Th>Date</Table.Th>
          <Table.Th>Repeat</Table.Th>
          <Table.Th>Accounts</Table.Th>
          <Table.Th aria-label="Edit" />
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {items.map((item) => (
          <Table.Tr key={item.id} c={inkOf(item)}>
            <Table.Td>
              <ItemSwitch store={store} item={item} />
            </Table.Td>
            <Table.Td style={{ overflowWrap: 'anywhere' }}>{item.name}</Table.Td>
            <Table.Td
              ta="right"
              style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
            >
              {showItemAmount(item)}
            </Table.Td>
            <Table.Td style={{ whiteSpace: 'nowrap' }}>{showDate(item.date)}</Table.Td>
            <Table.Td>{showRepeat(item)}</Table.Td>
            <Table.Td style={{ overflowWrap: 'anywhere' }}>
              {showItemAccounts(item, accounts)}
            </Table.Td>
            <Table.Td>
              <EditButton item={item} onEdit={onEdit} />
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}

function ItemCards({ store, accounts, items, onEdit }: ItemListProps) {
  return (
    <Stack
      component="ul"
      gap="sm"
      m={0}
      p={0}
      style={{ listStyle: 'none' }}
      aria-labelledby="items-title"
    >
      {items.map((item) => (
        <Card key={item.id} component="li" withBorder padding="sm">
          <Group wrap="nowrap" align="flex-start">
            <ItemSwitch store={store} item={item} />
            <Stack gap={2} flex={1} miw={0} c={inkOf(item)}>
              <Group justify="space-between" wrap="nowrap" align="baseline" gap="xs">
                <Text fw={500} style={{ overflowWrap: 'anywhere' }}>
                  {item.name}
                </Text>
                <Text fw={500} style={{ whiteSpace: 'nowrap' }}>
                  {showItemAmount(item)}
                </Text>
              </Group>
              <Group justify="space-between" wrap="nowrap" align="flex-end" gap="xs">
                <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                  {showDate(item.date)} · {showRepeat(item)}
                  <br />
                  {showItemAccounts(item, accounts)}
                </Text>
                <EditButton item={item} onEdit={onEdit} />
              </Group>
            </Stack>
          </Group>
        </Card>
      ))}
    </Stack>
  )
}

export function PlannedItems({ store, accounts, balances, items, today }: PlannedItemsProps) {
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
              ? 'Add an account first, then plan income and spending here.'
              : 'Nothing planned yet.'}
          </Text>
        ) : (
          <List
            store={store}
            accounts={accounts}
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

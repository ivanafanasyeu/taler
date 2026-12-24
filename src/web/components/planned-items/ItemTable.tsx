import { Table } from '@mantine/core'
import type { Account, Category, PlannedItem } from '../../../shared/model.ts'
import { showDate } from '../../helpers/dates.ts'
import { showItemAccounts, showRepeat } from '../../helpers/labels.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { EditItemButton } from './EditItemButton.tsx'
import { ItemAmount } from './ItemAmount.tsx'
import { ItemCategory } from './ItemCategory.tsx'
import { ItemSwitch } from './ItemSwitch.tsx'

export interface ItemListProps {
  store: FinancesStore
  accounts: Account[]
  categories: Category[]
  items: PlannedItem[]
  onEdit: (item: PlannedItem) => void
}

export const inkOf = (item: PlannedItem) => (item.enabled ? undefined : 'dimmed')

export function ItemTable({ store, accounts, categories, items, onEdit }: ItemListProps) {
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
            <Table.Td style={{ overflowWrap: 'anywhere' }}>
              {item.name}
              <ItemCategory item={item} categories={categories} />
            </Table.Td>
            <Table.Td ta="right" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <ItemAmount item={item} accounts={accounts} />
            </Table.Td>
            <Table.Td style={{ whiteSpace: 'nowrap' }}>{showDate(item.date)}</Table.Td>
            <Table.Td>{showRepeat(item)}</Table.Td>
            <Table.Td style={{ overflowWrap: 'anywhere' }}>
              {showItemAccounts(item, accounts)}
            </Table.Td>
            <Table.Td>
              <EditItemButton item={item} onEdit={onEdit} />
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}

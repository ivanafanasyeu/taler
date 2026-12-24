import { Card, Group, Stack, Text } from '@mantine/core'
import { showDate } from '../../helpers/dates.ts'
import { showItemAccounts, showRepeat } from '../../helpers/labels.ts'
import { ItemAmount } from './ItemAmount.tsx'
import { ItemCategory } from './ItemCategory.tsx'
import { ItemMenu } from './ItemMenu.tsx'
import { ItemSwitch } from './ItemSwitch.tsx'
import { type ItemListProps, inkOf } from './ItemTable.tsx'

export function ItemCards({ store, accounts, categories, items, onEdit, onDelete }: ItemListProps) {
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
                <Text fw={500} ta="right">
                  <ItemAmount item={item} accounts={accounts} />
                </Text>
              </Group>
              <ItemCategory item={item} categories={categories} />
              <Group justify="space-between" wrap="nowrap" align="flex-end" gap="xs">
                <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                  {showDate(item.date)} · {showRepeat(item)}
                  <br />
                  {showItemAccounts(item, accounts)}
                </Text>
                <ItemMenu item={item} onEdit={onEdit} onDelete={onDelete} />
              </Group>
            </Stack>
          </Group>
        </Card>
      ))}
    </Stack>
  )
}

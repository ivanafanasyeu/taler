import {
  Box,
  Button,
  Card,
  Group,
  Pagination,
  SegmentedControl,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Account, Balance, Category, Id, IsoDate, PlannedItem } from '../../../shared/model.ts'
import {
  listItems,
  openPage,
  pageWith,
  type DateOrder,
  type ItemFilter,
} from '../../helpers/itemList.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { useIsPhone } from '../../hooks/useIsPhone.ts'
import { DeleteQuestion } from '../common/DeleteQuestion.tsx'
import { Dialog } from '../common/Dialog.tsx'
import { ItemCards } from './ItemCards.tsx'
import { ItemTable } from './ItemTable.tsx'
import { OrderButton } from './OrderButton.tsx'
import { PlannedItemForm } from './PlannedItemForm.tsx'

const filters: { value: ItemFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
]

const controlLabels = {
  first: 'First page',
  previous: 'Previous page',
  next: 'Next page',
  last: 'Last page',
}

interface PlannedItemsCardProps {
  store: FinancesStore
  accounts: Account[]
  balances: Balance[]
  categories: Category[]
  items: PlannedItem[]
  today: IsoDate
}

type OpenDialog = { action: 'add' } | { action: 'edit' | 'delete'; item: PlannedItem }

export function PlannedItemsCard({
  store,
  accounts,
  balances,
  categories,
  items,
  today,
}: PlannedItemsCardProps) {
  const [open, setOpen] = useState<OpenDialog | null>(null)
  const close = () => setOpen(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const pageButtons = useRef<HTMLElement>(null)
  const isPhone = useIsPhone()
  const List = isPhone ? ItemCards : ItemTable

  const [filter, setFilter] = useState<ItemFilter>('all')
  const [order, setOrder] = useState<DateOrder>('newest')
  const [wantedPage, setWantedPage] = useState(1)
  const listed = listItems(items, filter, order, today)
  const { page, pages, shown } = openPage(listed, wantedPage)

  const turnAround = () => {
    setOrder(order === 'newest' ? 'oldest' : 'newest')
    setWantedPage(1)
  }

  const goTo = (next: number) => {
    flushSync(() => setWantedPage(next))
    // The arrow that was pressed is disabled now and would lose the focus.
    if (next === 1 || next === pages) {
      pageButtons.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    }
  }

  const showSaved = (id: Id, isNew: boolean) => {
    const latest = store.getView().finances.plannedItems
    const ownPage = pageWith(listItems(latest, filter, order, today), id)
    if (!isNew) {
      if (ownPage !== page) addButton.current?.focus()
      return
    }
    if (ownPage === null) setFilter('all')
    setWantedPage(ownPage ?? pageWith(listItems(latest, 'all', order, today), id) ?? 1)
  }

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
            onClick={() => setOpen({ action: 'add' })}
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
          <>
            <Group justify="space-between" gap="xs">
              <SegmentedControl
                aria-label="Which planned items"
                data={filters}
                value={filter}
                onChange={(value) => {
                  setFilter(value)
                  setWantedPage(1)
                }}
              />
              {isPhone && (
                <OrderButton order={order} onClick={turnAround}>
                  {order === 'newest' ? 'Newest first' : 'Oldest first'}
                </OrderButton>
              )}
            </Group>
            {shown.length === 0 ? (
              <Text c="dimmed">No {filter} items.</Text>
            ) : (
              <List
                store={store}
                accounts={accounts}
                categories={categories}
                items={shown}
                order={order}
                onTurnAround={turnAround}
                onEdit={(item) => setOpen({ action: 'edit', item })}
                onDelete={(item) => setOpen({ action: 'delete', item })}
              />
            )}
            {pages > 1 && (
              <Box ref={pageButtons} component="nav" aria-label="Pages of planned items">
                <Pagination
                  total={pages}
                  value={page}
                  onChange={goTo}
                  siblings={isPhone ? 0 : 1}
                  getItemProps={(number) => ({ 'aria-label': `Page ${number}` })}
                  getControlProps={(control) => ({ 'aria-label': controlLabels[control] })}
                />
              </Box>
            )}
          </>
        )}
      </Stack>
      <Dialog
        title={open?.action === 'edit' ? 'Edit planned item' : 'Add a planned item'}
        opened={open?.action === 'add' || open?.action === 'edit'}
        onClose={close}
      >
        {(open?.action === 'add' || open?.action === 'edit') && (
          <PlannedItemForm
            store={store}
            item={open.action === 'edit' ? open.item : null}
            accounts={accounts}
            balances={balances}
            categories={categories}
            today={today}
            onClose={close}
            onSaved={showSaved}
          />
        )}
      </Dialog>
      <Dialog
        compact
        title="Delete planned item"
        opened={open?.action === 'delete'}
        onClose={close}
      >
        {open?.action === 'delete' && (
          <DeleteQuestion
            label="Delete planned item"
            question={`Delete “${open.item.name}”?`}
            onKeep={close}
            onDelete={async () => {
              await store.deleteItem(open.item.id)
              close()
              addButton.current?.focus()
            }}
          />
        )}
      </Dialog>
    </Card>
  )
}

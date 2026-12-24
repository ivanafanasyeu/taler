import { Button, Card, Group, Stack, Text, Title } from '@mantine/core'
import { useRef, useState } from 'react'
import { categoryColors, type Category } from '../../../shared/model.ts'
import { kindLabels } from '../../helpers/labels.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { Dialog } from '../common/Dialog.tsx'
import { CategoryForm } from './CategoryForm.tsx'
import { CategoryIcon } from './CategoryIcon.tsx'

interface CategoryGroupProps {
  store: FinancesStore
  kind: Category['kind']
  categories: Category[]
}

export function CategoryGroup({ store, kind, categories }: CategoryGroupProps) {
  const [open, setOpen] = useState<{ category: Category | null } | null>(null)
  const close = () => setOpen(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const freeColor = categoryColors.find((color) => categories.every((own) => own.color !== color))
  const titleId = `${kind}-categories-title`

  return (
    <Card withBorder component="section" aria-labelledby={titleId}>
      <Stack>
        <Group justify="space-between">
          <Title order={3} size="h4" id={titleId}>
            {kindLabels[kind]}
          </Title>
          <Button ref={addButton} variant="light" onClick={() => setOpen({ category: null })}>
            Add {kind} category
          </Button>
        </Group>
        {categories.length === 0 && <Text c="dimmed">No categories yet.</Text>}
        <Stack component="ul" gap="xs" m={0} p={0} style={{ listStyle: 'none' }}>
          {categories.map((category) => (
            <Group key={category.id} component="li" wrap="nowrap" gap="sm">
              <CategoryIcon category={category} size={22} />
              <Text flex={1} style={{ overflowWrap: 'anywhere' }}>
                {category.name}
              </Text>
              <Button
                size="compact-md"
                variant="subtle"
                flex="none"
                aria-label={`Edit ${category.name}`}
                onClick={() => setOpen({ category })}
              >
                Edit
              </Button>
            </Group>
          ))}
        </Stack>
      </Stack>
      <Dialog
        title={open?.category ? 'Edit category' : `Add ${kind} category`}
        opened={open !== null}
        onClose={close}
      >
        {open && (
          <CategoryForm
            store={store}
            category={open.category}
            start={open.category ?? { kind, name: '', icon: 'dots', color: freeColor ?? 'blue' }}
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

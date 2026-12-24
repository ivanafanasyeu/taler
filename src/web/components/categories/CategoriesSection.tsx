import { Stack, Title } from '@mantine/core'
import { useSyncExternalStore } from 'react'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import { CategoryGroup } from './CategoryGroup.tsx'

export function CategoriesSection({ store }: { store: FinancesStore }) {
  const { finances } = useSyncExternalStore(store.subscribe, store.getView)
  return (
    <Stack>
      <Title order={2}>Categories</Title>
      {(['income', 'expense'] as const).map((kind) => (
        <CategoryGroup
          key={kind}
          store={store}
          kind={kind}
          categories={finances.categories.filter((category) => category.kind === kind)}
        />
      ))}
    </Stack>
  )
}

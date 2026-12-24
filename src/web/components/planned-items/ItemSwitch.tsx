import { Switch } from '@mantine/core'
import type { PlannedItem } from '../../../shared/model.ts'
import type { FinancesStore } from '../../hooks/financesStore.ts'

export function ItemSwitch({ store, item }: { store: FinancesStore; item: PlannedItem }) {
  return (
    <Switch
      size="md"
      aria-label={`Include ${item.name}`}
      checked={item.enabled}
      onChange={(event) => store.switchItem(item.id, event.currentTarget.checked)}
    />
  )
}

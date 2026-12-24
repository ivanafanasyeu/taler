import type { Account, PlannedItem } from '../../../shared/model.ts'
import { showItemAmounts } from '../../helpers/labels.ts'

export function ItemAmount({ item, accounts }: { item: PlannedItem; accounts: Account[] }) {
  return showItemAmounts(item, accounts).map((amount) => (
    <span key={amount} style={{ display: 'block', whiteSpace: 'nowrap' }}>
      {amount}
    </span>
  ))
}

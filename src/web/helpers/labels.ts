import type { Account, PlannedItem } from '../../shared/model.ts'
import { showDate } from './dates.ts'
import { formatAmount } from './money.ts'

export type ItemKind = 'income' | 'spending' | 'transfer'

export function itemKind({ fromAccountId, toAccountId }: PlannedItem): ItemKind {
  if (fromAccountId === null) return 'income'
  return toAccountId === null ? 'spending' : 'transfer'
}

export function showItemAmount(item: PlannedItem) {
  const kind = itemKind(item)
  const cents = kind === 'spending' ? -item.amount : item.amount
  return formatAmount(cents, item.currency, { signed: kind === 'income' })
}

export function showRepeat({ repeat, endDate }: PlannedItem) {
  if (!repeat) return 'Once'
  const rhythm =
    repeat.every === 1 ? `Every ${repeat.unit}` : `Every ${repeat.every} ${repeat.unit}s`
  return endDate ? `${rhythm} until ${showDate(endDate)}` : rhythm
}

export function showItemAccounts(item: PlannedItem, accounts: Account[]) {
  const nameOf = (id: string | null) => accounts.find((account) => account.id === id)?.name ?? ''
  return {
    income: `To ${nameOf(item.toAccountId)}`,
    spending: `From ${nameOf(item.fromAccountId)}`,
    transfer: `From ${nameOf(item.fromAccountId)} to ${nameOf(item.toAccountId)}`,
  }[itemKind(item)]
}

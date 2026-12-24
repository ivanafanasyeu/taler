import type { Account, PlannedItemInput } from '../../shared/model.ts'

type Sides = Pick<PlannedItemInput, 'kind' | 'fromAccountId' | 'toAccountId'>

/** The user then enters what arrives, see data rule 5 in `docs/plan.md`. */
export function crossesCurrencies(
  { kind, fromAccountId, toAccountId }: Sides,
  accounts: Account[],
) {
  const from = accounts.find(({ id }) => id === fromAccountId)
  const to = accounts.find(({ id }) => id === toAccountId)
  return (
    kind === 'transfer' && from !== undefined && to !== undefined && from.currency !== to.currency
  )
}

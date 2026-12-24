import type { Finances, Id } from '../../shared/model.ts'

export type LineSlots = ReadonlyMap<Id, number>

/**
 * Gives each account a place in the colour palette. An account keeps its place while the app is
 * open. The rest go by their first balance, so a reload usually gives the same colours.
 */
export function assignSlots(
  known: LineSlots,
  { accounts, balances }: Pick<Finances, 'accounts' | 'balances'>,
): LineSlots {
  const firstDates = new Map<Id, string>()
  for (const { accountId, date } of balances) {
    const first = firstDates.get(accountId)
    if (first === undefined || date < first) firstDates.set(accountId, date)
  }
  const orderOf = (id: Id) => `${firstDates.get(id)} ${id}`

  const slots = new Map<Id, number>()
  for (const { id } of accounts) {
    const slot = known.get(id)
    if (slot !== undefined) slots.set(id, slot)
  }
  const used = new Set(slots.values())
  const added = accounts.map(({ id }) => id).filter((id) => !slots.has(id))
  let next = 0
  for (const id of added.toSorted((a, b) => orderOf(a).localeCompare(orderOf(b)))) {
    while (used.has(next)) next++
    slots.set(id, next)
    used.add(next)
  }
  return slots
}

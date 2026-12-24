import type { Balance, Id, IsoDate } from '../../shared/model.ts'

/** The balance a forecast starts from, see `src/shared/forecast.ts`. */
export function startBalance(balances: Balance[], accountId: Id, today: IsoDate) {
  const own = balances
    .filter((balance) => balance.accountId === accountId)
    .toSorted((a, b) => a.date.localeCompare(b.date))
  return own.findLast(({ date }) => date <= today) ?? own[0]
}

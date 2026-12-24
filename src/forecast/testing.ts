import type { ForecastInput, ForecastResult } from '../shared/forecast.ts'
import type { Balance, Currency, Id, IsoDate, PlannedItem, Rate } from '../shared/model.ts'

export const account = (id: Id, currency: Currency = 'EUR') => ({
  id,
  name: `Account ${id}`,
  currency,
  inTotal: true,
})

export const balance = (accountId: Id, date: IsoDate, amount: number): Balance => ({
  accountId,
  date,
  amount,
})

export const item = (fields: Partial<PlannedItem>): PlannedItem => ({
  id: 'item',
  kind: fields.fromAccountId ? (fields.toAccountId ? 'transfer' : 'expense') : 'income',
  name: 'Invented item',
  amount: 100,
  fromAccountId: null,
  toAccountId: null,
  toAmount: null,
  categoryId: null,
  date: '2027-01-15',
  repeat: null,
  endDate: null,
  enabled: true,
  ...fields,
})

export const rates = (pln: number, usd: number): Rate[] => [
  { currency: 'PLN', perEuro: pln, date: '2027-01-01' },
  { currency: 'USD', perEuro: usd, date: '2027-01-01' },
]

export const input = (fields: Partial<ForecastInput>): ForecastInput => ({
  accounts: [account('a')],
  balances: [balance('a', '2027-01-10', 0)],
  categories: [],
  plannedItems: [],
  rates: rates(4, 1.25),
  today: '2027-01-10',
  until: '2027-01-20',
  ...fields,
})

export const amountsOf = (result: ForecastResult, accountId: Id) => {
  const found = result.accounts.find((line) => line.accountId === accountId)
  if (found === undefined) throw new Error('No such account in the result')
  return found.amounts
}

/** The days on which an amount differs from the day before, with the new amount. */
export const steps = (days: IsoDate[], amounts: number[]) =>
  days.flatMap((day, index) => {
    const amount = amounts[index]
    return index === 0 || amount !== amounts[index - 1] ? [[day, amount]] : []
  })

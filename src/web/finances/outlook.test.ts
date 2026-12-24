import { expect, test } from 'vitest'
import type { Currency, Finances, PlannedItem } from '../../shared/model.ts'
import { buildOutlook, showAccount, showInMainCurrency, showTotal } from './outlook.ts'

const today = '2026-01-31'
const id = (last: number) => `00000000-0000-4000-8000-00000000000${last}`

function finances(currency: Currency, item?: Partial<PlannedItem>): Finances {
  const vacation: PlannedItem = {
    id: id(2),
    name: 'Vacation',
    amount: 100_00,
    currency: 'EUR',
    fromAccountId: id(1),
    toAccountId: null,
    date: '2026-02-02',
    repeat: null,
    endDate: null,
    enabled: true,
  }
  return {
    accounts: [{ id: id(1), name: 'Everyday', currency }],
    balances: [{ accountId: id(1), date: today, amount: 1000_50 }],
    plannedItems: item ? [{ ...vacation, ...item }] : [],
    rates: [
      { currency: 'PLN', perEuro: 4, date: today },
      { currency: 'USD', perEuro: 2, date: today },
    ],
  }
}

test('without accounts the total is 0', () => {
  const empty = { accounts: [], balances: [], plannedItems: [], rates: finances('EUR').rates }
  const { total, usedRates } = buildOutlook(empty, '12m', today)
  expect(showTotal(total, 0)).toBe('0 EUR')
  expect(usedRates).toEqual([])
})

test('euros only are exact', () => {
  const { total, everythingOn, usedRates } = buildOutlook(finances('EUR', {}), '3m', today)
  expect(showTotal(total, 0)).toBe('1,000.50 EUR')
  expect(showTotal(total, 2)).toBe('900.50 EUR')
  expect(everythingOn).toBeNull()
  expect(usedRates).toEqual([])
})

test('an account in another currency makes the total approximate, not itself', () => {
  const outlook = buildOutlook(finances('PLN'), '3m', today)
  const [line] = outlook.accounts
  if (!line) throw new Error('No account')
  expect(showTotal(outlook.total, 0)).toBe('~250 EUR')
  expect(showAccount(line, 0)).toBe('1,000.50 PLN')
  expect(showInMainCurrency(line, 0, outlook.usedRates)).toBe('~250 EUR')
  expect(outlook.usedRates.map(({ currency }) => currency)).toEqual(['PLN'])
})

test('an item in another currency makes the account approximate from its day on', () => {
  const outlook = buildOutlook(finances('EUR', { currency: 'USD' }), '3m', today)
  const [line] = outlook.accounts
  if (!line) throw new Error('No account')
  expect(showAccount(line, 1)).toBe('1,000.50 EUR')
  expect(showAccount(line, 2)).toBe('~951 EUR')
  expect(showTotal(outlook.total, 2)).toBe('~951 EUR')
  expect(outlook.usedRates.map(({ currency }) => currency)).toEqual(['USD'])
})

test('a second line shows everything on while any item is off', () => {
  const { total, everythingOn } = buildOutlook(finances('EUR', { enabled: false }), '3m', today)
  expect(showTotal(total, 2)).toBe('1,000.50 EUR')
  expect(everythingOn && showTotal(everythingOn, 2)).toBe('900.50 EUR')
})

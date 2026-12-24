import type { ChartRange } from '../../shared/forecast.ts'
import {
  MAIN_CURRENCY,
  type Account,
  type Cents,
  type Finances,
  type Id,
  type IsoDate,
  type PlannedItem,
  type Rate,
} from '../../shared/model.ts'
import { forecast, rangeEnd } from '../../forecast/index.ts'
import { createConverter } from '../../forecast/money.ts'
import { formatAmount, formatConverted } from './money.ts'

interface Line {
  amounts: Cents[]
  /** The first day on which an exchange rate is part of the amount. */
  convertedFrom: number
}

export interface AccountLine extends Line {
  account: Account
}

export interface Outlook {
  days: IsoDate[]
  total: Line
  everythingOn: Line | null
  accounts: AccountLine[]
  usedRates: Rate[]
}

const touches = (item: PlannedItem, accountId: Id) =>
  item.fromAccountId === accountId || item.toAccountId === accountId

const isConverted = (item: PlannedItem, account: Account) =>
  item.currency !== account.currency && touches(item, account.id)

function run(finances: Finances, today: IsoDate, until: IsoDate) {
  const { days, accounts, total } = forecast({ ...finances, today, until })
  const amountsOf = (list: typeof accounts, id: Id) =>
    list.find(({ accountId }) => accountId === id)?.amounts ?? []

  const lines = finances.accounts.map((account): AccountLine => {
    const amounts = amountsOf(accounts, account.id)
    const exactItems = finances.plannedItems.filter((item) => !isConverted(item, account))
    if (exactItems.length === finances.plannedItems.length) {
      return { account, amounts, convertedFrom: Infinity }
    }
    const exact = forecast({ ...finances, plannedItems: exactItems, today, until })
    const exactAmounts = amountsOf(exact.accounts, account.id)
    const first = amounts.findIndex((amount, day) => amount !== exactAmounts[day])
    return { account, amounts, convertedFrom: first === -1 ? Infinity : first }
  })

  const convertedFrom = Math.min(
    ...lines.map((line) => (line.account.currency === MAIN_CURRENCY ? line.convertedFrom : 0)),
  )
  return { days, accounts: lines, total: { amounts: total, convertedFrom } }
}

export function buildOutlook(finances: Finances, range: ChartRange, today: IsoDate): Outlook {
  const { accounts, plannedItems, rates } = finances
  const until = rangeEnd(range, plannedItems, today)
  const allOn = plannedItems.map((item) => ({ ...item, enabled: true }))
  const anyOff = plannedItems.some((item) => !item.enabled)

  const usedCurrencies = new Set(accounts.map(({ currency }) => currency))
  for (const item of plannedItems) {
    if (accounts.some((account) => isConverted(item, account))) usedCurrencies.add(item.currency)
  }

  return {
    ...run(finances, today, until),
    everythingOn: anyOff ? run({ ...finances, plannedItems: allOn }, today, until).total : null,
    usedRates: rates.filter(({ currency }) => usedCurrencies.has(currency)),
  }
}

export const showTotal = ({ amounts, convertedFrom }: Line, day: number) =>
  (day >= convertedFrom ? formatConverted : formatAmount)(amounts[day] ?? 0, MAIN_CURRENCY)

export const showAccount = ({ account, amounts, convertedFrom }: AccountLine, day: number) =>
  (day >= convertedFrom ? formatConverted : formatAmount)(amounts[day] ?? 0, account.currency)

export function showInMainCurrency({ account, amounts }: AccountLine, day: number, rates: Rate[]) {
  if (account.currency === MAIN_CURRENCY) return null
  const { convert } = createConverter(rates)
  const converted = convert(amounts[day] ?? 0, account.currency, MAIN_CURRENCY)
  return formatConverted(converted, MAIN_CURRENCY)
}

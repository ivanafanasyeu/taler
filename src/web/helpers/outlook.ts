import type { ChartRange } from '../../shared/forecast.ts'
import {
  MAIN_CURRENCY,
  type Account,
  type Cents,
  type Finances,
  type IsoDate,
  type Rate,
} from '../../shared/model.ts'
import { forecast, rangeEnd } from '../../forecast/index.ts'
import { createConverter } from '../../forecast/money.ts'
import { chartDays } from './chartDays.ts'
import { formatAmount, formatConverted, formatEuros } from './money.ts'

interface TotalLine {
  amounts: Cents[]
  isConverted: boolean
}

export interface AccountLine {
  account: Account
  amounts: Cents[]
}

export interface Outlook {
  days: IsoDate[]
  total: TotalLine
  everythingOn: TotalLine | null
  accounts: AccountLine[]
  /** The names of the accounts the total leaves out. */
  leftOut: string[]
  usedRates: Rate[]
}

export function buildOutlook(finances: Finances, range: ChartRange, today: IsoDate): Outlook {
  const { accounts, plannedItems, rates } = finances
  const until = rangeEnd(range, plannedItems, today)
  const { days, accounts: lines, total } = forecast({ ...finances, today, until })
  const shown = chartDays(days)
  const pick = (amounts: Cents[]) => shown.map((index) => amounts[index] ?? 0)
  const isConverted = accounts.some(
    ({ currency, inTotal }) => inTotal && currency !== MAIN_CURRENCY,
  )
  const allOn = plannedItems.map((item) => ({ ...item, enabled: true }))
  const anyOff = plannedItems.some((item) => !item.enabled)

  return {
    days: shown.map((index) => days[index] ?? today),
    total: { amounts: pick(total), isConverted },
    everythingOn: anyOff
      ? {
          amounts: pick(forecast({ ...finances, plannedItems: allOn, today, until }).total),
          isConverted,
        }
      : null,
    accounts: accounts.map((account) => ({
      account,
      amounts: pick(lines.find(({ accountId }) => accountId === account.id)?.amounts ?? []),
    })),
    leftOut: accounts.filter(({ inTotal }) => !inTotal).map(({ name }) => name),
    usedRates: rates.filter((rate) => accounts.some(({ currency }) => currency === rate.currency)),
  }
}

export const showTotal = ({ amounts, isConverted }: TotalLine, day: number) =>
  formatEuros(amounts[day] ?? 0, isConverted)

export const showAccount = ({ account, amounts }: AccountLine, day: number) =>
  formatAmount(amounts[day] ?? 0, account.currency)

export function showInMainCurrency({ account, amounts }: AccountLine, day: number, rates: Rate[]) {
  if (account.currency === MAIN_CURRENCY) return null
  const { convert } = createConverter(rates)
  const converted = convert(amounts[day] ?? 0, account.currency, MAIN_CURRENCY)
  return formatConverted(converted, MAIN_CURRENCY)
}

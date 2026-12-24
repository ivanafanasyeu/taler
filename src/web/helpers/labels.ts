import {
  categoryColors,
  categoryIcons,
  type Account,
  type Category,
  type PlannedItem,
} from '../../shared/model.ts'
import { showDate } from './dates.ts'
import { formatAmount } from './money.ts'

export const NO_CATEGORY = 'No category'

export const kindLabels: Record<Category['kind'], string> = {
  income: 'Income',
  expense: 'Expenses',
}

export const iconLabels: Record<(typeof categoryIcons)[number], string> = {
  wallet: 'Wallet',
  briefcase: 'Briefcase',
  chart: 'Chart',
  gift: 'Gift',
  home: 'Home',
  bolt: 'Electricity',
  food: 'Food',
  coffee: 'Coffee',
  cart: 'Shopping cart',
  shirt: 'Clothes',
  car: 'Car',
  bus: 'Bus',
  plane: 'Plane',
  health: 'Health',
  sport: 'Sport',
  book: 'Book',
  game: 'Games',
  music: 'Music',
  phone: 'Phone',
  child: 'Child',
  pet: 'Pet',
  tools: 'Tools',
  shield: 'Shield',
  dots: 'Dots',
}

export const colorLabels: Record<(typeof categoryColors)[number], string> = {
  red: 'Red',
  pink: 'Pink',
  grape: 'Purple',
  violet: 'Violet',
  indigo: 'Indigo',
  blue: 'Blue',
  cyan: 'Cyan',
  teal: 'Teal',
  green: 'Green',
  lime: 'Lime',
  yellow: 'Yellow',
  orange: 'Orange',
}

/** Two amounts for a transfer between currencies: what leaves, then what arrives. */
export function showItemAmounts(item: PlannedItem, accounts: Account[]): string[] {
  const show = (cents: number, accountId: string | null) => {
    const currency = accounts.find(({ id }) => id === accountId)?.currency ?? 'EUR'
    return formatAmount(cents, currency, { signed: item.kind === 'income' })
  }
  if (item.kind === 'income') return [show(item.amount, item.toAccountId)]
  if (item.kind === 'expense') return [show(-item.amount, item.fromAccountId)]
  const leaves = show(item.amount, item.fromAccountId)
  return item.toAmount === null ? [leaves] : [leaves, `→ ${show(item.toAmount, item.toAccountId)}`]
}

export function showRepeat({ repeat, endDate }: PlannedItem) {
  if (!repeat) return 'Once'
  const rhythm =
    repeat.every === 1 ? `Every ${repeat.unit}` : `Every ${repeat.every} ${repeat.unit}s`
  return endDate ? `${rhythm} until ${showDate(endDate)}` : rhythm
}

export function showItemAccounts(item: PlannedItem, accounts: Account[]) {
  const nameOf = (id: string | null) => accounts.find((account) => account.id === id)?.name ?? ''
  if (item.kind === 'income') return `To ${nameOf(item.toAccountId)}`
  const from = `From ${nameOf(item.fromAccountId)}`
  if (item.kind === 'expense') return from
  return item.toAccountId === null
    ? `${from}, out of taler`
    : `${from} to ${nameOf(item.toAccountId)}`
}

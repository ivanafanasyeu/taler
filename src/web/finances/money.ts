import { MAIN_CURRENCY, type Cents, type Currency, type Rate } from '../../shared/model.ts'

const plain = /^\d*(?:[.,]\d{1,2})?$/
const commaGroups = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/
const dotGroups = /^\d{1,3}(?:\.\d{3})+,\d{1,2}$/

/** Reads 1250.5, 1250,50, 1,250.50, 1.250,50 and 1 250,50. Returns null for anything unclear. */
export function parseAmount(text: string): Cents | null {
  const [, sign, digits = ''] = /^([+\-−]?)(.*)$/.exec(text.replace(/\s/g, '')) ?? []
  if (!/\d/.test(digits)) return null

  let normal = digits
  if (commaGroups.test(digits)) normal = digits.replaceAll(',', '')
  else if (dotGroups.test(digits)) normal = digits.replaceAll('.', '')
  else if (!plain.test(digits)) return null

  const [whole = '', fraction = ''] = normal.split(/[.,]/)
  const cents = Number(whole + fraction.padEnd(2, '0'))
  return cents !== 0 && (sign === '-' || sign === '−') ? -cents : cents
}

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, ',')

export function formatAmount(cents: Cents, currency: Currency, { signed = false } = {}): string {
  const digits = String(Math.abs(cents)).padStart(3, '0')
  const fraction = digits.slice(-2)
  const sign = cents < 0 ? '−' : signed && cents > 0 ? '+' : ''
  return `${sign}${group(digits.slice(0, -2))}${fraction === '00' ? '' : `.${fraction}`} ${currency}`
}

/** A converted amount, without cents because the rate is not that exact. */
export function formatConverted(cents: Cents, currency: Currency): string {
  const text = formatAmount(Math.round(cents / 100) * 100, currency)
  return text.startsWith('−') ? `~\u202f${text}` : `~${text}`
}

/** Text that `parseAmount` reads back as the same amount. */
export function editableAmount(cents: Cents): string {
  const digits = String(Math.abs(cents)).padStart(3, '0')
  return `${cents < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`
}

export function toMainCurrency(cents: Cents, currency: Currency, rates: Rate[]): Cents {
  if (currency === MAIN_CURRENCY) return cents
  const rate = rates.find((entry) => entry.currency === currency)
  if (!rate) throw new Error(`There is no exchange rate for ${currency}`)
  return Math.round(cents / rate.perEuro)
}

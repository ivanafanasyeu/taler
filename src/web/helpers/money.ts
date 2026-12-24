import { MAIN_CURRENCY, type Cents, type Currency } from '../../shared/model.ts'

const plain = /^\d*(?:[.,]\d{1,2})?$/
const grouped = /^[1-9]\d{0,2}([ .,])\d{3}(?:\1\d{3})*(?:(?!\1)[.,]\d{1,2})?$/
const unclear = /^\d*[.,]\d{3}$/

function splitSign(text: string) {
  const [, sign = '', digits = ''] = /^([+\-−]?) ?(.*)$/.exec(text.trim().replace(/\s/g, ' ')) ?? []
  return { digits, isNegative: sign === '-' || sign === '−' }
}

/** Accepts only what has one meaning: 1234.5, 1234,50, 1,234.50, 1.234,50 or 1 234, not 1,234. */
export function parseAmount(text: string): Cents | null {
  const { digits, isNegative } = splitSign(text)
  if (!/\d/.test(digits) || unclear.test(digits)) return null
  if (!plain.test(digits) && !grouped.test(digits)) return null

  const [, whole = '', fraction = ''] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(digits) ?? []
  const cents = Number(whole.replace(/\D/g, '') + fraction.padEnd(2, '0'))
  return cents !== 0 && isNegative ? -cents : cents
}

export function explainAmount(text: string): string | undefined {
  if (!unclear.test(splitSign(text).digits)) return undefined
  return 'This can be read in two ways. Type it like 1234 or 1234.00'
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

export const formatEuros = (cents: Cents, isConverted: boolean) =>
  (isConverted ? formatConverted : formatAmount)(cents, MAIN_CURRENCY)

/** Text that `parseAmount` reads back as the same amount. */
export function editableAmount(cents: Cents): string {
  const digits = String(Math.abs(cents)).padStart(3, '0')
  return `${cents < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`
}

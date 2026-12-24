import { expect, test } from 'vitest'
import {
  editableAmount,
  formatAmount,
  formatConverted,
  parseAmount,
  toMainCurrency,
} from './money.ts'

test.each([
  ['0', 0],
  ['-0', 0],
  ['7', 700],
  ['.5', 50],
  ['1250.5', 125_050],
  ['1250,50', 125_050],
  ['1,250', 125_000],
  ['1,250.50', 125_050],
  ['1.250,50', 125_050],
  [' 1 250,50 ', 125_050],
  ['1\u00a0250', 125_000],
  ['+10', 1000],
  ['-10.01', -1001],
  ['−10', -1000],
  ['1.15', 115],
  ['8.2', 820],
  ['1005.01', 100_501],
  ['999999999.99', 99_999_999_999],
])('reads %j as %i cents', (text, cents) => expect(parseAmount(text)).toBe(cents))

test.each(['', '-', '.', 'abc', '1.234', '1.234.567', '12,34,567', '1e5', '5 EUR', '--5', '1.2.3'])(
  'refuses %j',
  (text) => expect(parseAmount(text)).toBeNull(),
)

test('shows whole and broken amounts, with their sign', () => {
  expect(formatAmount(0, 'EUR')).toBe('0 EUR')
  expect(formatAmount(125_000, 'EUR')).toBe('1,250 EUR')
  expect(formatAmount(-5, 'PLN')).toBe('−0.05 PLN')
  expect(formatAmount(123_456_789, 'USD')).toBe('1,234,567.89 USD')
  expect(formatAmount(500, 'EUR', { signed: true })).toBe('+5 EUR')
  expect(formatAmount(0, 'EUR', { signed: true })).toBe('0 EUR')
})

test('marks converted amounts and leaves out their cents', () => {
  expect(formatConverted(125_049, 'EUR')).toBe('~1,250 EUR')
  expect(formatConverted(-125_049, 'EUR')).toBe('~\u202f−1,250 EUR')
  expect(formatConverted(-20, 'EUR')).toBe('~0 EUR')
})

test.each([0, 5, -5, 115, -125_050, 99_999_999_999])('%i survives editing', (cents) =>
  expect(parseAmount(editableAmount(cents))).toBe(cents),
)

test('converts to euros and rounds once', () => {
  const rates = [{ currency: 'PLN', perEuro: 4.435, date: '2026-01-02' }] as const
  expect(toMainCurrency(443_500, 'PLN', [...rates])).toBe(100_000)
  expect(toMainCurrency(1000, 'PLN', [...rates])).toBe(225)
  expect(toMainCurrency(1000, 'EUR', [])).toBe(1000)
  expect(() => toMainCurrency(1000, 'USD', [...rates])).toThrow('USD')
})

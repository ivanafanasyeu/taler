import { expect, test } from 'vitest'
import {
  editableAmount,
  explainAmount,
  formatAmount,
  formatConverted,
  parseAmount,
} from './money.ts'

test('reads amounts with one possible meaning', () => {
  const amounts: [string, number][] = [
    ['0', 0],
    ['0.1', 10],
    ['1.15', 115],
    ['12,50', 1250],
    ['1005.01', 100_501],
    ['1 234', 123_400],
    ['1,234.56', 123_456],
    ['1.234,56', 123_456],
    ['1\u00a0234,56', 123_456],
    ['1,234,567', 123_456_700],
    ['-10.01', -1001],
    ['−1 000', -100_000],
  ]
  expect(amounts.map(([text]) => [text, parseAmount(text)])).toEqual(amounts)
  for (const cents of [0, -5, 115, 123_400, 99_999_999_999]) {
    expect(parseAmount(editableAmount(cents))).toBe(cents)
  }
})

test('refuses everything else', () => {
  const unclear = ['1.234', '1,234', '12,505', '0,125', '0,500', '00,123']
  const wrong = ['', '-', 'abc', '1e5', '12 50', '1 23,45', '1 2 3', '12,34,567', '1,234 567']
  expect([...unclear, ...wrong].filter((text) => parseAmount(text) !== null)).toEqual([])
  expect(unclear.filter((text) => !explainAmount(text))).toEqual([])
})

test('shows amounts, and marks converted ones', () => {
  expect(formatAmount(123_456_789, 'USD')).toBe('1,234,567.89 USD')
  expect(formatAmount(-5, 'PLN')).toBe('−0.05 PLN')
  expect(formatAmount(500, 'EUR', { signed: true })).toBe('+5 EUR')
  expect(formatConverted(125_049, 'EUR')).toBe('~1,250 EUR')
})

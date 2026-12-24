import { expect, test } from 'vitest'
import { demoFinances } from '../api/demoFinances.ts'
import { buildSpread, showShare } from './spread.ts'

test('only categories that used an exchange rate count as converted', () => {
  const { from, until, expense } = buildSpread(demoFinances('2027-01-10'), '6m', '2027-01-10')
  expect([from, until]).toEqual(['2027-01-10', '2027-07-10'])
  const converted = expense.filter(({ isConverted }) => isConverted)
  expect(converted).toMatchObject([{ category: { name: 'Travel' }, amount: 331_567 }])
  expect(expense.length).toBeGreaterThan(3)

  const early = buildSpread(demoFinances('2027-01-10'), '3m', '2027-03-15')
  expect(early.expense.some(({ isConverted }) => isConverted)).toBe(false)
})

test('a small part is never shown as nothing, nor a large one as everything', () => {
  expect([0.001, 0.25, 0.999, 1].map(showShare)).toEqual(['<1%', '25%', '>99%', '100%'])
})

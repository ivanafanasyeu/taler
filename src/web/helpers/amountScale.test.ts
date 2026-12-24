import { expect, test } from 'vitest'
import { amountScale } from './amountScale.ts'

test('the numbers beside the chart enclose every amount and never repeat', () => {
  expect(amountScale(9_600, 10_000)).toEqual([9_600, 9_700, 9_800, 9_900, 10_000])
  expect(amountScale(-450, 1_000)).toEqual([-500, 0, 500, 1_000])
  expect(amountScale(317.53, 318.01)).toEqual([317, 318, 319])
  expect(amountScale(-1_765_433, 1_234_567)).toEqual([
    -2_000_000, -1_000_000, 0, 1_000_000, 2_000_000,
  ])
  expect(amountScale(10_000, 10_000)).toEqual([9_000, 9_500, 10_000, 10_500, 11_000])
  expect(amountScale(0, 0)).toEqual([-1, 0, 1])
})

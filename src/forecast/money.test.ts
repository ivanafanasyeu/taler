import { expect, test } from 'vitest'
import { createConverter } from './money.ts'
import { rates } from './testing.ts'

const { convert, totalInMain } = createConverter(rates(4.435, 1.0686))

test.each([
  [100, 444],
  [300, 1331],
  [900, 3992],
  [-100, -444],
  [101, 448],
  [99, 439],
])('%i EUR cents are %i PLN cents at 4.435', (euro, zloty) => {
  expect(convert(euro, 'EUR', 'PLN')).toBe(zloty)
})

test('a total that is exactly half a cent rounds away from 0', () => {
  const converter = createConverter(rates(4.4, 1.0686))
  expect(converter.totalInMain(new Map([['PLN', 572_275]]))).toBe(130_063)
  expect(converter.totalInMain(new Map([['PLN', -572_275]]))).toBe(-130_063)
})

test('every small amount matches whole-number arithmetic', () => {
  for (let euro = 1; euro <= 20_000; euro++) {
    const exact = Math.floor((euro * 4435 * 2 + 1000) / 2000)
    if (convert(euro, 'EUR', 'PLN') !== exact) expect.fail(`${euro} EUR cents`)
  }
  expect(totalInMain(new Map([['EUR', 1]]))).toBe(1)
})

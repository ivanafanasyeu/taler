import { currencies, MAIN_CURRENCY, type Cents, type Currency, type Rate } from '../shared/model.ts'

const roundCents = (value: number): Cents => {
  const cents = Math.sign(value) * Math.round(Math.abs(value))
  return cents === 0 ? 0 : cents
}

export const createConverter = (rates: Rate[]) => {
  const perEuro = new Map<Currency, number>(rates.map((rate) => [rate.currency, rate.perEuro]))
  perEuro.set(MAIN_CURRENCY, 1)

  const rateOf = (currency: Currency) => {
    const rate = perEuro.get(currency)
    if (rate === undefined) throw new Error('Forecast: an exchange rate is missing')
    return rate
  }

  return {
    checkRate: (currency: Currency) => void rateOf(currency),

    convert: (amount: Cents, from: Currency, to: Currency): Cents =>
      from === to ? amount : roundCents((amount * rateOf(to)) / rateOf(from)),

    totalInMain: (amounts: Map<Currency, Cents>): Cents => {
      let total = 0
      for (const currency of currencies) {
        const amount = amounts.get(currency)
        if (amount !== undefined) total += amount / rateOf(currency)
      }
      return roundCents(total)
    },
  }
}

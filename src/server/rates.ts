import { and, eq, inArray, lt, lte } from 'drizzle-orm'
import { z } from 'zod'
import { MAIN_CURRENCY, rateSchema } from '../shared/model.ts'
import { rates } from './db/schema.ts'
import type { AppConfig } from './http.ts'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const MAX_AGE = 7 * DAY
const RETRY_AFTER = HOUR
const TIMEOUT = 3000

const rateCurrencies = rateSchema.shape.currency.options

export const RATES_URL = `https://api.frankfurter.dev/v2/rates?base=${MAIN_CURRENCY}&quotes=${rateCurrencies.join()}&providers=ECB`

type RateRow = typeof rates.$inferSelect

const isoDate = (time: number) => new Date(time).toISOString().slice(0, 10)

const answerSchema = (now: number) =>
  z
    .array(
      z.object({
        base: z.literal(MAIN_CURRENCY),
        quote: rateSchema.shape.currency,
        rate: rateSchema.shape.perEuro,
        // A date far ahead would stop later refreshes. One day covers time zones.
        date: rateSchema.shape.date.refine((date) => date <= isoDate(now + DAY)),
      }),
    )
    .length(rateCurrencies.length)
    .refine((rows) => new Set(rows.map((row) => row.quote)).size === rows.length)

export async function refreshRates({ db, fetch }: AppConfig, saved: RateRow[]) {
  const now = Date.now()
  const oldest = isoDate(now - MAX_AGE)
  const lastTry = new Date(now - RETRY_AFTER)
  const due = saved.filter((rate) => rate.date < oldest && rate.checkedAt <= lastTry)
  if (due.length === 0) return saved

  try {
    // Of several requests at once, only the one that changes a row here goes on to fetch.
    const claimed = await db
      .update(rates)
      .set({ checkedAt: new Date(now) })
      .where(
        and(
          inArray(
            rates.currency,
            due.map((rate) => rate.currency),
          ),
          lt(rates.date, oldest),
          lte(rates.checkedAt, lastTry),
        ),
      )
      .returning()
    if (claimed.length === 0) return saved

    const response = await fetch(RATES_URL, {
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT),
    })
    if (!response.ok) throw new Error('Rates were refused')
    const [first, ...rest] = answerSchema(now)
      .parse(await response.json())
      .map(({ quote, rate, date }) =>
        db
          .update(rates)
          .set({ perEuro: rate, date })
          .where(and(eq(rates.currency, quote), lte(rates.date, date))),
      )
    if (first) await db.batch([first, ...rest])
    return await db.select().from(rates).orderBy(rates.currency)
  } catch (error) {
    console.error('Rates not refreshed:', error instanceof Error ? error.name : 'unknown')
    return saved
  }
}

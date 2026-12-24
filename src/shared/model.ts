// The data every part of the app shares. Steps 2 to 4 build on this file and on api.ts and forecast.ts.
// Change it only in its own pull request.
import { z } from 'zod'

/** Rates and totals use this currency. */
export const MAIN_CURRENCY = 'EUR'
export const currencies = ['EUR', 'PLN', 'USD'] as const
export const currencySchema = z.enum(currencies)
export type Currency = z.infer<typeof currencySchema>

/** A calendar day, YYYY-MM-DD, with no time or time zone. These compare correctly as strings. */
export const isoDateSchema = z.iso
  .date()
  .refine((date) => date >= '2000-01-01' && date <= '2100-12-31', 'Use a date from 2000 to 2100')
export type IsoDate = z.infer<typeof isoDateSchema>

/** Whole cents. The limit of one billion keeps sums far inside exact integers. */
const MAX_CENTS = 100_000_000_000
export const centsSchema = z.int().min(-MAX_CENTS).max(MAX_CENTS)
export type Cents = z.infer<typeof centsSchema>

export const idSchema = z.uuid()
export type Id = z.infer<typeof idSchema>

const nameSchema = z.string().trim().min(1).max(80)

export const accountSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  currency: currencySchema,
  archived: z.boolean(),
})
export type Account = z.infer<typeof accountSchema>

/** What an account held at the end of a day, in the account's currency. One per account and day. */
export const balanceSchema = z.strictObject({
  accountId: idSchema,
  date: isoDateSchema,
  amount: centsSchema,
})
export type Balance = z.infer<typeof balanceSchema>

export const repeatSchema = z.strictObject({
  unit: z.enum(['week', 'month', 'year']),
  /** 1 is every week, month or year, 2 is every second one, and so on. */
  every: z.int().min(1).max(100),
})
export type Repeat = z.infer<typeof repeatSchema>

const plannedItemFields = z.strictObject({
  name: nameSchema,
  /** Always positive. The accounts give the direction. */
  amount: centsSchema.positive(),
  currency: currencySchema,
  /** Only `to` is income, only `from` is spending, both is a transfer. */
  fromAccountId: idSchema.nullable(),
  toAccountId: idSchema.nullable(),
  /** The only date, or the first one when the item repeats. */
  date: isoDateSchema,
  repeat: repeatSchema.nullable(),
  /** The last day the item may fall on. Null repeats forever. */
  endDate: isoDateSchema.nullable(),
  enabled: z.boolean(),
})

type PlannedItemFields = z.infer<typeof plannedItemFields>

const checkPlannedItem = (item: PlannedItemFields, context: z.RefinementCtx) => {
  const stop = (field: keyof PlannedItemFields, message: string) =>
    context.addIssue({ code: 'custom', path: [field], message })

  if (item.fromAccountId === null && item.toAccountId === null) {
    stop('toAccountId', 'Choose at least one account')
  }
  if (item.fromAccountId !== null && item.fromAccountId === item.toAccountId) {
    stop('toAccountId', 'Choose two different accounts')
  }
  if (item.endDate !== null && item.repeat === null) {
    stop('endDate', 'Only a repeating item has an end date')
  }
  if (item.endDate !== null && item.endDate < item.date) {
    stop('endDate', 'The end date is before the first date')
  }
}

export const plannedItemInputSchema = plannedItemFields.superRefine(checkPlannedItem)
export type PlannedItemInput = z.infer<typeof plannedItemInputSchema>

export const plannedItemSchema = plannedItemFields
  .extend({ id: idSchema })
  .superRefine(checkPlannedItem)
export type PlannedItem = z.infer<typeof plannedItemSchema>

/** How much of a currency one euro buys, for example 4.435 for PLN. EUR has no entry. */
export const rateSchema = z.strictObject({
  currency: currencySchema.exclude([MAIN_CURRENCY]),
  perEuro: z.number().positive(),
  date: isoDateSchema,
})
export type Rate = z.infer<typeof rateSchema>

/** Everything the app needs to draw its screens. */
export const financesSchema = z.strictObject({
  /** Includes archived accounts. Every account has at least one balance. */
  accounts: z.array(accountSchema),
  balances: z.array(balanceSchema),
  plannedItems: z.array(plannedItemSchema),
  /** Always one for each currency except EUR. */
  rates: z.array(rateSchema),
})
export type Finances = z.infer<typeof financesSchema>

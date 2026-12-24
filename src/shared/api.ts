import { z } from 'zod'
import {
  accountSchema,
  balanceSchema,
  categorySchema,
  financesSchema,
  idSchema,
  isoDateSchema,
  plannedItemInputSchema,
  plannedItemSchema,
} from './model.ts'

interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: `/api/${string}`
  access: 'public' | 'session'
  body: z.ZodType | null
  response: z.ZodType | null
}

// SimpleWebAuthn defines and checks what is inside these, so only the outer shape is checked here.
const webAuthnOptionsSchema = z.looseObject({ challenge: z.string() })
const webAuthnResponseSchema = z.looseObject({ id: z.string(), type: z.literal('public-key') })

const setupCodeSchema = z.string().min(1).max(200)
const passkeySchema = z.strictObject({
  id: z.string(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
})

const accountInputSchema = accountSchema.pick({ name: true, currency: true }).extend({
  balance: balanceSchema.omit({ accountId: true }),
})

export const exportSchema = financesSchema.extend({
  version: z.literal(3),
  exportedAt: z.iso.datetime(),
})

export const routes = {
  health: {
    method: 'GET',
    path: '/api/health',
    access: 'public',
    body: null,
    response: z.strictObject({ ok: z.literal(true) }),
  },

  /** `setup` while the server has a setup code that was never used, otherwise `out` or `in`. */
  getSession: {
    method: 'GET',
    path: '/api/session',
    access: 'public',
    body: null,
    response: z.strictObject({ state: z.enum(['setup', 'out', 'in']) }),
  },
  setupOptions: {
    method: 'POST',
    path: '/api/setup/options',
    access: 'public',
    body: z.strictObject({ setupCode: setupCodeSchema }),
    response: webAuthnOptionsSchema,
  },
  /**
   * Saves a passkey, deletes all older passkeys and sessions, and starts a session. Refused with
   * 403 for a wrong setup code and 409 for a used one.
   */
  setup: {
    method: 'POST',
    path: '/api/setup',
    access: 'public',
    body: z.strictObject({ setupCode: setupCodeSchema, passkey: webAuthnResponseSchema }),
    response: null,
  },
  loginOptions: {
    method: 'POST',
    path: '/api/login/options',
    access: 'public',
    body: null,
    response: webAuthnOptionsSchema,
  },
  login: {
    method: 'POST',
    path: '/api/login',
    access: 'public',
    body: z.strictObject({ passkey: webAuthnResponseSchema }),
    response: null,
  },
  logout: {
    method: 'DELETE',
    path: '/api/session',
    access: 'session',
    body: null,
    response: null,
  },
  logoutEverywhere: {
    method: 'DELETE',
    path: '/api/sessions',
    access: 'session',
    body: null,
    response: null,
  },
  listPasskeys: {
    method: 'GET',
    path: '/api/passkeys',
    access: 'session',
    body: null,
    response: z.array(passkeySchema),
  },
  addPasskeyOptions: {
    method: 'POST',
    path: '/api/passkeys/options',
    access: 'session',
    body: null,
    response: webAuthnOptionsSchema,
  },
  addPasskey: {
    method: 'POST',
    path: '/api/passkeys',
    access: 'session',
    body: z.strictObject({ passkey: webAuthnResponseSchema }),
    response: passkeySchema,
  },
  /** Refused with 409 for the last passkey. */
  deletePasskey: {
    method: 'DELETE',
    path: '/api/passkeys/:passkeyId',
    access: 'session',
    body: null,
    response: null,
  },

  /** Refreshes the rates first when they are more than 7 days old. */
  getFinances: {
    method: 'GET',
    path: '/api/finances',
    access: 'session',
    body: null,
    response: financesSchema,
  },
  /** The total counts a new account. */
  createAccount: {
    method: 'POST',
    path: '/api/accounts',
    access: 'session',
    body: accountInputSchema,
    response: accountSchema,
  },
  /** Changes only the fields it is sent. */
  updateAccount: {
    method: 'PUT',
    path: '/api/accounts/:id',
    access: 'session',
    body: accountSchema
      .pick({ name: true, inTotal: true })
      .partial()
      .refine((change) => Object.keys(change).length > 0, 'Change at least one field'),
    response: accountSchema,
  },
  /** Deletes its balances too. Refused with 409 while a planned item uses the account. */
  deleteAccount: {
    method: 'DELETE',
    path: '/api/accounts/:id',
    access: 'session',
    body: null,
    response: null,
  },
  setBalance: {
    method: 'PUT',
    path: '/api/accounts/:id/balances/:date',
    access: 'session',
    body: balanceSchema.pick({ amount: true }),
    response: balanceSchema,
  },
  /** Refused with 409 for an account's only balance. */
  deleteBalance: {
    method: 'DELETE',
    path: '/api/accounts/:id/balances/:date',
    access: 'session',
    body: null,
    response: null,
  },
  createCategory: {
    method: 'POST',
    path: '/api/categories',
    access: 'session',
    body: categorySchema.omit({ id: true }),
    response: categorySchema,
  },
  updateCategory: {
    method: 'PUT',
    path: '/api/categories/:id',
    access: 'session',
    body: categorySchema.pick({ name: true, icon: true, color: true }),
    response: categorySchema,
  },
  /** Its planned items stay, without a category. */
  deleteCategory: {
    method: 'DELETE',
    path: '/api/categories/:id',
    access: 'session',
    body: null,
    response: null,
  },

  /**
   * Refused with 400 unless the accounts exist, the category exists and has the item's kind, and
   * `toAmount` is there exactly when the two accounts have different currencies.
   */
  createPlannedItem: {
    method: 'POST',
    path: '/api/planned-items',
    access: 'session',
    body: plannedItemInputSchema,
    response: plannedItemSchema,
  },
  updatePlannedItem: {
    method: 'PUT',
    path: '/api/planned-items/:id',
    access: 'session',
    body: plannedItemInputSchema,
    response: plannedItemSchema,
  },
  deletePlannedItem: {
    method: 'DELETE',
    path: '/api/planned-items/:id',
    access: 'session',
    body: null,
    response: null,
  },
  exportData: {
    method: 'GET',
    path: '/api/export',
    access: 'session',
    body: null,
    response: exportSchema,
  },
} as const satisfies Record<string, Route>

export type RouteName = keyof typeof routes

type Output<Schema> = Schema extends z.ZodType ? z.infer<Schema> : undefined
export type RouteBody<Name extends RouteName> = Output<(typeof routes)[Name]['body']>
export type RouteResponse<Name extends RouteName> = Output<(typeof routes)[Name]['response']>

export const paramSchemas = {
  id: idSchema,
  date: isoDateSchema,
  passkeyId: z.base64url().min(1).max(1400),
}

export const errorStatus = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  internal: 500,
} as const

export const errorSchema = z.strictObject({
  error: z.enum(Object.keys(errorStatus) as [ErrorCode, ...ErrorCode[]]),
  /** Only for `invalid`: a message for each wrong field, by its path, for example `repeat.every`. */
  fields: z.record(z.string(), z.string()).optional(),
})
export type ErrorCode = keyof typeof errorStatus
export type ApiError = z.infer<typeof errorSchema>

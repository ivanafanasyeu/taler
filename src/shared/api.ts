// Every route of the server. The server, the web app and the tests all read this list.
import { z } from 'zod'
import {
  accountSchema,
  balanceSchema,
  financesSchema,
  idSchema,
  isoDateSchema,
  plannedItemInputSchema,
  plannedItemSchema,
} from './model.ts'

interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: `/api/${string}`
  /** `public` works without a session. Everything else is refused with 401. */
  access: 'public' | 'session'
  /** Null when the request has no body. */
  body: z.ZodType | null
  /** Null when the answer is 204 with no body. */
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
  /** An account always starts with a balance, so the forecast always has a starting point. */
  balance: balanceSchema.omit({ accountId: true }),
})

export const exportSchema = financesSchema.extend({
  version: z.literal(1),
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

  // Login
  /** `setup` until the first passkey exists, then `out` or `in`. */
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
  /** Saves the first passkey and starts a session. Refused with 409 once a passkey exists. */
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
  /** Ends every session, including this one. */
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

  // Finances
  /** Refreshes the rates first when they are more than 7 days old. */
  getFinances: {
    method: 'GET',
    path: '/api/finances',
    access: 'session',
    body: null,
    response: financesSchema,
  },
  createAccount: {
    method: 'POST',
    path: '/api/accounts',
    access: 'session',
    body: accountInputSchema,
    response: accountSchema,
  },
  /** The currency is fixed, because changing it would change what old balances mean. */
  updateAccount: {
    method: 'PUT',
    path: '/api/accounts/:id',
    access: 'session',
    body: accountSchema.pick({ name: true, archived: true }),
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
  /** Adds the balance for that day, or replaces it. */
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

/** Checks for the `:name` parts of a path. Passkey ids are not UUIDs, so they have their own. */
export const paramSchemas = {
  id: idSchema,
  date: isoDateSchema,
  passkeyId: z.base64url().min(1).max(1400),
}

/** The status each error is sent with. */
export const errorStatus = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  internal: 500,
} as const

/** The body of every answer that is not 2xx. It never holds stored data or details of a crash. */
export const errorSchema = z.strictObject({
  error: z.enum(Object.keys(errorStatus) as [ErrorCode, ...ErrorCode[]]),
  /** Only for `invalid`: a message for each wrong field, by its path, for example `repeat.every`. */
  fields: z.record(z.string(), z.string()).optional(),
})
export type ErrorCode = keyof typeof errorStatus
export type ApiError = z.infer<typeof errorSchema>

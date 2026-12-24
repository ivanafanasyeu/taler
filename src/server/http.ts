import type { Context } from 'hono'
import type { z } from 'zod'
import type { Database } from './db/database.ts'
import { paramSchemas, type ApiError, type ErrorCode } from '../shared/api.ts'

export interface AppConfig {
  db: Database
  origin: string
  setupCodeHash: string | undefined
  fetch: typeof fetch
}

export class Refusal extends Error {
  readonly code: ErrorCode
  readonly fields: ApiError['fields']

  constructor(code: ErrorCode, fields?: ApiError['fields']) {
    super(code)
    this.name = 'Refusal'
    this.code = code
    this.fields = fields
  }
}

export async function readBody<Schema extends z.ZodType>(c: Context, schema: Schema) {
  const body: unknown = await c.req.json().catch(() => undefined)
  const result = schema.safeParse(body)
  if (result.success) return result.data
  throw new Refusal(
    'invalid',
    Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message])),
  )
}

export function readParam(c: Context, name: keyof typeof paramSchemas) {
  const result = paramSchemas[name].safeParse(c.req.param(name))
  if (!result.success) throw new Refusal('not_found')
  return result.data
}

type SecurityEvent =
  | 'login'
  | 'login_failed'
  | 'setup'
  | 'setup_failed'
  | 'passkey_added'
  | 'passkey_deleted'
  | 'session_ended'
  | 'all_sessions_ended'
  | 'rate_limited'

export const logEvent = (event: SecurityEvent) => console.info(`security: ${event}`)

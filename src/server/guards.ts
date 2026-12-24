import { lt, sql } from 'drizzle-orm'
import { createMiddleware } from 'hono/factory'
import { routes } from '../shared/api.ts'
import { sha256 } from './crypto.ts'
import type { Database } from './db/database.ts'
import { rateLimits } from './db/schema.ts'
import { logEvent, Refusal } from './http.ts'
import { hasSession } from './session.ts'

const publicRoutes = new Set(
  Object.values(routes)
    .filter((route) => route.access === 'public')
    .map((route) => `${route.method} ${route.path}`),
)

export const requireOwnOrigin = (origin: string) =>
  createMiddleware(async (c, next) => {
    const reads = c.req.method === 'GET' || c.req.method === 'HEAD'
    if (!reads && c.req.header('Origin') !== origin) throw new Refusal('forbidden')
    await next()
  })

export const requireSession = (db: Database) =>
  createMiddleware(async (c, next) => {
    const isPublic = publicRoutes.has(`${c.req.method} ${c.req.path}`)
    if (!isPublic && !(await hasSession(c, db))) throw new Refusal('unauthorized')
    await next()
  })

const WINDOW = 10 * 60 * 1000
export const MAX_ATTEMPTS = 30

export const limitAttempts = (db: Database) =>
  createMiddleware(async (c, next) => {
    // Vercel sets this header itself and drops one sent by the visitor.
    const key = sha256(c.req.header('x-real-ip') ?? 'local')
    const now = Date.now()
    await db.delete(rateLimits).where(lt(rateLimits.resetsAt, new Date(now)))
    const attempts = await db
      .insert(rateLimits)
      .values({ key, count: 1, resetsAt: new Date(now + WINDOW) })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning()
      .get()
    if (attempts.count > MAX_ATTEMPTS) {
      logEvent('rate_limited')
      throw new Refusal('rate_limited')
    }
    await next()
  })

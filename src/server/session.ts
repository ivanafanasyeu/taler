import { and, eq, gt, lt } from 'drizzle-orm'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { randomToken, sha256 } from './crypto.ts'
import type { Database } from './db/database.ts'
import { sessions } from './db/schema.ts'

const DAY = 24 * 60 * 60 * 1000
const LIFETIME = 90 * DAY
const COOKIE = 'session'

const sendCookie = (c: Context, token: string) =>
  setCookie(c, COOKIE, token, {
    prefix: 'host',
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: LIFETIME / 1000,
  })

const readToken = (c: Context) => getCookie(c, COOKIE, 'host')

export function newSession() {
  const token = randomToken()
  const row = { tokenHash: sha256(token), expiresAt: new Date(Date.now() + LIFETIME) }
  return { row, send: (c: Context) => sendCookie(c, token) }
}

export const isCurrentSession = (c: Context) =>
  and(eq(sessions.tokenHash, sha256(readToken(c) ?? '')), gt(sessions.expiresAt, new Date()))

export async function hasSession(c: Context, db: Database) {
  const token = readToken(c)
  if (!token) return false

  const isThisOne = eq(sessions.tokenHash, sha256(token))
  const now = Date.now()
  const session = await db
    .select()
    .from(sessions)
    .where(and(isThisOne, gt(sessions.expiresAt, new Date(now))))
    .get()
  if (!session) return false

  // At most one renewal a day, so that ordinary requests do not write to the database.
  if (session.expiresAt.getTime() < now + LIFETIME - DAY) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(now + LIFETIME) })
      .where(isThisOne)
    sendCookie(c, token)
  }
  return true
}

export async function endSession(c: Context, db: Database) {
  const token = readToken(c)
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)))
  forgetSession(c)
}

export const forgetSession = (c: Context) =>
  deleteCookie(c, COOKIE, { prefix: 'host', path: '/', secure: true })

export const deleteExpiredSessions = (db: Database) =>
  db.delete(sessions).where(lt(sessions.expiresAt, new Date()))

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { and, eq, getTableColumns, gt, lt, sql, type SQL } from 'drizzle-orm'
import type { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { Hono } from 'hono'
import { paramSchemas, routes, type RouteBody, type RouteResponse } from '../shared/api.ts'
import { sameHash, sha256 } from './crypto.ts'
import { loginChallenges, passkeys, sessions, usedSetupCodes } from './db/schema.ts'
import { limitAttempts } from './guards.ts'
import { logEvent, readBody, Refusal, type AppConfig } from './http.ts'
import {
  deleteExpiredSessions,
  endSession,
  forgetSession,
  hasSession,
  isCurrentSession,
  newSession,
} from './session.ts'

const CHALLENGE_LIFETIME = 5 * 60 * 1000

type Purpose = (typeof loginChallenges.$inferSelect)['purpose']
type PasskeyRow = typeof passkeys.$inferSelect

function asColumns<Table extends SQLiteTable>(table: Table, row: Table['$inferSelect']) {
  const values = Object.entries(getTableColumns(table)).map(([name, column]) => [
    name,
    sql`${sql.param(row[name], column)}`.as(column.name),
  ])
  return Object.fromEntries(values) as { [Name in keyof Table['$inferSelect']]: SQL.Aliased }
}

export function loginRoutes({ db, origin, setupCodeHash }: AppConfig) {
  const app = new Hono()
  const rpID = new URL(origin).hostname

  for (const route of [routes.setupOptions, routes.setup, routes.loginOptions, routes.login]) {
    app.on(route.method, route.path, limitAttempts(db))
  }

  async function saveChallenge(challenge: string, purpose: Purpose) {
    const now = Date.now()
    await db.delete(loginChallenges).where(lt(loginChallenges.expiresAt, new Date(now)))
    await db
      .insert(loginChallenges)
      .values({ challenge, purpose, expiresAt: new Date(now + CHALLENGE_LIFETIME) })
  }

  const takeChallenge = (purpose: Purpose) => async (challenge: string) => {
    const used = await db
      .delete(loginChallenges)
      .where(
        and(
          eq(loginChallenges.challenge, challenge),
          eq(loginChallenges.purpose, purpose),
          gt(loginChallenges.expiresAt, new Date()),
        ),
      )
      .returning()
    return used.length === 1
  }

  async function isSetupOpen() {
    if (!setupCodeHash) return false
    const used = await db.$count(usedSetupCodes, eq(usedSetupCodes.codeHash, setupCodeHash))
    return used === 0
  }

  async function checkSetupCode(code: string) {
    if (!setupCodeHash || !sameHash(sha256(code), setupCodeHash)) {
      logEvent('setup_failed')
      throw new Refusal('forbidden')
    }
    if (!(await isSetupOpen())) throw new Refusal('conflict')
    return setupCodeHash
  }

  async function registrationOptions(purpose: Purpose, existing: PasskeyRow[]) {
    const options = await generateRegistrationOptions({
      rpName: 'taler',
      rpID,
      userName: 'taler',
      userID: new TextEncoder().encode('taler-owner'),
      excludeCredentials: existing.map(({ id, transports }) => ({ id, transports })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })
    await saveChallenge(options.challenge, purpose)
    return { ...options }
  }

  async function readNewPasskey(
    response: RouteBody<'addPasskey'>['passkey'],
    purpose: Purpose,
  ): Promise<PasskeyRow | null> {
    const result = await verifyRegistrationResponse({
      response: response as unknown as RegistrationResponseJSON,
      expectedChallenge: takeChallenge(purpose),
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    }).catch(() => null)
    if (!result?.verified) return null
    const { id, publicKey, counter, transports } = result.registrationInfo.credential
    return {
      id,
      publicKey: Buffer.from(publicKey),
      counter,
      transports: transports ?? [],
      createdAt: new Date(),
      lastUsedAt: null,
    }
  }

  app.get(routes.getSession.path, async (c) => {
    const state = (await isSetupOpen()) ? 'setup' : (await hasSession(c, db)) ? 'in' : 'out'
    return c.json({ state } satisfies RouteResponse<'getSession'>)
  })

  app.post(routes.setupOptions.path, async (c) => {
    const { setupCode } = await readBody(c, routes.setupOptions.body)
    await checkSetupCode(setupCode)
    return c.json(await registrationOptions('setup', []))
  })

  app.post(routes.setup.path, async (c) => {
    const body = await readBody(c, routes.setup.body)
    const codeHash = await checkSetupCode(body.setupCode)
    const passkey = await readNewPasskey(body.passkey, 'setup')
    if (!passkey) {
      logEvent('setup_failed')
      throw new Refusal('forbidden')
    }

    const session = newSession()
    try {
      // One transaction. A code that was used meanwhile breaks the first insert and stops the rest.
      await db.batch([
        db.insert(usedSetupCodes).values({ codeHash }),
        db.delete(passkeys),
        db.delete(sessions),
        db.insert(passkeys).values(passkey),
        db.insert(sessions).values(session.row),
      ])
    } catch (error) {
      if (await isSetupOpen()) throw error
      throw new Refusal('conflict')
    }
    session.send(c)
    logEvent('setup')
    return c.body(null, 204)
  })

  app.post(routes.loginOptions.path, async (c) => {
    const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' })
    await saveChallenge(options.challenge, 'login')
    return c.json({ ...options })
  })

  app.post(routes.login.path, async (c) => {
    const { passkey: response } = await readBody(c, routes.login.body)
    const passkey = await db.select().from(passkeys).where(eq(passkeys.id, response.id)).get()
    const result =
      passkey &&
      (await verifyAuthenticationResponse({
        response: response as unknown as AuthenticationResponseJSON,
        expectedChallenge: takeChallenge('login'),
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: { ...passkey, publicKey: new Uint8Array(passkey.publicKey) },
        requireUserVerification: true,
      }).catch(() => null))
    if (!result?.verified) {
      logEvent('login_failed')
      throw new Refusal('unauthorized')
    }

    const session = newSession()
    // The passkey may have been deleted since it was read, so the write checks again.
    const [, started] = await db.batch([
      db
        .update(passkeys)
        .set({ counter: result.authenticationInfo.newCounter, lastUsedAt: new Date() })
        .where(eq(passkeys.id, response.id)),
      db
        .insert(sessions)
        .select(
          db
            .select(asColumns(sessions, session.row))
            .from(passkeys)
            .where(eq(passkeys.id, response.id)),
        )
        .returning(),
    ])
    if (started.length === 0) {
      logEvent('login_failed')
      throw new Refusal('unauthorized')
    }
    await deleteExpiredSessions(db)
    session.send(c)
    logEvent('login')
    return c.body(null, 204)
  })

  app.delete(routes.logout.path, async (c) => {
    await endSession(c, db)
    logEvent('session_ended')
    return c.body(null, 204)
  })

  app.delete(routes.logoutEverywhere.path, async (c) => {
    await db.delete(sessions)
    forgetSession(c)
    logEvent('all_sessions_ended')
    return c.body(null, 204)
  })

  const describePasskey = (row: PasskeyRow) => ({
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  })

  app.get(routes.listPasskeys.path, async (c) => {
    const rows = await db.select().from(passkeys).orderBy(passkeys.createdAt)
    return c.json(rows.map(describePasskey) satisfies RouteResponse<'listPasskeys'>)
  })

  app.post(routes.addPasskeyOptions.path, async (c) =>
    c.json(await registrationOptions('add', await db.select().from(passkeys))),
  )

  app.post(routes.addPasskey.path, async (c) => {
    const body = await readBody(c, routes.addPasskey.body)
    const passkey = await readNewPasskey(body.passkey, 'add')
    if (!passkey) throw new Refusal('invalid')
    // The session may have ended since the request began, so the write checks again.
    const added = await db
      .insert(passkeys)
      .select(db.select(asColumns(passkeys, passkey)).from(sessions).where(isCurrentSession(c)))
      .onConflictDoNothing()
      .returning()
    if (added.length === 0) {
      throw new Refusal((await hasSession(c, db)) ? 'conflict' : 'unauthorized')
    }
    logEvent('passkey_added')
    return c.json(describePasskey(passkey) satisfies RouteResponse<'addPasskey'>)
  })

  app.delete(routes.deletePasskey.path, async (c) => {
    const id = paramSchemas.passkeyId.safeParse(c.req.param('passkeyId'))
    if (!id.success) throw new Refusal('not_found')
    const isThisOne = eq(passkeys.id, id.data)
    const deleted = await db
      .delete(passkeys)
      .where(and(isThisOne, sql`(select count(*) from ${passkeys}) > 1`))
      .returning()
    if (deleted.length === 0) {
      throw new Refusal((await db.$count(passkeys, isThisOne)) > 0 ? 'conflict' : 'not_found')
    }
    logEvent('passkey_deleted')
    return c.body(null, 204)
  })

  return app
}

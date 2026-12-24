import type { InStatement, ResultSet } from '@libsql/client'
import { sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest'
import { loginChallenges, passkeys, sessions, usedSetupCodes } from './db/schema.ts'
import { MAX_ATTEMPTS } from './guards.ts'
import { Browser, createTestApp, setupCode, SoftPasskey } from './testing.ts'

const DAY = 24 * 60 * 60 * 1000
const start = new Date('2027-01-01T12:00:00Z')

let server: Awaited<ReturnType<typeof createTestApp>>
let browser: Browser
let passkey: SoftPasskey
let log: MockInstance<typeof console.info>

const events = () => log.mock.calls.map(([line]) => String(line))

function afterChallengeIsUsed(action: () => PromiseLike<unknown>) {
  const client = server.db.$client
  const execute = client.execute.bind(client) as (statement: InStatement) => Promise<ResultSet>
  let waiting = true
  vi.spyOn(client, 'execute').mockImplementation(async (statement: unknown) => {
    const result = await execute(statement as InStatement)
    if (waiting && JSON.stringify(statement).includes('delete from \\"login_challenges')) {
      waiting = false
      await action()
    }
    return result
  })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: start })
  log = vi.spyOn(console, 'info').mockImplementation(() => {})
  server = await createTestApp()
  browser = new Browser(server.app)
  passkey = new SoftPasskey()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('setup', () => {
  test('saves the first passkey and logs in', async () => {
    expect(await browser.state()).toBe('setup')
    expect((await browser.setup(passkey)).status).toBe(204)
    expect(await browser.state()).toBe('in')
    expect(events()).toEqual(['security: setup'])
  })

  test('needs the right code', async () => {
    const response = await browser.send('POST', '/api/setup/options', { setupCode: 'wrong' })
    expect(response.status).toBe(403)
    const challenge = await browser.challenge('/api/setup/options', { setupCode })
    const body = { setupCode: 'wrong', passkey: passkey.create(challenge) }
    expect((await browser.send('POST', '/api/setup', body)).status).toBe(403)
    expect(await server.db.$count(passkeys)).toBe(0)
    expect(events()).toEqual(['security: setup_failed', 'security: setup_failed'])
  })

  test.each([
    ['another address', { origin: 'https://evil.example' }],
    ['another site id', { rpID: 'evil.example' }],
    ['an unverified user', { userVerified: false }],
  ])('refuses %s', async (_, changes) => {
    expect((await browser.setup(passkey, setupCode, changes)).status).toBe(403)
    expect(await server.db.$count(passkeys)).toBe(0)
    expect(await browser.state()).toBe('setup')
  })

  test('refuses a challenge that is made up or meant for logging in', async () => {
    for (const challenge of ['bWFkZS11cA', await browser.challenge('/api/login/options')]) {
      const body = { setupCode, passkey: passkey.create(challenge) }
      expect((await browser.send('POST', '/api/setup', body)).status).toBe(403)
    }
  })

  test('a crash halfway does not use up the code', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await server.db.run(
      sql`create trigger crash before insert on passkeys begin select raise(abort, 'crash'); end`,
    )
    expect((await browser.setup(passkey)).status).toBe(500)
    expect(await browser.state()).toBe('setup')
    await server.db.run(sql`drop trigger crash`)
    expect((await browser.setup(passkey)).status).toBe(204)
  })

  test('is closed when the server has no code', async () => {
    browser.app = server.withCode(undefined)
    expect(await browser.state()).toBe('out')
    expect((await browser.send('POST', '/api/setup/options', { setupCode })).status).toBe(403)
  })

  test('accepts each code once', async () => {
    await browser.setup(passkey)
    const stranger = new Browser(server.app)
    expect(await stranger.state()).toBe('out')
    expect((await stranger.send('POST', '/api/setup/options', { setupCode })).status).toBe(409)
    expect(await server.db.$count(passkeys)).toBe(1)
  })

  test('lets only one of two simultaneous attempts in', async () => {
    const other = new Browser(server.app)
    const results = await Promise.all([browser.setup(passkey), other.setup(new SoftPasskey())])
    expect(results.map((r) => r.status).toSorted((a, b) => a - b)).toEqual([204, 409])
    expect(await server.db.$count(passkeys)).toBe(1)
    expect(await server.db.$count(sessions)).toBe(1)
  })

  test('a new code replaces old passkeys and sessions', async () => {
    await browser.setup(passkey)
    const app = server.withCode('a-new-code')
    const recovered = new Browser(app)
    expect(await recovered.state()).toBe('setup')
    const newPasskey = new SoftPasskey()
    expect((await recovered.setup(newPasskey, 'a-new-code')).status).toBe(204)

    browser.app = app
    expect(await browser.state()).toBe('out')
    expect((await browser.login(passkey)).status).toBe(401)
    expect((await browser.login(newPasskey)).status).toBe(204)
    expect(await server.db.$count(usedSetupCodes)).toBe(2)
  })
})

describe('login', () => {
  beforeEach(async () => {
    await browser.setup(passkey)
    browser = new Browser(server.app)
    log.mockClear()
  })

  test('works with the passkey', async () => {
    expect(await browser.state()).toBe('out')
    expect((await browser.login(passkey)).status).toBe(204)
    expect(await browser.state()).toBe('in')
    expect(events()).toEqual(['security: login'])
  })

  test.each([
    ['an unknown passkey', () => browser.login(new SoftPasskey())],
    ['another address', () => browser.login(passkey, { origin: 'https://evil.example' })],
    ['another site id', () => browser.login(passkey, { rpID: 'evil.example' })],
    ['an unverified user', () => browser.login(passkey, { userVerified: false })],
    [
      'a changed signature',
      async () => {
        const answer = passkey.get(await browser.challenge('/api/login/options'))
        const other = new SoftPasskey().get('x')
        const response = {
          ...answer.response,
          signature: (other.response as { signature: string }).signature,
        }
        return browser.send('POST', '/api/login', { passkey: { ...answer, response } })
      },
    ],
    [
      'a made-up challenge',
      () => browser.send('POST', '/api/login', { passkey: passkey.get('bWFkZS11cA') }),
    ],
    [
      'nothing inside the passkey',
      () =>
        browser.send('POST', '/api/login', {
          passkey: { id: passkey.id.toString('base64url'), type: 'public-key' },
        }),
    ],
  ])('refuses %s', async (_, attempt) => {
    expect((await attempt()).status).toBe(401)
    expect(await browser.state()).toBe('out')
    expect(events()).toEqual(['security: login_failed'])
  })

  test('accepts each challenge once', async () => {
    const challenge = await browser.challenge('/api/login/options')
    const answer = () => ({ passkey: passkey.get(challenge) })
    expect((await browser.send('POST', '/api/login', answer())).status).toBe(204)
    expect((await browser.send('POST', '/api/login', answer())).status).toBe(401)
  })

  test('a failed attempt uses up its challenge', async () => {
    const challenge = await browser.challenge('/api/login/options')
    const bad = passkey.get(challenge, { userVerified: false })
    expect((await browser.send('POST', '/api/login', { passkey: bad })).status).toBe(401)
    const good = passkey.get(challenge)
    expect((await browser.send('POST', '/api/login', { passkey: good })).status).toBe(401)
  })

  test('refuses a challenge after 5 minutes', async () => {
    const answer = passkey.get(await browser.challenge('/api/login/options'))
    vi.setSystemTime(start.getTime() + 5 * 60 * 1000 + 1)
    expect((await browser.send('POST', '/api/login', { passkey: answer })).status).toBe(401)
  })

  test('refuses a challenge made for something else', async () => {
    await browser.login(passkey)
    const answer = passkey.get(await browser.challenge('/api/passkeys/options'))
    expect((await browser.send('POST', '/api/login', { passkey: answer })).status).toBe(401)
  })

  test('refuses a copied passkey whose counter went back', async () => {
    await browser.login(passkey)
    passkey.counter = 0
    expect((await browser.login(passkey)).status).toBe(401)
  })

  test('stops when the passkey is deleted meanwhile', async () => {
    const answer = passkey.get(await browser.challenge('/api/login/options'))
    afterChallengeIsUsed(() => server.db.delete(passkeys))
    expect((await browser.send('POST', '/api/login', { passkey: answer })).status).toBe(401)
    expect(browser.cookie).toBe('')
    expect(await browser.state()).toBe('out')
  })

  test.each(['/api/setup/options', '/api/setup', '/api/login/options', '/api/login'])(
    '%s is rate limited',
    async (path) => {
      browser.ip = '192.0.2.4'
      for (let i = 0; i < MAX_ATTEMPTS; i++) await browser.send('POST', '/api/login/options')
      expect((await browser.send('POST', path)).status).toBe(429)
      expect(events()).toContain('security: rate_limited')
    },
  )

  test('is rate limited for each visitor', async () => {
    browser.ip = '192.0.2.3'
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect((await browser.send('POST', '/api/login/options')).status).toBe(200)
    }
    expect((await browser.send('POST', '/api/login/options')).status).toBe(429)
    expect((await browser.send('POST', '/api/setup/options', { setupCode })).status).toBe(429)

    const other = new Browser(server.app)
    other.ip = '192.0.2.2'
    expect((await other.login(passkey)).status).toBe(204)

    vi.setSystemTime(start.getTime() + 10 * 60 * 1000 + 1)
    expect((await browser.login(passkey)).status).toBe(204)
  })
})

describe('sessions', () => {
  beforeEach(async () => {
    await browser.setup(passkey)
  })

  test('the cookie is protected and lasts 90 days', () => {
    const [value, ...attributes] = browser.setCookie.split('; ')
    expect(value).toMatch(/^__Host-session=[\w-]{43}$/)
    expect(attributes.toSorted()).toEqual(
      ['HttpOnly', `Max-Age=${90 * 24 * 60 * 60}`, 'Path=/', 'SameSite=Lax', 'Secure'].toSorted(),
    )
  })

  test('secrets are stored only as hashes', async () => {
    const stored = JSON.stringify([
      await server.db.select().from(sessions),
      await server.db.select().from(usedSetupCodes),
    ])
    expect(stored).not.toContain(browser.cookie.split('=')[1])
    expect(stored).not.toContain(setupCode)
  })

  test('end after 90 days without use', async () => {
    vi.setSystemTime(start.getTime() + 90 * DAY + 1)
    expect(await browser.state()).toBe('out')
    expect((await browser.send('GET', '/api/passkeys')).status).toBe(401)
  })

  test('are renewed by use', async () => {
    for (const day of [80, 160, 240]) {
      vi.setSystemTime(start.getTime() + day * DAY)
      browser.setCookie = ''
      expect(await browser.state()).toBe('in')
      expect(browser.setCookie).toContain(`Max-Age=${90 * 24 * 60 * 60}`)
    }
  })

  test('logging out ends only this one', async () => {
    const other = new Browser(server.app)
    await other.login(passkey)
    const { cookie } = browser
    expect((await browser.send('DELETE', '/api/session')).status).toBe(204)
    expect(browser.cookie).toBe('')
    browser.cookie = cookie
    expect(await browser.state()).toBe('out')
    expect(await other.state()).toBe('in')
    expect(events()).toContain('security: session_ended')
  })

  test('can all be ended at once', async () => {
    const other = new Browser(server.app)
    await other.login(passkey)
    expect((await browser.send('DELETE', '/api/sessions')).status).toBe(204)
    expect(await other.state()).toBe('out')
    expect(await server.db.$count(sessions)).toBe(0)
    expect(events()).toContain('security: all_sessions_ended')
  })
})

describe('more passkeys', () => {
  beforeEach(async () => {
    await browser.setup(passkey)
  })

  test('a second one can be added and used', async () => {
    const backup = new SoftPasskey()
    const added = await browser.addPasskey(backup)
    expect(added.status).toBe(200)
    expect(await added.json()).toEqual({
      id: backup.id.toString('base64url'),
      createdAt: start.toISOString(),
      lastUsedAt: null,
    })
    expect(events()).toContain('security: passkey_added')
    expect((await new Browser(server.app).login(backup)).status).toBe(204)
    const list = (await (await browser.send('GET', '/api/passkeys')).json()) as unknown[]
    expect(list).toHaveLength(2)
  })

  test('the same one cannot be added twice', async () => {
    expect((await browser.addPasskey(passkey)).status).toBe(409)
  })

  test('none is added when the session ends meanwhile', async () => {
    const challenge = await browser.challenge('/api/passkeys/options')
    const body = { passkey: new SoftPasskey().create(challenge) }
    const ownersNewSession = { tokenHash: 'x', expiresAt: new Date(start.getTime() + DAY) }
    afterChallengeIsUsed(() =>
      server.db.batch([
        server.db.delete(sessions),
        server.db.insert(sessions).values(ownersNewSession),
      ]),
    )
    expect((await browser.send('POST', '/api/passkeys', body)).status).toBe(401)
    expect(await server.db.$count(passkeys)).toBe(1)
  })

  test('a challenge for logging in cannot add one', async () => {
    const challenge = await browser.challenge('/api/login/options')
    const body = { passkey: new SoftPasskey().create(challenge) }
    expect((await browser.send('POST', '/api/passkeys', body)).status).toBe(400)
  })

  test('one can be deleted, but not the last', async () => {
    const backup = new SoftPasskey()
    await browser.addPasskey(backup)
    const path = (key: SoftPasskey) => `/api/passkeys/${key.id.toString('base64url')}`
    expect((await browser.send('DELETE', path(passkey))).status).toBe(204)
    expect((await browser.send('DELETE', path(passkey))).status).toBe(404)
    expect((await browser.send('DELETE', path(backup))).status).toBe(409)
    expect((await new Browser(server.app).login(passkey)).status).toBe(401)
    expect(events()).toContain('security: passkey_deleted')
  })
})

test('old challenges are cleaned up', async () => {
  await browser.challenge('/api/login/options')
  vi.setSystemTime(start.getTime() + DAY)
  await browser.challenge('/api/login/options')
  expect(await server.db.$count(loginChallenges)).toBe(1)
})

test('the log never holds a code, a token or a passkey', async () => {
  await browser.setup(passkey)
  await browser.login(new SoftPasskey())
  const text = events().join()
  for (const secret of [
    setupCode,
    browser.cookie.split('=')[1],
    passkey.id.toString('base64url'),
  ]) {
    expect(text).not.toContain(secret)
  }
})

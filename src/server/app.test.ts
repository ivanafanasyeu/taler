import { spawnSync } from 'node:child_process'
import { inspect } from 'node:util'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { routes } from '../shared/api.ts'
import { hostedDatabaseSchema, hostedEnvSchema } from './env.ts'
import { Browser, createTestApp, SoftPasskey } from './testing.ts'

let server: Awaited<ReturnType<typeof createTestApp>>
let browser: Browser

beforeEach(async () => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
  server = await createTestApp()
  browser = new Browser(server.app)
})
afterEach(() => vi.restoreAllMocks())

test('health answers when the database does', async () => {
  const response = await browser.send('GET', '/api/health')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
  expect(response.headers.get('cache-control')).toBe('no-store')
})

test('a crash reveals nothing in the answer or the log', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(server.db.$client, 'execute').mockRejectedValue(new Error('select secret from vault'))
  const response = await browser.send('GET', '/api/health')
  expect(response.status).toBe(500)
  expect(await response.text()).toBe('{"error":"internal"}')
  expect(response.headers.get('cache-control')).toBe('no-store')
  const logged = log.mock.calls.flat().map((part) => inspect(part))
  expect(logged).not.toHaveLength(0)
  expect(logged.join()).not.toContain('secret')
})

test('a request is refused when the session check crashes', async () => {
  await browser.setup(new SoftPasskey())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  for (const method of ['execute', 'batch'] as const) {
    vi.spyOn(server.db.$client, method).mockRejectedValue(new Error('down'))
  }
  expect((await browser.send('GET', '/api/passkeys')).status).toBe(500)
})

const closed = Object.values(routes).filter((route) => route.access === 'session')

test.each(closed.map(({ method, path }) => ({ method, path })))(
  '$method $path needs a session',
  async ({ method, path }) => {
    const real = path.replace(/:\w+/g, 'x')
    for (const cookie of ['', '__Host-session=made-up']) {
      browser.cookie = cookie
      const response = await browser.send(method, real)
      expect(response.status).toBe(401)
      expect(await response.json()).toEqual({ error: 'unauthorized' })
      expect(response.headers.get('cache-control')).toBe('no-store')
    }
  },
)

test.each(['/api/nothing', '/api/health/', '/api//health', '/API/health', '/api/session/../x'])(
  '%s needs a session, because it is not on the public list',
  async (path) => expect((await browser.send('GET', path)).status).toBe(401),
)

test('an unknown route is not found once logged in', async () => {
  await browser.setup(new SoftPasskey())
  const response = await browser.send('GET', '/api/nothing')
  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'not_found' })
})

test('changes must come from the app itself', async () => {
  await browser.setup(new SoftPasskey())
  for (const origin of [
    null,
    'null',
    'https://evil.example',
    'https://taler.example.evil.example',
  ]) {
    browser.origin = origin
    expect((await browser.send('DELETE', '/api/sessions')).status).toBe(403)
    expect((await browser.send('POST', '/api/login/options')).status).toBe(403)
  }
  expect(await browser.state()).toBe('in')
})

test('a wrong or huge body is refused', async () => {
  const wrong = await browser.send('POST', '/api/setup/options', { code: 1 })
  expect(wrong.status).toBe(400)
  expect(await wrong.json()).toMatchObject({
    error: 'invalid',
    fields: { setupCode: expect.any(String) as string },
  })
  const passkey = { id: 'a', type: 'public-key', more: 'x'.repeat(70_000) }
  const huge = await browser.send('POST', '/api/login', { passkey })
  expect(huge.status).toBe(400)
})

test('the hosted database needs an encrypted address and a token', () => {
  const valid = (DATABASE_URL: string, DATABASE_AUTH_TOKEN?: string) =>
    hostedDatabaseSchema.safeParse({ DATABASE_URL, DATABASE_AUTH_TOKEN }).success
  expect(valid('libsql://example.turso.io', 'token')).toBe(true)
  expect(valid('https://example.turso.io', 'token')).toBe(true)
  expect(valid('libsql://example.turso.io')).toBe(false)
  expect(valid('libsql://example.turso.io?tls=0', 'token')).toBe(false)
  expect(valid('http://example.turso.io', 'token')).toBe(false)
  expect(valid('ws://example.turso.io', 'token')).toBe(false)
  expect(valid('file:taler.db', 'token')).toBe(false)
})

test('the app needs its exact address, except in previews', () => {
  const read = (env: Record<string, string>) =>
    hostedEnvSchema.safeParse({
      DATABASE_URL: 'libsql://example.turso.io',
      DATABASE_AUTH_TOKEN: 'token',
      ...env,
    }).data?.APP_ORIGIN
  expect(read({ APP_ORIGIN: 'https://taler.example' })).toBe('https://taler.example')
  expect(read({ APP_ORIGIN: 'https://taler.example/' })).toBeUndefined()
  expect(read({ APP_ORIGIN: 'http://taler.example' })).toBeUndefined()
  expect(read({ VERCEL_ENV: 'production', VERCEL_BRANCH_URL: 'a.example' })).toBeUndefined()
  expect(read({ VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'a.example' })).toBe('https://a.example')
  expect(read({ VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: '', VERCEL_URL: 'b.example' })).toBe(
    'https://b.example',
  )
})

test('nothing starts on Vercel with an unencrypted database address', async () => {
  const env = {
    VERCEL: '1',
    DATABASE_URL: 'http://127.0.0.1:1',
    DATABASE_AUTH_TOKEN: 'token',
    APP_ORIGIN: 'https://taler.example',
  }
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
  await expect(import('../../api/index.ts')).rejects.toThrow('Use a libsql:// or https:// address')
  vi.unstubAllEnvs()

  const migration = spawnSync('node', ['src/server/db/migrate-cli.ts'], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  })
  expect(migration.status).not.toBe(0)
  expect(migration.stderr).toContain('Use a libsql:// or https:// address')
})

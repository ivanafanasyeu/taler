import { createClient } from '@libsql/client'
import { afterEach, expect, test, vi } from 'vitest'
import { createApp } from './app.ts'
import { hostedDatabaseSchema } from './env.ts'

const db = createClient({ url: ':memory:' })
const app = createApp(db)

afterEach(() => vi.restoreAllMocks())

test('health answers when the database does', async () => {
  const response = await app.request('/api/health')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
  expect(response.headers.get('cache-control')).toBe('no-store')
})

test('a crash reveals nothing in the answer or the log', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(db, 'execute').mockRejectedValue(new Error('select secret from vault'))
  const response = await app.request('/api/health')
  expect(response.status).toBe(500)
  expect(await response.text()).toBe('{"error":"internal"}')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(JSON.stringify(log.mock.calls)).not.toContain('secret')
})

test('an unknown route is not found', async () => {
  const response = await app.request('/api/nothing')
  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'not_found' })
  expect(response.headers.get('cache-control')).toBe('no-store')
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

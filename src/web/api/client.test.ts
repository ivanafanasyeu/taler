import { afterEach, expect, test, vi } from 'vitest'
import { call, onSessionEnded } from './client.ts'

const answer = (status: number, body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json(body, { status }))),
  )

afterEach(() => vi.unstubAllGlobals())

test('fills in and escapes path parameters', async () => {
  answer(404, { error: 'not_found' })
  await expect(call('deletePasskey', { params: { passkeyId: 'a/b' } })).rejects.toThrow('not_found')
  expect(fetch).toHaveBeenCalledWith(
    '/api/passkeys/a%2Fb',
    expect.objectContaining({ method: 'DELETE' }),
  )
})

test('refuses an answer that breaks the contract', async () => {
  answer(200, { state: 'something else' })
  await expect(call('getSession')).rejects.toThrow()
})

test('reports an ended session, but not a failed login', async () => {
  const ended = vi.fn()
  onSessionEnded(ended)
  answer(401, { error: 'unauthorized' })
  const passkey = { id: 'a', type: 'public-key' } as const
  await expect(call('login', { body: { passkey } })).rejects.toThrow('unauthorized')
  expect(ended).not.toHaveBeenCalled()
  await expect(call('listPasskeys')).rejects.toThrow('unauthorized')
  expect(ended).toHaveBeenCalledOnce()
})

test('names a lost connection', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  await expect(call('getSession')).rejects.toMatchObject({ code: 'offline' })
})

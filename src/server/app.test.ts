import { expect, test } from 'vitest'
import { app } from './app.ts'

test('the health route answers', async () => {
  const response = await app.request('/api/health')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
})

test('an unknown route is not found', async () => {
  expect((await app.request('/api/nothing')).status).toBe(404)
})

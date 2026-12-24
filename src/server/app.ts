import type { Client } from '@libsql/client'
import { Hono } from 'hono'
import { errorStatus, routes, type ApiError, type RouteResponse } from '../shared/api.ts'

export function createApp(db: Client) {
  const app = new Hono()

  app.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    await next()
  })

  app.notFound((c) => c.json({ error: 'not_found' } satisfies ApiError, errorStatus.not_found))

  // The message can hold SQL or stored data, so only the kind of error is logged.
  app.onError((error, c) => {
    console.error('Request failed:', error.name)
    return c.json({ error: 'internal' } satisfies ApiError, errorStatus.internal)
  })

  app.get(routes.health.path, async (c) => {
    await db.execute('select 1')
    return c.json({ ok: true } satisfies RouteResponse<'health'>)
  })

  return app
}

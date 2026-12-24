import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { errorStatus, routes, type ApiError, type RouteResponse } from '../shared/api.ts'
import { financeRoutes } from './finances.ts'
import { requireOwnOrigin, requireSession } from './guards.ts'
import { Refusal, type AppConfig } from './http.ts'
import { loginRoutes } from './login.ts'

export function createApp(config: AppConfig) {
  const app = new Hono()

  app.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    await next()
  })
  app.use(requireOwnOrigin(config.origin))
  app.use(requireSession(config.db))
  app.use(
    bodyLimit({
      maxSize: 64 * 1024,
      onError: () => {
        throw new Refusal('invalid')
      },
    }),
  )

  app.notFound((c) => c.json({ error: 'not_found' } satisfies ApiError, errorStatus.not_found))

  app.onError((error, c) => {
    if (error instanceof Refusal) {
      const body: ApiError = { error: error.code, ...(error.fields && { fields: error.fields }) }
      return c.json(body, errorStatus[error.code])
    }
    // The message can hold SQL or stored data, so only the kind of error is logged.
    console.error('Request failed:', error.name)
    return c.json({ error: 'internal' } satisfies ApiError, errorStatus.internal)
  })

  app.get(routes.health.path, async (c) => {
    await config.db.run(sql`select 1`)
    return c.json({ ok: true } satisfies RouteResponse<'health'>)
  })
  app.route('/', loginRoutes(config))
  app.route('/', financeRoutes(config))

  return app
}

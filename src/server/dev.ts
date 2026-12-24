import { serve } from '@hono/node-server'
import { createClient } from '@libsql/client'
import { createApp } from './app.ts'
import { openDatabase } from './db/database.ts'
import { migrateDatabase } from './db/migrate.ts'
import { localEnvSchema } from './env.ts'

const env = localEnvSchema.parse(process.env)
const db = openDatabase(createClient({ url: env.DATABASE_URL }))
await migrateDatabase(db)

const app = createApp({ db, origin: env.APP_ORIGIN, setupCodeHash: env.SETUP_CODE_HASH, fetch })
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.API_PORT ?? 8791) })

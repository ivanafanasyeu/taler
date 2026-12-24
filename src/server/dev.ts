import { serve } from '@hono/node-server'
import { createClient } from '@libsql/client'
import { createApp } from './app.ts'
import { localDatabaseSchema } from './env.ts'

const { DATABASE_URL: url } = localDatabaseSchema.parse(process.env)

serve({ fetch: createApp(createClient({ url })).fetch, hostname: '127.0.0.1', port: 8791 })

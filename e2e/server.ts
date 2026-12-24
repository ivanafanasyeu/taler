import { serve } from '@hono/node-server'
import { createClient } from '@libsql/client'
import { createApp } from '../src/server/app.ts'
import { sha256 } from '../src/server/crypto.ts'
import { openDatabase } from '../src/server/db/database.ts'
import { migrateDatabase } from '../src/server/db/migrate.ts'
import { apiPort, origin, setupCode } from './settings.ts'

const db = openDatabase(createClient({ url: 'file::memory:' }))
await migrateDatabase(db)

const app = createApp({
  db,
  origin,
  setupCodeHash: sha256(setupCode),
  fetch: () => Promise.reject(new Error('Tests do not use the network')),
})
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(apiPort) })

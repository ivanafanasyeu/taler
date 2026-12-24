import { createClient } from '@libsql/client/web'
import { createApp } from '../src/server/app.ts'
import { openDatabase } from '../src/server/db/database.ts'
import { hostedEnvSchema } from '../src/server/env.ts'

const env = hostedEnvSchema.parse(process.env)
const client = createClient({ url: env.DATABASE_URL, authToken: env.DATABASE_AUTH_TOKEN })

export default createApp({
  db: openDatabase(client),
  origin: env.APP_ORIGIN,
  setupCodeHash: env.SETUP_CODE_HASH,
  fetch,
})

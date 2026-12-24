import { createClient } from '@libsql/client/web'
import { createApp } from '../src/server/app.ts'
import { hostedDatabaseSchema } from '../src/server/env.ts'

const { DATABASE_URL: url, DATABASE_AUTH_TOKEN: authToken } = hostedDatabaseSchema.parse(
  process.env,
)

export default createApp(createClient({ url, authToken }))

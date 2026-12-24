import { createClient } from '@libsql/client'
import { hostedDatabaseSchema, localDatabaseSchema } from '../env.ts'
import { openDatabase } from './database.ts'
import { migrateDatabase } from './migrate.ts'

const env = process.env.VERCEL
  ? hostedDatabaseSchema.parse(process.env)
  : { ...localDatabaseSchema.parse(process.env), DATABASE_AUTH_TOKEN: undefined }

const client = createClient({ url: env.DATABASE_URL, authToken: env.DATABASE_AUTH_TOKEN })
await migrateDatabase(openDatabase(client))
client.close()
console.info('The database is up to date.')

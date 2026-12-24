import { join } from 'node:path'
import { migrate } from 'drizzle-orm/libsql/migrator'
import type { Database } from './database.ts'

export const migrateDatabase = (db: Database) =>
  migrate(db, { migrationsFolder: join(import.meta.dirname, 'migrations') })

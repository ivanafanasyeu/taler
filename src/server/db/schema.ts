import { blob, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const passkeys = sqliteTable('passkeys', {
  id: text().primaryKey(),
  publicKey: blob({ mode: 'buffer' }).notNull(),
  counter: integer().notNull(),
  transports: text({ mode: 'json' }).$type<string[]>().notNull(),
  createdAt: integer({ mode: 'timestamp_ms' }).notNull(),
  lastUsedAt: integer({ mode: 'timestamp_ms' }),
})

export const sessions = sqliteTable('sessions', {
  tokenHash: text().primaryKey(),
  expiresAt: integer({ mode: 'timestamp_ms' }).notNull(),
})

export const usedSetupCodes = sqliteTable('used_setup_codes', {
  codeHash: text().primaryKey(),
})

export const loginChallenges = sqliteTable('login_challenges', {
  challenge: text().primaryKey(),
  purpose: text({ enum: ['setup', 'login', 'add'] }).notNull(),
  expiresAt: integer({ mode: 'timestamp_ms' }).notNull(),
})

export const rateLimits = sqliteTable('rate_limits', {
  key: text().primaryKey(),
  count: integer().notNull(),
  resetsAt: integer({ mode: 'timestamp_ms' }).notNull(),
})

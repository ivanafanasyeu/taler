import { blob, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Category, Currency, PlannedItem, Rate, Repeat } from '../../shared/model.ts'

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

export const accounts = sqliteTable('accounts', {
  id: text().primaryKey(),
  name: text().notNull(),
  currency: text().$type<Currency>().notNull(),
  inTotal: integer({ mode: 'boolean' }).notNull().default(true),
})

export const balances = sqliteTable(
  'balances',
  {
    accountId: text().notNull(),
    date: text().notNull(),
    amount: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.date] })],
)

export const categories = sqliteTable('categories', {
  id: text().primaryKey(),
  kind: text().$type<Category['kind']>().notNull(),
  name: text().notNull(),
  icon: text().$type<Category['icon']>().notNull(),
  color: text().$type<Category['color']>().notNull(),
})

export const plannedItems = sqliteTable('planned_items', {
  id: text().primaryKey(),
  kind: text().$type<PlannedItem['kind']>().notNull(),
  name: text().notNull(),
  amount: integer().notNull(),
  fromAccountId: text(),
  toAccountId: text(),
  toAmount: integer(),
  categoryId: text(),
  date: text().notNull(),
  repeatUnit: text().$type<Repeat['unit']>(),
  repeatEvery: integer(),
  endDate: text(),
  enabled: integer({ mode: 'boolean' }).notNull(),
})

export const rates = sqliteTable('rates', {
  currency: text().$type<Rate['currency']>().primaryKey(),
  perEuro: real().notNull(),
  date: text().notNull(),
  checkedAt: integer({ mode: 'timestamp_ms' }).notNull(),
})

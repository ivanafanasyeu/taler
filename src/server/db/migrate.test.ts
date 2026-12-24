import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@libsql/client'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase } from './database.ts'
import { migrateDatabase } from './migrate.ts'

let dir: string
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'taler-test-'))))
afterEach(() => rmSync(dir, { recursive: true }))

async function databaseBeforeCategories() {
  const migrationsFolder = join(dir, 'migrations')
  cpSync(join(import.meta.dirname, 'migrations'), migrationsFolder, { recursive: true })
  const journalFile = join(migrationsFolder, 'meta/_journal.json')
  const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as { entries: unknown[] }
  writeFileSync(journalFile, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 3) }))
  const db = openDatabase(createClient({ url: `file:${join(dir, 'test.db')}` }))
  await migrate(db, { migrationsFolder })
  return db
}

test('older planned items move to the currency of their account, and the total counts every account', async () => {
  const db = await databaseBeforeCategories()
  const client = db.$client
  await client.execute(
    `insert into accounts values ('eur', 'A', 'EUR'), ('eur2', 'B', 'EUR'), ('pln', 'C', 'PLN'), ('usd', 'D', 'USD')`,
  )

  // Saved rates: 1 EUR is 4.435 PLN and 1.0686 USD.
  const cases = [
    { was: [1000, 'EUR', 'eur', null], now: ['expense', 1000, null] },
    { was: [100, 'EUR', 'pln', null], now: ['expense', 444, null] }, // 443.5
    { was: [1, 'PLN', 'eur', null], now: ['expense', 1, null] }, // 0.23
    { was: [10_000, 'USD', null, 'eur'], now: ['income', 9358, null] }, // 9358.04
    { was: [10_000, 'PLN', null, 'usd'], now: ['income', 2409, null] }, // 2409.47
    { was: [700, 'PLN', null, 'pln'], now: ['income', 700, null] },
    { was: [300, 'EUR', 'eur', 'eur2'], now: ['transfer', 300, null] },
    { was: [4435, 'PLN', 'eur', 'eur2'], now: ['transfer', 1000, null] },
    { was: [300, 'EUR', 'eur', 'pln'], now: ['transfer', 300, 1331] }, // 1330.5
    { was: [100, 'PLN', 'eur', 'pln'], now: ['transfer', 23, 100] }, // 22.55
    { was: [10_686, 'USD', 'eur', 'pln'], now: ['transfer', 10_000, 44_350] },
    { was: [10_000, 'EUR', 'pln', 'usd'], now: ['transfer', 44_350, 10_686] },
  ] as const
  for (const [index, { was }] of cases.entries()) {
    await client.execute({
      sql: `insert into planned_items values (?, 'Invented', ?, ?, ?, ?, '2027-01-31', 'month', 2, '2027-12-31', ?)`,
      args: [String(index), ...was, index % 2],
    })
  }

  await migrateDatabase(db)
  await migrateDatabase(db)

  const { rows } = await client.execute('select * from planned_items order by cast(id as integer)')
  expect(rows.map((row) => ({ ...row }))).toEqual(
    cases.map(({ was, now }, index) => ({
      id: String(index),
      kind: now[0],
      name: 'Invented',
      amount: now[1],
      from_account_id: was[2],
      to_account_id: was[3],
      to_amount: now[2],
      category_id: null,
      date: '2027-01-31',
      repeat_unit: 'month',
      repeat_every: 2,
      end_date: '2027-12-31',
      enabled: index % 2,
    })),
  )
  const accounts = await client.execute('select in_total from accounts')
  expect(accounts.rows.map((row) => row.in_total)).toEqual([1, 1, 1, 1])
  client.close()
})

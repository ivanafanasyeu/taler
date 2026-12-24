import { randomUUID } from 'node:crypto'
import { and, eq, exists, inArray, notExists, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { routes, type RouteResponse } from '../shared/api.ts'
import type { Finances, Id, PlannedItem, PlannedItemInput } from '../shared/model.ts'
import type { Database } from './db/database.ts'
import { accounts, balances, plannedItems, rates } from './db/schema.ts'
import { readBody, readParam, Refusal, type AppConfig } from './http.ts'
import { refreshRates } from './rates.ts'

type PlannedItemRow = typeof plannedItems.$inferSelect
type RateRow = typeof rates.$inferSelect

const toRow = ({ repeat, ...item }: PlannedItem): PlannedItemRow => ({
  ...item,
  repeatUnit: repeat?.unit ?? null,
  repeatEvery: repeat?.every ?? null,
})

const fromRow = ({ repeatUnit, repeatEvery, ...item }: PlannedItemRow): PlannedItem => ({
  ...item,
  repeat:
    repeatUnit !== null && repeatEvery !== null ? { unit: repeatUnit, every: repeatEvery } : null,
})

const describeRate = ({ currency, perEuro, date }: RateRow) => ({ currency, perEuro, date })

const accountIdsOf = (item: PlannedItemInput) =>
  [item.fromAccountId, item.toAccountId].filter((id) => id !== null)

async function readFinances(db: Database) {
  const [accountRows, balanceRows, itemRows, rateRows] = await db.batch([
    db.select().from(accounts).orderBy(accounts.name, accounts.id),
    db.select().from(balances).orderBy(balances.accountId, balances.date),
    db.select().from(plannedItems).orderBy(plannedItems.date, plannedItems.name, plannedItems.id),
    db.select().from(rates).orderBy(rates.currency),
  ])
  const describe = (currentRates: RateRow[]): Finances => ({
    accounts: accountRows,
    balances: balanceRows,
    plannedItems: itemRows.map(fromRow),
    rates: currentRates.map(describeRate),
  })
  return { rateRows, describe }
}

// The database is not trusted to enforce references between tables. Each change checks them in the
// same statement or transaction, so simultaneous requests cannot leave a broken one.
export function financeRoutes(config: AppConfig) {
  const { db } = config
  const app = new Hono()

  const accountExists = (id: Id) =>
    exists(db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, id)))

  async function missingAccounts(item: PlannedItemInput) {
    const found = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(inArray(accounts.id, accountIdsOf(item)))
    const known = new Set(found.map(({ id }) => id))
    const fields = (['fromAccountId', 'toAccountId'] as const).filter((field) => {
      const id = item[field]
      return id !== null && !known.has(id)
    })
    return new Refusal(
      'invalid',
      Object.fromEntries(fields.map((field) => [field, 'This account does not exist'])),
    )
  }

  app.get(routes.getFinances.path, async (c) => {
    const { rateRows, describe } = await readFinances(db)
    const finances = describe(await refreshRates(config, rateRows))
    return c.json(finances satisfies RouteResponse<'getFinances'>)
  })

  app.get(routes.exportData.path, async (c) => {
    const { rateRows, describe } = await readFinances(db)
    return c.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      ...describe(rateRows),
    } satisfies RouteResponse<'exportData'>)
  })

  app.post(routes.createAccount.path, async (c) => {
    const { balance, ...input } = await readBody(c, routes.createAccount.body)
    const account = { id: randomUUID(), ...input }
    await db.batch([
      db.insert(accounts).values(account),
      db.insert(balances).values({ accountId: account.id, ...balance }),
    ])
    return c.json(account satisfies RouteResponse<'createAccount'>)
  })

  app.put(routes.updateAccount.path, async (c) => {
    const id = readParam(c, 'id')
    const { name } = await readBody(c, routes.updateAccount.body)
    const [account] = await db.update(accounts).set({ name }).where(eq(accounts.id, id)).returning()
    if (!account) throw new Refusal('not_found')
    return c.json(account satisfies RouteResponse<'updateAccount'>)
  })

  app.delete(routes.deleteAccount.path, async (c) => {
    const id = readParam(c, 'id')
    const isThisOne = eq(accounts.id, id)
    const isUnused = notExists(
      db
        .select({ id: plannedItems.id })
        .from(plannedItems)
        .where(or(eq(plannedItems.fromAccountId, id), eq(plannedItems.toAccountId, id))),
    )
    const [, deleted] = await db.batch([
      db.delete(balances).where(and(eq(balances.accountId, id), isUnused)),
      db.delete(accounts).where(and(isThisOne, isUnused)).returning(),
    ])
    if (deleted.length === 0) {
      throw new Refusal((await db.$count(accounts, isThisOne)) > 0 ? 'conflict' : 'not_found')
    }
    return c.body(null, 204)
  })

  app.put(routes.setBalance.path, async (c) => {
    const id = readParam(c, 'id')
    const date = readParam(c, 'date')
    const { amount } = await readBody(c, routes.setBalance.body)
    const [balance] = await db
      .insert(balances)
      .select(
        db
          .select({
            accountId: accounts.id,
            date: sql<string>`${date}`.as('date'),
            amount: sql<number>`${amount}`.as('amount'),
          })
          .from(accounts)
          .where(eq(accounts.id, id)),
      )
      .onConflictDoUpdate({ target: [balances.accountId, balances.date], set: { amount } })
      .returning()
    if (!balance) throw new Refusal('not_found')
    return c.json(balance satisfies RouteResponse<'setBalance'>)
  })

  app.delete(routes.deleteBalance.path, async (c) => {
    const isOfAccount = eq(balances.accountId, readParam(c, 'id'))
    const isThisOne = and(isOfAccount, eq(balances.date, readParam(c, 'date')))
    const deleted = await db
      .delete(balances)
      .where(and(isThisOne, sql`(select count(*) from ${balances} where ${isOfAccount}) > 1`))
      .returning()
    if (deleted.length === 0) {
      throw new Refusal((await db.$count(balances, isThisOne)) > 0 ? 'conflict' : 'not_found')
    }
    return c.body(null, 204)
  })

  app.post(routes.createPlannedItem.path, async (c) => {
    const input = await readBody(c, routes.createPlannedItem.body)
    const item = { id: randomUUID(), ...input }
    const row = toRow(item)
    const value = <Key extends keyof PlannedItemRow>(key: Key) =>
      sql<PlannedItemRow[Key]>`${sql.param(row[key], plannedItems[key])}`.as(key)
    const [first = '', ...others] = accountIdsOf(input)
    const added = await db
      .insert(plannedItems)
      .select(
        db
          .select({
            id: value('id'),
            name: value('name'),
            amount: value('amount'),
            currency: value('currency'),
            fromAccountId: value('fromAccountId'),
            toAccountId: value('toAccountId'),
            date: value('date'),
            repeatUnit: value('repeatUnit'),
            repeatEvery: value('repeatEvery'),
            endDate: value('endDate'),
            enabled: value('enabled'),
          })
          .from(accounts)
          .where(and(eq(accounts.id, first), ...others.map(accountExists))),
      )
      .returning()
    if (added.length === 0) throw await missingAccounts(input)
    return c.json(item satisfies RouteResponse<'createPlannedItem'>)
  })

  app.put(routes.updatePlannedItem.path, async (c) => {
    const id = readParam(c, 'id')
    const input = await readBody(c, routes.updatePlannedItem.body)
    const item = { id, ...input }
    const isThisOne = eq(plannedItems.id, id)
    const updated = await db
      .update(plannedItems)
      .set(toRow(item))
      .where(and(isThisOne, ...accountIdsOf(input).map(accountExists)))
      .returning()
    if (updated.length === 0) {
      if ((await db.$count(plannedItems, isThisOne)) === 0) throw new Refusal('not_found')
      throw await missingAccounts(input)
    }
    return c.json(item satisfies RouteResponse<'updatePlannedItem'>)
  })

  app.delete(routes.deletePlannedItem.path, async (c) => {
    const deleted = await db
      .delete(plannedItems)
      .where(eq(plannedItems.id, readParam(c, 'id')))
      .returning()
    if (deleted.length === 0) throw new Refusal('not_found')
    return c.body(null, 204)
  })

  return app
}

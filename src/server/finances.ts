import { randomUUID } from 'node:crypto'
import { and, countDistinct, eq, exists, inArray, notExists, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { routes, type RouteResponse } from '../shared/api.ts'
import type { Finances, Id, PlannedItem, PlannedItemInput } from '../shared/model.ts'
import type { Database } from './db/database.ts'
import { accounts, balances, categories, plannedItems, rates } from './db/schema.ts'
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
  const [accountRows, balanceRows, categoryRows, itemRows, rateRows] = await db.batch([
    db.select().from(accounts).orderBy(accounts.name, accounts.id),
    db.select().from(balances).orderBy(balances.accountId, balances.date),
    db.select().from(categories).orderBy(categories.kind, categories.name, categories.id),
    db.select().from(plannedItems).orderBy(plannedItems.date, plannedItems.name, plannedItems.id),
    db.select().from(rates).orderBy(rates.currency),
  ])
  const describe = (currentRates: RateRow[]): Finances => ({
    accounts: accountRows,
    balances: balanceRows,
    categories: categoryRows,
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

  const isAllowed = (item: PlannedItemInput) => {
    const ids = accountIdsOf(item)
    const currencies = db
      .select({ count: countDistinct(accounts.currency) })
      .from(accounts)
      .where(inArray(accounts.id, ids))
    return and(
      ...ids.map(accountExists),
      ids.length === 2 ? sql`${currencies} = ${item.toAmount === null ? 1 : 2}` : undefined,
      item.categoryId !== null && item.kind !== 'transfer'
        ? exists(
            db
              .select({ id: categories.id })
              .from(categories)
              .where(and(eq(categories.id, item.categoryId), eq(categories.kind, item.kind))),
          )
        : undefined,
    )
  }

  async function explainRefusal(item: PlannedItemInput) {
    const [accountRows, categoryRows] = await db.batch([
      db
        .select()
        .from(accounts)
        .where(inArray(accounts.id, accountIdsOf(item))),
      db
        .select()
        .from(categories)
        .where(eq(categories.id, item.categoryId ?? '')),
    ])
    const fields: Record<string, string> = {}
    for (const field of ['fromAccountId', 'toAccountId'] as const) {
      const id = item[field]
      if (id !== null && !accountRows.some((account) => account.id === id)) {
        fields[field] = 'This account does not exist'
      }
    }
    if (accountRows.length === 2) {
      const areDifferent = accountRows[0]?.currency !== accountRows[1]?.currency
      if (areDifferent && item.toAmount === null) fields.toAmount = 'Enter the amount that arrives'
      if (!areDifferent && item.toAmount !== null) {
        fields.toAmount = 'Both accounts have the same currency'
      }
    }
    if (item.categoryId !== null) {
      const [category] = categoryRows
      if (!category) fields.categoryId = 'This category does not exist'
      else if (category.kind !== item.kind) {
        fields.categoryId = `This category is not for ${item.kind === 'income' ? 'income' : 'expenses'}`
      }
    }
    return new Refusal('invalid', fields)
  }

  app.get(routes.getFinances.path, async (c) => {
    const { rateRows, describe } = await readFinances(db)
    const finances = describe(await refreshRates(config, rateRows))
    return c.json(finances satisfies RouteResponse<'getFinances'>)
  })

  app.get(routes.exportData.path, async (c) => {
    const { rateRows, describe } = await readFinances(db)
    return c.json({
      version: 3,
      exportedAt: new Date().toISOString(),
      ...describe(rateRows),
    } satisfies RouteResponse<'exportData'>)
  })

  app.post(routes.createAccount.path, async (c) => {
    const { balance, ...input } = await readBody(c, routes.createAccount.body)
    const account = { id: randomUUID(), ...input, inTotal: true }
    await db.batch([
      db.insert(accounts).values(account),
      db.insert(balances).values({ accountId: account.id, ...balance }),
    ])
    return c.json(account satisfies RouteResponse<'createAccount'>)
  })

  app.put(routes.updateAccount.path, async (c) => {
    const id = readParam(c, 'id')
    const change = await readBody(c, routes.updateAccount.body)
    const [account] = await db.update(accounts).set(change).where(eq(accounts.id, id)).returning()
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

  app.post(routes.createCategory.path, async (c) => {
    const category = { id: randomUUID(), ...(await readBody(c, routes.createCategory.body)) }
    await db.insert(categories).values(category)
    return c.json(category satisfies RouteResponse<'createCategory'>)
  })

  app.put(routes.updateCategory.path, async (c) => {
    const id = readParam(c, 'id')
    const changes = await readBody(c, routes.updateCategory.body)
    const [category] = await db
      .update(categories)
      .set(changes)
      .where(eq(categories.id, id))
      .returning()
    if (!category) throw new Refusal('not_found')
    return c.json(category satisfies RouteResponse<'updateCategory'>)
  })

  app.delete(routes.deleteCategory.path, async (c) => {
    const id = readParam(c, 'id')
    const [, deleted] = await db.batch([
      db.update(plannedItems).set({ categoryId: null }).where(eq(plannedItems.categoryId, id)),
      db.delete(categories).where(eq(categories.id, id)).returning(),
    ])
    if (deleted.length === 0) throw new Refusal('not_found')
    return c.body(null, 204)
  })

  app.post(routes.createPlannedItem.path, async (c) => {
    const input = await readBody(c, routes.createPlannedItem.body)
    const item = { id: randomUUID(), ...input }
    const row = toRow(item)
    const value = <Key extends keyof PlannedItemRow>(key: Key) =>
      sql<PlannedItemRow[Key]>`${sql.param(row[key], plannedItems[key])}`.as(key)
    const [first = ''] = accountIdsOf(input)
    const added = await db
      .insert(plannedItems)
      .select(
        db
          .select({
            id: value('id'),
            kind: value('kind'),
            name: value('name'),
            amount: value('amount'),
            fromAccountId: value('fromAccountId'),
            toAccountId: value('toAccountId'),
            toAmount: value('toAmount'),
            categoryId: value('categoryId'),
            date: value('date'),
            repeatUnit: value('repeatUnit'),
            repeatEvery: value('repeatEvery'),
            endDate: value('endDate'),
            enabled: value('enabled'),
          })
          .from(accounts)
          .where(and(eq(accounts.id, first), isAllowed(input))),
      )
      .returning()
    if (added.length === 0) throw await explainRefusal(input)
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
      .where(and(isThisOne, isAllowed(input)))
      .returning()
    if (updated.length === 0) {
      if ((await db.$count(plannedItems, isThisOne)) === 0) throw new Refusal('not_found')
      throw await explainRefusal(input)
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

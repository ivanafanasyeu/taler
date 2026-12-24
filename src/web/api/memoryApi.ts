import type { ZodType } from 'zod'
import { paramSchemas, routes } from '../../shared/api.ts'
import type { Finances, Id, PlannedItemInput } from '../../shared/model.ts'
import { ApiFailure } from './client.ts'
import type { FinancesApi } from './FinancesApi.ts'
import { fieldErrors } from '../helpers/fieldErrors.ts'
import { crossesCurrencies } from '../helpers/transfers.ts'

function check<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new ApiFailure('invalid', fieldErrors(result.error))
  return result.data
}

export function createMemoryApi(start: Finances): FinancesApi {
  const data = structuredClone(start)

  const find = <T extends { id: Id }>(list: T[], id: Id): T => {
    const found = list.find((entry) => entry.id === id)
    if (!found) throw new ApiFailure('not_found')
    return found
  }

  const checkItem = (body: PlannedItemInput) => {
    const item = check(routes.createPlannedItem.body, body)
    for (const field of ['fromAccountId', 'toAccountId'] as const) {
      if (item[field] !== null && !data.accounts.some(({ id }) => id === item[field])) {
        throw new ApiFailure('invalid', { [field]: 'This account no longer exists' })
      }
    }
    if (
      item.categoryId !== null &&
      !data.categories.some(({ id, kind }) => id === item.categoryId && kind === item.kind)
    ) {
      throw new ApiFailure('invalid', { categoryId: 'This category no longer exists' })
    }
    if (crossesCurrencies(item, data.accounts) !== (item.toAmount !== null)) {
      throw new ApiFailure('invalid', {
        toAmount: 'Only a transfer between two currencies has a second amount',
      })
    }
    return item
  }

  return {
    getFinances: async () => structuredClone(data),

    createAccount: async (body) => {
      const { balance, ...fields } = check(routes.createAccount.body, body)
      const account = { id: crypto.randomUUID(), ...fields, inTotal: true }
      data.accounts.push(account)
      data.balances.push({ accountId: account.id, ...balance })
      return { ...account }
    },

    updateAccount: async (id, body) => {
      const account = find(data.accounts, id)
      return { ...Object.assign(account, check(routes.updateAccount.body, body)) }
    },

    deleteAccount: async (id) => {
      find(data.accounts, id)
      if (data.plannedItems.some((item) => item.fromAccountId === id || item.toAccountId === id)) {
        throw new ApiFailure('conflict')
      }
      data.accounts = data.accounts.filter((account) => account.id !== id)
      data.balances = data.balances.filter(({ accountId }) => accountId !== id)
    },

    setBalance: async (id, date, body) => {
      find(data.accounts, id)
      if (!paramSchemas.date.safeParse(date).success) throw new ApiFailure('not_found')
      const { amount } = check(routes.setBalance.body, body)
      const balance = { accountId: id, date, amount }
      data.balances = [
        ...data.balances.filter((other) => other.accountId !== id || other.date !== date),
        balance,
      ]
      return { ...balance }
    },

    deleteBalance: async (id, date) => {
      find(data.accounts, id)
      const own = data.balances.filter(({ accountId }) => accountId === id)
      const balance = own.find((entry) => entry.date === date)
      if (!balance) throw new ApiFailure('not_found')
      if (own.length === 1) throw new ApiFailure('conflict')
      data.balances = data.balances.filter((entry) => entry !== balance)
    },

    createCategory: async (body) => {
      const category = { id: crypto.randomUUID(), ...check(routes.createCategory.body, body) }
      data.categories.push(category)
      return { ...category }
    },

    updateCategory: async (id, body) => {
      const category = find(data.categories, id)
      return { ...Object.assign(category, check(routes.updateCategory.body, body)) }
    },

    deleteCategory: async (id) => {
      find(data.categories, id)
      data.categories = data.categories.filter((category) => category.id !== id)
      for (const item of data.plannedItems) {
        if (item.categoryId === id) item.categoryId = null
      }
    },

    createPlannedItem: async (body) => {
      const item = { id: crypto.randomUUID(), ...checkItem(body) }
      data.plannedItems.push(item)
      return structuredClone(item)
    },

    updatePlannedItem: async (id, body) => {
      const item = find(data.plannedItems, id)
      return structuredClone(Object.assign(item, checkItem(body)))
    },

    deletePlannedItem: async (id) => {
      find(data.plannedItems, id)
      data.plannedItems = data.plannedItems.filter((item) => item.id !== id)
    },
  }
}

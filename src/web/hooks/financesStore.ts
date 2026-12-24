import type { RouteBody } from '../../shared/api.ts'
import type {
  Category,
  Finances,
  Id,
  IsoDate,
  PlannedItem,
  PlannedItemInput,
} from '../../shared/model.ts'
import { ApiFailure } from '../api/client.ts'
import type { FinancesApi } from '../api/FinancesApi.ts'
import { assignSlots, type LineSlots } from '../helpers/lineSlots.ts'

export interface FinancesView {
  finances: Finances
  /** The names of the items whose last switch could not be saved. */
  failedSwitches: string[]
  lineSlots: LineSlots
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** The order in which the server returns them, so nothing moves after a reload. */
const sort = (finances: Finances): Finances => ({
  ...finances,
  accounts: finances.accounts.toSorted((a, b) => compare(a.name, b.name) || compare(a.id, b.id)),
  categories: finances.categories.toSorted(
    (a, b) => compare(a.name, b.name) || compare(a.id, b.id),
  ),
  plannedItems: finances.plannedItems.toSorted(
    (a, b) => compare(a.date, b.date) || compare(a.name, b.name) || compare(a.id, b.id),
  ),
})

/** The server clears a deleted category from its items without sending them again. */
const dropMissingCategories = (finances: Finances): Finances => {
  const known = new Set(finances.categories.map(({ id }) => id))
  return {
    ...finances,
    plannedItems: finances.plannedItems.map((item) =>
      item.categoryId === null || known.has(item.categoryId) ? item : { ...item, categoryId: null },
    ),
  }
}

/**
 * Keeps what the server saved apart from the switches the user wants. An update sends the whole
 * item, so the changes of one item wait for each other and each starts from the last saved one.
 */
export function createFinancesStore(api: FinancesApi, loaded: Finances) {
  let saved = sort(loaded)
  let view: FinancesView = {
    finances: saved,
    failedSwitches: [],
    lineSlots: assignSlots(new Map(), saved),
  }
  const failed = new Map<Id, boolean>()
  const wanted = new Map<Id, boolean>()
  const switching = new Set<Id>()
  const queues = new Map<Id, Promise<unknown>>()
  const listeners = new Set<() => void>()

  const update = (change: Partial<Finances> = {}) => {
    saved = sort(dropMissingCategories({ ...saved, ...change }))
    const plannedItems = saved.plannedItems.map((item) => ({
      ...item,
      enabled: wanted.get(item.id) ?? item.enabled,
    }))
    view = {
      finances: { ...saved, plannedItems },
      failedSwitches: plannedItems.filter(({ id }) => failed.has(id)).map(({ name }) => name),
      lineSlots: assignSlots(view.lineSlots, saved),
    }
    for (const listener of listeners) listener()
  }

  let started = 0
  let running = 0
  let refreshing = false

  let isBehind = false

  /** An item can use an account or category that another device has just added. */
  const addUnknown = ({ accounts, balances, categories }: Finances) => {
    const isNew = <T extends { id: Id }>(known: T[]) => {
      const ids = new Set(known.map(({ id }) => id))
      return ({ id }: T) => !ids.has(id)
    }
    const newAccounts = accounts.filter(isNew(saved.accounts))
    const newIds = new Set(newAccounts.map(({ id }) => id))
    update({
      accounts: [...saved.accounts, ...newAccounts],
      balances: [...saved.balances, ...balances.filter(({ accountId }) => newIds.has(accountId))],
      categories: [...saved.categories, ...categories.filter(isNew(saved.categories))],
    })
  }

  /** While a change is being saved the answer may miss it, so all of it is loaded again later. */
  const load = async () => {
    const before = started
    const isQuiet = running === 0
    const latest = await api.getFinances()
    if (isQuiet && started === before) {
      // Only the answer was lost, and the switch was saved after all.
      for (const { id, enabled } of latest.plannedItems) {
        if (failed.get(id) === enabled) failed.delete(id)
      }
      update(latest)
    } else {
      addUnknown(latest)
      isBehind = true
      catchUp()
    }
    return latest
  }

  const refresh = async () => {
    if (refreshing) return
    refreshing = true
    isBehind = false
    await load().catch(() => undefined)
    refreshing = false
    catchUp()
  }

  const catchUp = () => {
    if (isBehind && running === 0) void refresh()
  }

  const write = async <T>(send: () => Promise<T>): Promise<T> => {
    started += 1
    running += 1
    try {
      return await send()
    } finally {
      running -= 1
      catchUp()
    }
  }

  const inTurn = <T>(id: Id, task: () => Promise<T>): Promise<T> => {
    const result = (queues.get(id) ?? Promise.resolve()).then(task)
    queues.set(
      id,
      result.catch(() => undefined),
    )
    return result
  }

  const findItem = (id: Id) => saved.plannedItems.find((item) => item.id === id)

  const sendItem = async ({ id, ...body }: PlannedItem) => {
    const answer = await write(() => api.updatePlannedItem(id, body))
    update({ plannedItems: saved.plannedItems.map((item) => (item.id === id ? answer : item)) })
  }

  const saveSwitch = async (id: Id) => {
    let unsure = false
    for (;;) {
      const item = findItem(id)
      const enabled = wanted.get(id)
      if (!item || enabled === undefined || (item.enabled === enabled && !unsure)) return
      try {
        // Another device may have changed the item, and an update replaces all of it.
        const { plannedItems } = await load()
        const latest = plannedItems.find((other) => other.id === id)
        if (!latest) throw new ApiFailure('not_found')
        await sendItem({ ...latest, enabled })
        unsure = false
      } catch {
        if (wanted.get(id) === enabled) {
          failed.set(id, enabled)
          return
        }
        // The failed request may still have reached the server, so the new choice is always sent.
        unsure = true
      }
    }
  }

  return {
    getView: () => view,
    refresh: () => void refresh(),
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    switchItem: (id: Id, enabled: boolean) => {
      wanted.set(id, enabled)
      failed.delete(id)
      update()
      if (switching.has(id)) return
      switching.add(id)
      void inTurn(id, async () => {
        await saveSwitch(id)
        wanted.delete(id)
        switching.delete(id)
        update()
      })
    },
    dismissFailedSwitches: () => {
      failed.clear()
      update()
    },

    createItem: async (input: PlannedItemInput) => {
      const item = await write(() => api.createPlannedItem(input))
      update({ plannedItems: [...saved.plannedItems, item] })
    },
    /** Changes everything except the switch, which only `switchItem` changes. */
    updateItem: (id: Id, input: PlannedItemInput) =>
      inTurn(id, () => {
        const enabled = findItem(id)?.enabled ?? input.enabled
        return sendItem({ ...input, id, enabled })
      }),
    deleteItem: (id: Id) =>
      inTurn(id, async () => {
        await write(() => api.deletePlannedItem(id))
        update({ plannedItems: saved.plannedItems.filter((item) => item.id !== id) })
      }),

    createCategory: async (body: RouteBody<'createCategory'>) => {
      const category = await write(() => api.createCategory(body))
      update({ categories: [...saved.categories, category] })
    },
    updateCategory: async (id: Id, { name, icon, color }: Omit<Category, 'id' | 'kind'>) => {
      const category = await write(() => api.updateCategory(id, { name, icon, color }))
      update({ categories: saved.categories.map((other) => (other.id === id ? category : other)) })
    },
    /** Waits for changes of items, which would be refused if they still name the category. */
    deleteCategory: async (id: Id) => {
      await Promise.all(queues.values())
      await write(() => api.deleteCategory(id))
      update({ categories: saved.categories.filter((category) => category.id !== id) })
    },

    createAccount: async (body: RouteBody<'createAccount'>) => {
      const account = await write(() => api.createAccount(body))
      update({
        accounts: [...saved.accounts, account],
        balances: [...saved.balances, { accountId: account.id, ...body.balance }],
      })
    },
    renameAccount: async (id: Id, name: string) => {
      const account = await write(() => api.updateAccount(id, { name }))
      update({ accounts: saved.accounts.map((other) => (other.id === id ? account : other)) })
    },
    deleteAccount: async (id: Id) => {
      await write(() => api.deleteAccount(id))
      update({
        accounts: saved.accounts.filter((account) => account.id !== id),
        balances: saved.balances.filter(({ accountId }) => accountId !== id),
      })
    },
    setBalance: async (id: Id, date: IsoDate, amount: number) => {
      const balance = await write(() => api.setBalance(id, date, { amount }))
      update({
        balances: [
          ...saved.balances.filter((other) => other.accountId !== id || other.date !== date),
          balance,
        ],
      })
    },
  }
}

export type FinancesStore = ReturnType<typeof createFinancesStore>

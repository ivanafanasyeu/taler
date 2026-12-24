import type { RouteBody } from '../../shared/api.ts'
import type {
  Account,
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
  /** The names of the items and accounts whose last switch could not be saved. */
  failedSwitches: string[]
  lineSlots: LineSlots
}

const FRESH_FOR = 60_000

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

const withEntry = <T extends { id: Id }>(list: T[], entry: T) => [
  ...list.filter(({ id }) => id !== entry.id),
  entry,
]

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
    const accounts = saved.accounts.map((account) => ({
      ...account,
      inTotal: wanted.get(account.id) ?? account.inTotal,
    }))
    view = {
      finances: { ...saved, accounts, plannedItems },
      failedSwitches: [...accounts, ...plannedItems]
        .filter(({ id }) => failed.has(id))
        .map(({ name }) => name),
      lineSlots: assignSlots(view.lineSlots, saved),
    }
    for (const listener of listeners) listener()
  }

  let started = 0
  let running = 0
  let refreshing = false

  let isBehind = false
  let loadedAt = Date.now()

  /** Another device can have moved the item to an account or category this page does not know. */
  const addWhatItUses = (item: PlannedItem, latest: Finances) => {
    const accountIds = [item.fromAccountId, item.toAccountId].filter(
      (id) => id !== null && !saved.accounts.some((account) => account.id === id),
    )
    const isMissing = ({ id }: Category) =>
      id === item.categoryId && !saved.categories.some((category) => category.id === id)
    update({
      accounts: [...saved.accounts, ...latest.accounts.filter(({ id }) => accountIds.includes(id))],
      balances: [
        ...saved.balances,
        ...latest.balances.filter(({ accountId }) => accountIds.includes(accountId)),
      ],
      categories: [...saved.categories, ...latest.categories.filter(isMissing)],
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
      for (const { id, inTotal } of latest.accounts) {
        if (failed.get(id) === inTotal) failed.delete(id)
      }
      loadedAt = Date.now()
      update(latest)
    } else {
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
    } catch (error) {
      // The change may still have been saved, so the next return to the page loads everything.
      loadedAt = 0
      throw error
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

  const sendItemSwitch = async (id: Id, enabled: boolean) => {
    // Another device may have changed the item, and an update replaces all of it.
    const latest = await load()
    const latestItem = latest.plannedItems.find((other) => other.id === id)
    if (!latestItem) throw new ApiFailure('not_found')
    addWhatItUses(latestItem, latest)
    await sendItem({ ...latestItem, enabled })
  }

  const sendAccount = async (id: Id, change: Partial<Pick<Account, 'name' | 'inTotal'>>) => {
    const answer = await write(() => api.updateAccount(id, change))
    update({ accounts: saved.accounts.map((account) => (account.id === id ? answer : account)) })
  }

  const saveSwitch = async (
    id: Id,
    readSaved: () => boolean | undefined,
    send: (isOn: boolean) => Promise<void>,
  ) => {
    let unsure = false
    for (;;) {
      const savedState = readSaved()
      const isOn = wanted.get(id)
      if (savedState === undefined || isOn === undefined) return
      if (savedState === isOn && !unsure) return
      try {
        await send(isOn)
        unsure = false
      } catch {
        if (wanted.get(id) === isOn) {
          failed.set(id, isOn)
          return
        }
        // The failed request may still have reached the server, so the new choice is always sent.
        unsure = true
      }
    }
  }

  const flip = (
    id: Id,
    isOn: boolean,
    readSaved: () => boolean | undefined,
    send: (isOn: boolean) => Promise<void>,
  ) => {
    wanted.set(id, isOn)
    failed.delete(id)
    update()
    if (switching.has(id)) return
    switching.add(id)
    void inTurn(id, async () => {
      await saveSwitch(id, readSaved, send)
      wanted.delete(id)
      switching.delete(id)
      update()
    })
  }

  return {
    getView: () => view,
    refreshIfOld: () => {
      if (Date.now() - loadedAt >= FRESH_FOR) void refresh()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    switchItem: (id: Id, enabled: boolean) =>
      flip(
        id,
        enabled,
        () => findItem(id)?.enabled,
        (isOn) => sendItemSwitch(id, isOn),
      ),
    switchAccount: (id: Id, inTotal: boolean) =>
      flip(
        id,
        inTotal,
        () => saved.accounts.find((account) => account.id === id)?.inTotal,
        (isOn) => sendAccount(id, { inTotal: isOn }),
      ),
    dismissFailedSwitches: () => {
      failed.clear()
      update()
    },

    createItem: async (input: PlannedItemInput) => {
      const item = await write(() => api.createPlannedItem(input))
      update({ plannedItems: withEntry(saved.plannedItems, item) })
      return item.id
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
      update({ categories: withEntry(saved.categories, category) })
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
        accounts: withEntry(saved.accounts, account),
        balances: [
          ...saved.balances.filter(({ accountId }) => accountId !== account.id),
          { accountId: account.id, ...body.balance },
        ],
      })
    },
    renameAccount: (id: Id, name: string) => inTurn(id, () => sendAccount(id, { name })),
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

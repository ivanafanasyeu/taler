import type { RouteBody } from '../../shared/api.ts'
import type { Finances, Id, IsoDate, PlannedItem, PlannedItemInput } from '../../shared/model.ts'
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
  plannedItems: finances.plannedItems.toSorted(
    (a, b) => compare(a.date, b.date) || compare(a.name, b.name) || compare(a.id, b.id),
  ),
})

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
  const failed = new Set<Id>()
  const wanted = new Map<Id, boolean>()
  const switching = new Set<Id>()
  const queues = new Map<Id, Promise<unknown>>()
  const listeners = new Set<() => void>()

  const update = (change: Partial<Finances> = {}) => {
    saved = sort({ ...saved, ...change })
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
    const answer = await api.updatePlannedItem(id, body)
    update({ plannedItems: saved.plannedItems.map((item) => (item.id === id ? answer : item)) })
  }

  const saveSwitch = async (id: Id) => {
    let unsure = false
    for (;;) {
      const item = findItem(id)
      const enabled = wanted.get(id)
      if (!item || enabled === undefined || (item.enabled === enabled && !unsure)) return
      try {
        await sendItem({ ...item, enabled })
        unsure = false
      } catch {
        if (wanted.get(id) === enabled) {
          failed.add(id)
          return
        }
        // The failed request may still have reached the server, so the new choice is always sent.
        unsure = true
      }
    }
  }

  return {
    getView: () => view,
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
      const item = await api.createPlannedItem(input)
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
        await api.deletePlannedItem(id)
        update({ plannedItems: saved.plannedItems.filter((item) => item.id !== id) })
      }),

    createAccount: async (body: RouteBody<'createAccount'>) => {
      const account = await api.createAccount(body)
      update({
        accounts: [...saved.accounts, account],
        balances: [...saved.balances, { accountId: account.id, ...body.balance }],
      })
    },
    renameAccount: async (id: Id, name: string) => {
      const account = await api.updateAccount(id, { name })
      update({ accounts: saved.accounts.map((other) => (other.id === id ? account : other)) })
    },
    deleteAccount: async (id: Id) => {
      await api.deleteAccount(id)
      update({
        accounts: saved.accounts.filter((account) => account.id !== id),
        balances: saved.balances.filter(({ accountId }) => accountId !== id),
      })
    },
    setBalance: async (id: Id, date: IsoDate, amount: number) => {
      const balance = await api.setBalance(id, date, { amount })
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

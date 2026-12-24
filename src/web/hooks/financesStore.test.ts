import { expect, test } from 'vitest'
import { ApiFailure } from '../api/client.ts'
import { demoFinances } from '../api/demoFinances.ts'
import { createFinancesStore } from './financesStore.ts'
import { createMemoryApi } from '../api/memoryApi.ts'

const settle = () => new Promise<void>((resolve) => setTimeout(resolve))

async function setUp() {
  const memory = createMemoryApi(demoFinances('2026-01-31'))
  const loaded = await memory.getFinances()
  const answers: ((works: boolean) => void)[] = []
  const store = createFinancesStore(
    {
      ...memory,
      updatePlannedItem: async (id, body) => {
        const works = await new Promise<boolean>((resolve) => answers.push(resolve))
        const item = await memory.updatePlannedItem(id, body)
        if (!works) throw new ApiFailure('offline')
        return item
      },
    },
    loaded,
  )
  const answerNext = async (works: boolean) => {
    await settle()
    answers.shift()?.(works)
    await settle()
  }
  const isOn = (list: typeof loaded.plannedItems, id: string) =>
    list.find((item) => item.id === id)?.enabled
  return {
    store,
    memory,
    answers,
    answerNext,
    ids: loaded.plannedItems.map(({ id }) => id),
    shown: (id: string) => isOn(store.getView().finances.plannedItems, id),
    saved: async (id: string) => isOn((await memory.getFinances()).plannedItems, id),
  }
}

test('a switch acts at once, and goes back with a message when saving fails', async () => {
  const { store, answerNext, ids, shown } = await setUp()
  const [first = '', second = ''] = ids
  store.switchItem(first, false)
  store.switchItem(second, false)
  expect([shown(first), shown(second)]).toEqual([false, false])

  await answerNext(false)
  await answerNext(false)
  expect([shown(first), shown(second)]).toEqual([true, true])
  expect(store.getView().failedSwitches).toHaveLength(2)

  store.switchItem(first, false)
  expect(store.getView().failedSwitches).toHaveLength(1)
})

test('quick clicks end in the last chosen state, also when an answer is lost', async () => {
  for (const firstWorks of [true, false]) {
    const { store, answers, answerNext, ids, shown, saved } = await setUp()
    const [id = ''] = ids
    for (const enabled of [false, true, false]) store.switchItem(id, enabled)
    await settle()
    store.switchItem(id, true)
    store.switchItem(id, false)
    store.switchItem(id, true)
    expect(answers).toHaveLength(1)

    await answerNext(firstWorks)
    await answerNext(true)
    expect(shown(id)).toBe(true)
    expect(await saved(id)).toBe(true)
    expect(answers).toHaveLength(0)
    expect(store.getView().failedSwitches).toEqual([])
  }
})

test('a switch keeps what another device changed in the meantime', async () => {
  const { store, memory, answerNext, ids } = await setUp()
  const [id = ''] = ids
  const { plannedItems } = await memory.getFinances()
  const { id: _, ...item } = plannedItems.find((other) => other.id === id)!
  await memory.updatePlannedItem(id, { ...item, amount: 99_900 })

  store.switchItem(id, false)
  await answerNext(true)
  const now = (await memory.getFinances()).plannedItems.find((other) => other.id === id)
  expect(now).toMatchObject({ amount: 99_900, enabled: false })
})

test('deleting a category keeps its items, also while one of them is being switched', async () => {
  const { store, answerNext, ids, shown } = await setUp()
  const [id = ''] = ids
  const categoryOf = () =>
    store.getView().finances.plannedItems.find((item) => item.id === id)?.categoryId
  const categoryId = categoryOf()
  expect(categoryId).toBeTruthy()

  store.switchItem(id, false)
  const deleted = store.deleteCategory(categoryId!)
  await answerNext(true)
  await deleted
  expect(categoryOf()).toBeNull()
  expect(shown(id)).toBe(false)
  expect(store.getView().failedSwitches).toEqual([])
})

test('an account and a category from another device arrive while a change is being saved', async () => {
  const { store, memory, answerNext, ids } = await setUp()
  const [first = '', second = ''] = ids
  store.switchItem(first, false)
  await settle()

  const balance = { date: '2026-01-31', amount: 500 }
  const account = await memory.createAccount({ name: 'New', currency: 'EUR', balance })
  const look = { name: 'New', icon: 'car', color: 'red' } as const
  const category = await memory.createCategory({ kind: 'expense', ...look })
  const { plannedItems } = await memory.getFinances()
  const { id: _, ...item } = plannedItems.find((other) => other.id === second)!
  const moved = { fromAccountId: account.id, toAccountId: null, categoryId: category.id }
  await memory.updatePlannedItem(second, { ...item, ...moved, kind: 'expense' })

  const unknown: unknown[] = []
  store.subscribe(() => {
    const { accounts, plannedItems: shownItems } = store.getView().finances
    const known = new Set([null, ...accounts.map(({ id }) => id)])
    unknown.push(...shownItems.filter((shownItem) => !known.has(shownItem.fromAccountId)))
  })
  store.switchItem(second, false)
  await answerNext(true)
  await answerNext(true)
  expect(unknown).toEqual([])
  const { finances } = store.getView()
  expect(finances.plannedItems.find((other) => other.id === second)).toMatchObject(moved)
  expect(finances.accounts).toContainEqual(account)
  expect(finances.balances).toContainEqual({ accountId: account.id, ...balance })
})

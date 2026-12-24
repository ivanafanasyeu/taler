import { expect, test, vi } from 'vitest'
import type { PlannedItemInput } from '../../shared/model.ts'
import { ApiFailure } from '../api.ts'
import { demoFinances } from './demoFinances.ts'
import type { FinancesApi } from './FinancesApi.ts'
import { createFinancesStore } from './financesStore.ts'
import { createMemoryApi } from './memoryApi.ts'

interface Request {
  body: PlannedItemInput
  finish: () => Promise<void>
  fail: (reachedServer?: boolean) => Promise<void>
}

async function setUp() {
  const memory = createMemoryApi(demoFinances('2026-01-31'))
  const requests: Request[] = []
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve))
  const api: FinancesApi = {
    ...memory,
    updatePlannedItem: (id, body) =>
      new Promise((resolve, reject) => {
        requests.push({
          body,
          finish: async () => {
            resolve(await memory.updatePlannedItem(id, body))
            await settle()
          },
          fail: async (reachedServer = false) => {
            if (reachedServer) await memory.updatePlannedItem(id, body)
            reject(new ApiFailure('offline'))
            await settle()
          },
        })
      }),
  }
  const loaded = await api.getFinances()
  const store = createFinancesStore(api, loaded)
  const [item] = loaded.plannedItems
  if (!item) throw new Error('The invented data has no items')
  const { id, ...fields } = item
  const find = (list: (typeof loaded)['plannedItems']) => list.find((entry) => entry.id === id)

  return {
    store,
    requests,
    settle,
    id,
    fields,
    shown: () => find(store.getView().finances.plannedItems),
    onServer: async () => find((await memory.getFinances()).plannedItems),
  }
}

test('a switch shows at once and is saved in the background', async () => {
  const { store, requests, settle, id, fields, shown, onServer } = await setUp()
  const listener = vi.fn()
  store.subscribe(listener)

  store.switchItem(id, false)
  expect(shown()?.enabled).toBe(false)
  expect(listener).toHaveBeenCalled()

  await settle()
  expect(requests.map(({ body }) => body)).toEqual([{ ...fields, enabled: false }])
  await requests[0]?.finish()
  expect(shown()?.enabled).toBe(false)
  expect((await onServer())?.enabled).toBe(false)
})

test('a switch goes back and says so when saving fails', async () => {
  const { store, requests, settle, id, fields, shown } = await setUp()
  store.switchItem(id, false)
  await settle()
  await requests[0]?.fail()
  expect(shown()?.enabled).toBe(true)
  expect(store.getView().failedSwitch).toBe(fields.name)

  store.switchItem(id, false)
  expect(store.getView().failedSwitch).toBeNull()
  await settle()
  await requests[1]?.finish()
  expect(shown()?.enabled).toBe(false)
})

test('quick clicks end in the last chosen state, one request at a time', async () => {
  const { store, requests, settle, id, shown, onServer } = await setUp()
  store.switchItem(id, false)
  await settle()
  for (const enabled of [true, false, true]) store.switchItem(id, enabled)
  await settle()
  expect(requests).toHaveLength(1)

  await requests[0]?.finish()
  expect(shown()?.enabled).toBe(true)
  expect(requests.map(({ body }) => body.enabled)).toEqual([false, true])
  await requests[1]?.finish()
  expect(requests).toHaveLength(2)
  expect(shown()?.enabled).toBe(true)
  expect((await onServer())?.enabled).toBe(true)
})

test('a choice made while a request fails is still sent', async () => {
  const { store, requests, settle, id, shown, onServer } = await setUp()
  store.switchItem(id, false)
  await settle()
  store.switchItem(id, true)
  await requests[0]?.fail(true)
  expect(requests.map(({ body }) => body.enabled)).toEqual([false, true])
  await requests[1]?.finish()
  expect(shown()?.enabled).toBe(true)
  expect((await onServer())?.enabled).toBe(true)
  expect(store.getView().failedSwitch).toBeNull()
})

test('an edit waits for the switch and keeps its result', async () => {
  const { store, requests, settle, id, fields, shown } = await setUp()
  store.switchItem(id, false)
  const edit = store.updateItem(id, { ...fields, name: 'Changed', enabled: true })
  await settle()
  expect(requests).toHaveLength(1)
  await requests[0]?.finish()
  expect(requests[1]?.body).toMatchObject({ name: 'Changed', enabled: false })
  await requests[1]?.finish()
  await edit
  expect(shown()).toMatchObject({ name: 'Changed', enabled: false })
})

test('a failed edit reaches the form and changes nothing', async () => {
  const { store, requests, settle, id, fields, shown } = await setUp()
  const edit = store.updateItem(id, { ...fields, name: 'Changed' })
  const refused = expect(edit).rejects.toThrow('offline')
  await settle()
  await requests[0]?.fail()
  await refused
  expect(shown()?.name).toBe(fields.name)
})

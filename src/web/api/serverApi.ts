import { call } from './client.ts'
import type { FinancesApi } from './FinancesApi.ts'

export const serverApi: FinancesApi = {
  getFinances: () => call('getFinances'),
  createAccount: (body) => call('createAccount', { body }),
  updateAccount: (id, body) => call('updateAccount', { params: { id }, body }),
  deleteAccount: (id) => call('deleteAccount', { params: { id } }),
  setBalance: (id, date, body) => call('setBalance', { params: { id, date }, body }),
  deleteBalance: (id, date) => call('deleteBalance', { params: { id, date } }),
  createPlannedItem: (body) => call('createPlannedItem', { body }),
  updatePlannedItem: (id, body) => call('updatePlannedItem', { params: { id }, body }),
  deletePlannedItem: (id) => call('deletePlannedItem', { params: { id } }),
}

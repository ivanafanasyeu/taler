import type { RouteBody, RouteResponse } from '../../shared/api.ts'
import type { Id, IsoDate } from '../../shared/model.ts'

/** One operation for each finances route in `src/shared/api.ts`. Failures are `ApiFailure`s. */
export interface FinancesApi {
  getFinances: () => Promise<RouteResponse<'getFinances'>>
  createAccount: (body: RouteBody<'createAccount'>) => Promise<RouteResponse<'createAccount'>>
  updateAccount: (
    id: Id,
    body: RouteBody<'updateAccount'>,
  ) => Promise<RouteResponse<'updateAccount'>>
  deleteAccount: (id: Id) => Promise<void>
  setBalance: (
    id: Id,
    date: IsoDate,
    body: RouteBody<'setBalance'>,
  ) => Promise<RouteResponse<'setBalance'>>
  deleteBalance: (id: Id, date: IsoDate) => Promise<void>
  createCategory: (body: RouteBody<'createCategory'>) => Promise<RouteResponse<'createCategory'>>
  updateCategory: (
    id: Id,
    body: RouteBody<'updateCategory'>,
  ) => Promise<RouteResponse<'updateCategory'>>
  deleteCategory: (id: Id) => Promise<void>
  createPlannedItem: (
    body: RouteBody<'createPlannedItem'>,
  ) => Promise<RouteResponse<'createPlannedItem'>>
  updatePlannedItem: (
    id: Id,
    body: RouteBody<'updatePlannedItem'>,
  ) => Promise<RouteResponse<'updatePlannedItem'>>
  deletePlannedItem: (id: Id) => Promise<void>
}

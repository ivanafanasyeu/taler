import { useEffect, useState } from 'react'
import type { FinancesApi } from '../api/FinancesApi.ts'
import { createFinancesStore, type FinancesStore } from './financesStore.ts'
import { useAction } from './useAction.ts'

export interface LoadedFinances {
  store: FinancesStore | null
  error: string | null
  retry: () => void
}

export function useFinancesStore(api: FinancesApi): LoadedFinances {
  const [store, setStore] = useState<FinancesStore | null>(null)
  const load = useAction(async () => setStore(createFinancesStore(api, await api.getFinances())))

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => load.run(), [api])

  return { store, error: load.error, retry: load.run }
}

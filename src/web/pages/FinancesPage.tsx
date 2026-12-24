import '@mantine/dates/styles.css'
import 'uplot/dist/uPlot.min.css'
import { Alert, Button, Center, Grid, Loader, Stack } from '@mantine/core'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { ChartRange } from '../../shared/forecast.ts'
import { useAction } from '../hooks/useAction.ts'
import { AccountsCard } from '../components/accounts/AccountsCard.tsx'
import type { FinancesApi } from '../api/FinancesApi.ts'
import { createFinancesStore, type FinancesStore } from '../hooks/financesStore.ts'
import { ForecastCard } from '../components/forecast/ForecastCard.tsx'
import { buildOutlook } from '../helpers/outlook.ts'
import { FailedSwitches } from '../components/planned-items/FailedSwitches.tsx'
import { PlannedItemsCard } from '../components/planned-items/PlannedItemsCard.tsx'
import { useOnReturn } from '../hooks/useOnReturn.ts'
import { useToday } from '../hooks/useToday.ts'

function Loaded({ store }: { store: FinancesStore }) {
  const { finances, failedSwitches, lineSlots } = useSyncExternalStore(
    store.subscribe,
    store.getView,
  )
  const [range, setRange] = useState<ChartRange>('12m')
  const today = useToday()
  useOnReturn(store.refresh)
  const outlook = useMemo(() => buildOutlook(finances, range, today), [finances, range, today])

  return (
    <>
      <Grid gap="lg">
        <Grid.Col span={12}>
          <ForecastCard
            outlook={outlook}
            lineSlots={lineSlots}
            range={range}
            onRangeChange={setRange}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 8 }}>
          <PlannedItemsCard
            store={store}
            accounts={finances.accounts}
            balances={finances.balances}
            items={finances.plannedItems}
            today={today}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <AccountsCard
            store={store}
            lines={outlook.accounts}
            balances={finances.balances}
            today={today}
          />
        </Grid.Col>
      </Grid>
      <FailedSwitches names={failedSwitches} onDismiss={store.dismissFailedSwitches} />
    </>
  )
}

export function FinancesPage({ api }: { api: FinancesApi }) {
  const [store, setStore] = useState<FinancesStore | null>(null)
  const load = useAction(async () => setStore(createFinancesStore(api, await api.getFinances())))

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => load.run(), [api])

  if (store) return <Loaded store={store} />
  if (!load.error) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    )
  }
  return (
    <Stack>
      <Alert color="red">{load.error}</Alert>
      <Button onClick={() => load.run()}>Try again</Button>
    </Stack>
  )
}

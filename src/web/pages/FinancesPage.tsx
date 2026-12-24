import '@mantine/dates/styles.css'
import 'uplot/dist/uPlot.min.css'
import { Grid } from '@mantine/core'
import { useMemo, useState, useSyncExternalStore } from 'react'
import type { ChartRange } from '../../shared/forecast.ts'
import { AccountsCard } from '../components/accounts/AccountsCard.tsx'
import type { FinancesStore } from '../hooks/financesStore.ts'
import { ForecastCard } from '../components/forecast/ForecastCard.tsx'
import { SpreadCard } from '../components/spread/SpreadCard.tsx'
import { buildOutlook } from '../helpers/outlook.ts'
import { buildSpread } from '../helpers/spread.ts'
import { FailedSwitches } from '../components/planned-items/FailedSwitches.tsx'
import { PlannedItemsCard } from '../components/planned-items/PlannedItemsCard.tsx'
import { useOnReturn } from '../hooks/useOnReturn.ts'
import { useToday } from '../hooks/useToday.ts'

export function FinancesPage({ store }: { store: FinancesStore }) {
  const { finances, failedSwitches, lineSlots } = useSyncExternalStore(
    store.subscribe,
    store.getView,
  )
  const [range, setRange] = useState<ChartRange>('12m')
  const today = useToday()
  useOnReturn(store.refresh)
  const outlook = useMemo(() => buildOutlook(finances, range, today), [finances, range, today])
  const spread = useMemo(() => buildSpread(finances, range, today), [finances, range, today])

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
        <Grid.Col span={12}>
          <SpreadCard spread={spread} />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 8 }}>
          <PlannedItemsCard
            store={store}
            accounts={finances.accounts}
            balances={finances.balances}
            categories={finances.categories}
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

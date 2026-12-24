import '@mantine/dates/styles.css'
import 'uplot/dist/uPlot.min.css'
import { Button, Card, Group, Stack, Text } from '@mantine/core'
import { useMemo, useState, useSyncExternalStore } from 'react'
import type { ChartRange } from '../../shared/forecast.ts'
import type { FinancesStore } from '../hooks/financesStore.ts'
import { ForecastCard } from '../components/forecast/ForecastCard.tsx'
import { SpreadCard } from '../components/spread/SpreadCard.tsx'
import { buildOutlook } from '../helpers/outlook.ts'
import { buildSpread } from '../helpers/spread.ts'
import { FailedSwitches } from '../components/planned-items/FailedSwitches.tsx'
import { PlannedItemsCard } from '../components/planned-items/PlannedItemsCard.tsx'
import { useOnReturn } from '../hooks/useOnReturn.ts'
import { useToday } from '../hooks/useToday.ts'

interface FinancesPageProps {
  store: FinancesStore
  onOpenAccounts: () => void
}

export function FinancesPage({ store, onOpenAccounts }: FinancesPageProps) {
  const { finances, failedSwitches, lineSlots } = useSyncExternalStore(
    store.subscribe,
    store.getView,
  )
  const [range, setRange] = useState<ChartRange>('12m')
  const today = useToday()
  useOnReturn(store.refreshIfOld)
  const outlook = useMemo(() => buildOutlook(finances, range, today), [finances, range, today])
  const spread = useMemo(() => buildSpread(finances, range, today), [finances, range, today])

  return (
    <>
      <Stack gap="lg">
        {finances.accounts.length === 0 && (
          <Card withBorder>
            <Group justify="space-between">
              <Text>Add an account to start your forecast.</Text>
              <Button onClick={onOpenAccounts}>Add your first account</Button>
            </Group>
          </Card>
        )}
        <ForecastCard
          outlook={outlook}
          lineSlots={lineSlots}
          range={range}
          onRangeChange={setRange}
          onCount={store.switchAccount}
        />
        <SpreadCard spread={spread} />
        <PlannedItemsCard
          store={store}
          accounts={finances.accounts}
          balances={finances.balances}
          categories={finances.categories}
          items={finances.plannedItems}
          today={today}
        />
      </Stack>
      <FailedSwitches names={failedSwitches} onDismiss={store.dismissFailedSwitches} />
    </>
  )
}

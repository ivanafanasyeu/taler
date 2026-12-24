import '@mantine/dates/styles.css'
import 'uplot/dist/uPlot.min.css'
import { Affix, Alert, Button, Center, Grid, Loader, Notification, Stack } from '@mantine/core'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { ChartRange } from '../../shared/forecast.ts'
import { useAction } from '../useAction.ts'
import { Accounts } from './Accounts.tsx'
import type { FinancesApi } from './FinancesApi.ts'
import { createFinancesStore, type FinancesStore } from './financesStore.ts'
import { ForecastCard } from './ForecastCard.tsx'
import { buildOutlook } from './outlook.ts'
import { PlannedItems } from './PlannedItems.tsx'
import { useToday } from './useToday.ts'

const nameList = new Intl.ListFormat('en-GB')

function describeFailedSwitches(names: string[]) {
  const quoted = nameList.format(names.map((name) => `“${name}”`))
  return names.length === 1
    ? `The switch for ${quoted} went back, because it could not be saved.`
    : `The switches for ${quoted} went back, because they could not be saved.`
}

function Loaded({ store }: { store: FinancesStore }) {
  const { finances, failedSwitches, lineSlots } = useSyncExternalStore(
    store.subscribe,
    store.getView,
  )
  const [range, setRange] = useState<ChartRange>('12m')
  const today = useToday()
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
          <PlannedItems
            store={store}
            accounts={finances.accounts}
            balances={finances.balances}
            items={finances.plannedItems}
            today={today}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Accounts
            store={store}
            lines={outlook.accounts}
            balances={finances.balances}
            today={today}
          />
        </Grid.Col>
      </Grid>
      {failedSwitches.length > 0 && (
        <Affix zIndex={199} position={{ bottom: 16, left: 16, right: 16 }}>
          <Notification
            role="alert"
            color="red"
            withBorder
            maw={480}
            mx="auto"
            title="Not saved"
            styles={{ description: { color: 'var(--mantine-color-text)' } }}
            closeButtonProps={{ 'aria-label': 'Dismiss' }}
            onClose={store.dismissFailedSwitches}
          >
            {describeFailedSwitches(failedSwitches)}
          </Notification>
        </Affix>
      )}
    </>
  )
}

export function Finances({ api }: { api: FinancesApi }) {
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

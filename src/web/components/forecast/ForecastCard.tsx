import { Card, Grid, Group, SegmentedControl, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import type { ChartRange } from '../../../shared/forecast.ts'
import type { Id } from '../../../shared/model.ts'
import { showDate } from '../../helpers/dates.ts'
import type { LineSlots } from '../../helpers/lineSlots.ts'
import { showAccount, showTotal, type AccountLine, type Outlook } from '../../helpers/outlook.ts'
import { useLineColors } from '../../hooks/useLineColors.ts'
import { DayValues } from './DayValues.tsx'
import { ForecastChart } from './ForecastChart.tsx'

const ranges: { value: ChartRange; label: string }[] = [
  { value: '3m', label: '3 mo' },
  { value: '6m', label: '6 mo' },
  { value: '12m', label: '12 mo' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All' },
]

const nameList = new Intl.ListFormat('en-GB')

interface ForecastCardProps {
  outlook: Outlook
  lineSlots: LineSlots
  range: ChartRange
  onRangeChange: (range: ChartRange) => void
  onCount: (accountId: Id, inTotal: boolean) => void
}

export function ForecastCard({
  outlook,
  lineSlots,
  range,
  onRangeChange,
  onCount,
}: ForecastCardProps) {
  const [pointed, setPointed] = useState<number | null>(null)
  const colors = useLineColors(outlook.accounts.map(({ account }) => lineSlots.get(account.id)))
  const { days, total, everythingOn, accounts, leftOut, usedRates } = outlook
  const last = days.length - 1
  const day = Math.min(pointed ?? last, last)
  const dateOf = (index: number) => showDate(days[index] ?? '')

  const accountText = (line: AccountLine, index: number) =>
    `${line.account.name} ${showAccount(line, index)}`
  const describeDay = (index: number) =>
    [
      `${dateOf(index)}: total ${showTotal(total, index)}`,
      ...(everythingOn ? [`with everything on ${showTotal(everythingOn, index)}`] : []),
      ...accounts.map((line) => accountText(line, index)),
    ].join(', ')

  return (
    <Card withBorder component="section" aria-labelledby="forecast-title">
      <Stack>
        <Group justify="space-between" align="flex-end">
          <div>
            <Title order={2} size="h3" id="forecast-title">
              Forecast
            </Title>
            <Text c="dimmed" size="sm" mt="xs">
              Total today
            </Text>
            <Text fz={32} fw={600} lh={1.2} data-testid="total-today">
              {showTotal(total, 0)}
            </Text>
            {leftOut.length > 0 && (
              <Text c="dimmed" size="sm" style={{ overflowWrap: 'anywhere' }}>
                Without {nameList.format(leftOut)}
              </Text>
            )}
          </div>
          <SegmentedControl
            className="chart-range"
            aria-label="Chart range"
            data={ranges}
            value={range}
            onChange={onRangeChange}
          />
        </Group>
        <Grid gap="lg" align="center">
          <Grid.Col span={{ base: 12, md: 8 }}>
            <ForecastChart
              outlook={outlook}
              colors={colors}
              day={day}
              describeDay={describeDay}
              onPoint={setPointed}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, md: 4 }}>
            <Stack gap="xs">
              <Text fw={600} data-testid="shown-day">
                {dateOf(day)}
              </Text>
              <DayValues outlook={outlook} colors={colors} day={day} onCount={onCount} />
            </Stack>
          </Grid.Col>
        </Grid>
        <Text size="sm" c="dimmed">
          From {dateOf(0)} to {dateOf(last)} the total goes from {showTotal(total, 0)} to{' '}
          {showTotal(total, last)}.
          {everythingOn &&
            ` With everything switched on it would be ${showTotal(everythingOn, last)}.`}
        </Text>
        {usedRates.length > 0 && (
          <Text size="sm" c="dimmed">
            {usedRates
              .map(
                ({ currency, perEuro, date }) =>
                  `1 EUR = ${perEuro} ${currency}, rate of ${showDate(date)}.`,
              )
              .join(' ')}
          </Text>
        )}
      </Stack>
    </Card>
  )
}

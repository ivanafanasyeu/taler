import { Paper, Text } from '@mantine/core'
import { showDate } from '../../helpers/dates.ts'
import type { Outlook } from '../../helpers/outlook.ts'
import type { LineColors } from '../../hooks/useLineColors.ts'
import { DayValues } from './DayValues.tsx'

const GAP = 12
const WIDTH = 250

export interface ChartPoint {
  day: number
  /** Both in pixels from the left side of the chart. */
  left: number
  width: number
}

interface ChartTooltipProps {
  point: ChartPoint
  outlook: Outlook
  colors: LineColors
}

export function ChartTooltip({ point, outlook, colors }: ChartTooltipProps) {
  const { day, left, width } = point
  const isOnRight = left < width / 2
  const room = (isOnRight ? width - left : left) - GAP
  const side = Math.max(0, width - room - Math.max(0, WIDTH - room))
  return (
    <Paper
      aria-hidden
      withBorder
      shadow="md"
      p="xs"
      pos="absolute"
      top={0}
      left={isOnRight ? side : undefined}
      right={isOnRight ? undefined : side}
      maw={WIDTH}
      style={{ pointerEvents: 'none', zIndex: 1 }}
      data-testid="chart-tooltip"
    >
      <Text size="sm" fw={600} mb={4}>
        {showDate(outlook.days[day] ?? '')}
      </Text>
      <DayValues compact outlook={outlook} colors={colors} day={day} />
    </Paper>
  )
}

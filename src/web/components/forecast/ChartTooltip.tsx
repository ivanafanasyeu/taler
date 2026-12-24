import { Paper, Text } from '@mantine/core'

const GAP = 12

export interface ChartPoint {
  day: number
  /** Both in pixels from the left side of the chart. */
  left: number
  width: number
}

interface ChartTooltipProps {
  point: ChartPoint
  date: string
  total: string
}

export function ChartTooltip({ point: { left, width }, date, total }: ChartTooltipProps) {
  const isOnRight = left < width / 2
  return (
    <Paper
      aria-hidden
      withBorder
      shadow="md"
      px="xs"
      py={4}
      pos="absolute"
      top={0}
      left={isOnRight ? left + GAP : undefined}
      right={isOnRight ? undefined : width - left + GAP}
      style={{ pointerEvents: 'none', zIndex: 1 }}
      data-testid="chart-tooltip"
    >
      <Text size="xs" c="dimmed">
        {date}
      </Text>
      <Text size="sm" fw={600}>
        {total}
      </Text>
    </Paper>
  )
}

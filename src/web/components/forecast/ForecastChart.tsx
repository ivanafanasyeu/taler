import dayjs from 'dayjs'
import { Box } from '@mantine/core'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import uPlot from 'uplot'
import { createConverter } from '../../../forecast/money.ts'
import { MAIN_CURRENCY } from '../../../shared/model.ts'
import { amountScale } from '../../helpers/amountScale.ts'
import { showDate } from '../../helpers/dates.ts'
import { showTotal, type Outlook } from '../../helpers/outlook.ts'
import type { LineColors } from '../../hooks/useLineColors.ts'
import { ChartTooltip, type ChartPoint } from './ChartTooltip.tsx'

const HEIGHT = 300
const DAY = 24 * 60 * 60
const MONTH = 28 * DAY
const YEAR = 365 * DAY
const DATE_STEPS = [1, 2, 3, 5, 7, 10, 15, 30, 60, 90, 120, 180, 365, 730, 1825, 3650].map(
  (days) => days * DAY,
)
const seconds = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000
const isoDay = (time: number) => new Date(time * 1000).toISOString().slice(0, 10)
const wholeUnits = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })

function dateLabels(times: number[], step: number) {
  let year = ''
  return times.map((time) => {
    const day = isoDay(time)
    const isNewYear = day.slice(0, 4) !== year
    year = day.slice(0, 4)
    if (step >= YEAR) return year
    const label = dayjs(day).format(step < MONTH ? 'D MMM' : 'MMM')
    return isNewYear ? `${label}\n${year}` : label
  })
}

function draw(element: HTMLElement, outlook: Outlook, colors: LineColors, onPoint: PointHandler) {
  const { days, total, everythingOn, accounts, usedRates } = outlook
  const { convert } = createConverter(usedRates)
  const units = (amounts: number[]) => amounts.map((cents) => cents / 100)
  const axis = {
    stroke: colors.text,
    grid: { stroke: colors.grid, width: 1 },
    ticks: { show: false },
    font: '12px system-ui, sans-serif',
  }
  const lines = [
    ...accounts.map(({ account, amounts }, i) => ({
      data: amounts.map((cents) => convert(cents, account.currency, MAIN_CURRENCY)),
      series: { stroke: colors.accounts[i], width: 1.5 },
    })),
    ...(everythingOn
      ? [
          {
            data: everythingOn.amounts,
            series: { stroke: colors.everythingOn, width: 2.5, dash: [6, 4] },
          },
        ]
      : []),
    { data: total.amounts, series: { stroke: colors.total, width: 2.5 } },
  ]
  const amounts = lines.flatMap(({ data }) => units(data))
  const marks = amountScale(
    amounts.reduce((a, b) => Math.min(a, b)),
    amounts.reduce((a, b) => Math.max(a, b)),
  )
  const times = days.map(seconds)
  const margin = times.length === 1 ? DAY : 0
  const dateRange: uPlot.Range.MinMax = [(times[0] ?? 0) - margin, (times.at(-1) ?? 0) + margin]
  const labels = marks.map((mark) => wholeUnits.format(mark))
  return new uPlot(
    {
      width: element.clientWidth,
      height: HEIGHT,
      tzDate: (time) => uPlot.tzDate(new Date(time * 1000), 'UTC'),
      legend: { show: false },
      cursor: { y: false, drag: { x: false, y: false }, points: { size: 8 } },
      scales: {
        x: {
          time: true,
          range: () => dateRange,
        },
        y: { range: [marks[0] ?? 0, marks.at(-1) ?? 1] },
      },
      axes: [
        {
          ...axis,
          space: 56,
          incrs: DATE_STEPS,
          values: (_, times, __, ___, step) => dateLabels(times, step),
        },
        {
          ...axis,
          size: 16 + 7.5 * Math.max(...labels.map(({ length }) => length)),
          splits: () => marks,
          values: () => labels,
        },
      ],
      series: [
        {},
        ...lines.map(({ series }) => ({ ...series, points: { show: days.length === 1 } })),
      ],
      hooks: {
        setCursor: [
          (chart) => {
            const day = chart.cursor.idx ?? null
            const left = chart.over.offsetLeft + chart.valToPos(chart.data[0][day ?? 0] ?? 0, 'x')
            onPoint(day === null ? null : { day, left, width: chart.width })
          },
        ],
      },
    },
    [times, ...lines.map(({ data }) => units(data))],
    element,
  )
}

type PointHandler = (point: ChartPoint | null) => void

interface ForecastChartProps {
  outlook: Outlook
  colors: LineColors
  day: number
  describeDay: (day: number) => string
  onPoint: (day: number | null) => void
}

export function ForecastChart({ outlook, colors, day, describeDay, onPoint }: ForecastChartProps) {
  const element = useRef<HTMLDivElement>(null)
  const chart = useRef<uPlot | null>(null)
  const colorKey = JSON.stringify(colors)
  const [point, setPoint] = useState<ChartPoint | null>(null)

  useEffect(() => {
    const parent = element.current
    if (!parent) return
    const showPoint: PointHandler = (next) => {
      setPoint((now) => (now?.day === next?.day && now?.left === next?.left ? now : next))
      onPoint(next?.day ?? null)
    }
    const plot = draw(parent, outlook, JSON.parse(colorKey) as LineColors, showPoint)
    chart.current = plot

    const followFinger = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return
      plot.setCursor({ left: event.clientX - plot.over.getBoundingClientRect().left, top: 0 })
    }
    plot.over.style.touchAction = 'pan-y'
    plot.over.addEventListener('pointerdown', followFinger)
    plot.over.addEventListener('pointermove', followFinger)

    const resize = new ResizeObserver(() =>
      plot.setSize({ width: parent.clientWidth, height: HEIGHT }),
    )
    resize.observe(parent)
    return () => {
      resize.disconnect()
      plot.destroy()
      showPoint(null)
    }
  }, [outlook, colorKey, onPoint])

  const hidePoint = () => chart.current?.setCursor({ left: -10, top: -10 })

  const last = outlook.days.length - 1
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') hidePoint()
    const page = Math.ceil(outlook.days.length / 12)
    const target = {
      ArrowLeft: day - 1,
      ArrowDown: day - 1,
      ArrowRight: day + 1,
      ArrowUp: day + 1,
      PageDown: day - page,
      PageUp: day + page,
      Home: 0,
      End: last,
    }[event.key]
    const plot = chart.current
    if (target === undefined || !plot) return
    event.preventDefault()
    const index = Math.max(0, Math.min(last, target))
    const left = plot.valToPos(plot.data[0][index] ?? 0, 'x')
    plot.setCursor({ left, top: 0 })
  }

  return (
    <Box pos="relative">
      <div
        ref={element}
        role="slider"
        tabIndex={0}
        aria-label="Day on the forecast chart, in euros"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={day}
        aria-valuetext={describeDay(day)}
        onKeyDown={onKeyDown}
        onBlur={hidePoint}
        className="mantine-focus-auto"
        style={{ minHeight: HEIGHT }}
      />
      {point && point.day <= last && (
        <ChartTooltip
          point={point}
          date={showDate(outlook.days[point.day] ?? '')}
          total={showTotal(outlook.total, point.day)}
        />
      )}
    </Box>
  )
}

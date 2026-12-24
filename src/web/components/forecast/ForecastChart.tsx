import dayjs from 'dayjs'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import uPlot from 'uplot'
import { createConverter } from '../../../forecast/money.ts'
import { MAIN_CURRENCY } from '../../../shared/model.ts'
import type { Outlook } from '../../helpers/outlook.ts'
import type { LineColors } from '../../hooks/useLineColors.ts'

const HEIGHT = 300
const MONTH = 28 * 24 * 60 * 60
const YEAR = 365 * 24 * 60 * 60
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
  return new uPlot(
    {
      width: element.clientWidth,
      height: HEIGHT,
      tzDate: (time) => uPlot.tzDate(new Date(time * 1000), 'UTC'),
      legend: { show: false },
      cursor: { y: false, drag: { x: false, y: false }, points: { size: 8 } },
      scales: { x: { time: true } },
      axes: [
        {
          ...axis,
          space: 56,
          values: (_, times, __, ___, step) => dateLabels(times, step),
        },
        {
          ...axis,
          size: 64,
          values: (_, amounts) => amounts.map((amount) => wholeUnits.format(amount)),
        },
      ],
      series: [
        {},
        ...lines.map(({ series }) => ({ ...series, points: { show: days.length === 1 } })),
      ],
      hooks: { setCursor: [(chart) => onPoint(chart.cursor.idx ?? null)] },
    },
    [days.map(seconds), ...lines.map(({ data }) => units(data))],
    element,
  )
}

type PointHandler = (day: number | null) => void

interface ForecastChartProps {
  outlook: Outlook
  colors: LineColors
  day: number
  describeDay: (day: number) => string
  onPoint: PointHandler
}

export function ForecastChart({ outlook, colors, day, describeDay, onPoint }: ForecastChartProps) {
  const element = useRef<HTMLDivElement>(null)
  const chart = useRef<uPlot | null>(null)
  const colorKey = JSON.stringify(colors)

  useEffect(() => {
    const parent = element.current
    if (!parent) return
    const plot = draw(parent, outlook, JSON.parse(colorKey) as LineColors, onPoint)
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
      onPoint(null)
    }
  }, [outlook, colorKey, onPoint])

  const last = outlook.days.length - 1
  const onKeyDown = (event: KeyboardEvent) => {
    const target = {
      ArrowLeft: day - 1,
      ArrowDown: day - 1,
      ArrowRight: day + 1,
      ArrowUp: day + 1,
      PageDown: day - 30,
      PageUp: day + 30,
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
      className="mantine-focus-auto"
      style={{ minHeight: HEIGHT }}
    />
  )
}

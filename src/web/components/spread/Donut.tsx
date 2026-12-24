import { categoryIconMap, noCategoryIcon } from '../../helpers/categoryIcons.ts'
import type { Slice } from '../../helpers/spread.ts'
import { useCategoryColors } from '../../hooks/useCategoryColors.ts'

const SIZE = 168
const CENTER = SIZE / 2
const THICKNESS = 30
const RADIUS = CENTER - THICKNESS / 2
const LENGTH = 2 * Math.PI * RADIUS
const GAP = 2
const ICON = 18

interface DonutProps {
  slices: Slice[]
  pointed: number | null
  onPoint: (slice: number | null) => void
}

/** Hidden from screen readers, because the list beside it says the same. */
export function Donut({ slices, pointed, onPoint }: DonutProps) {
  const colors = useCategoryColors()
  const gap = slices.length > 1 ? GAP : 0
  return (
    <svg aria-hidden width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
      {slices.map(({ category, share }, index) => {
        const before = slices.slice(0, index).reduce((sum, slice) => sum + slice.share, 0)
        const arc = share * LENGTH
        const middle = (before + share / 2) * 2 * Math.PI
        const Icon = category ? categoryIconMap[category.icon] : noCategoryIcon
        return (
          <g
            key={category?.id ?? 'none'}
            opacity={pointed === null || pointed === index ? 1 : 0.35}
            onPointerEnter={() => onPoint(index)}
            onPointerLeave={() => onPoint(null)}
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              pointerEvents="stroke"
              stroke={colors[category?.color ?? 'none']}
              strokeWidth={THICKNESS}
              strokeDasharray={`${Math.max(arc - gap, 1)} ${LENGTH}`}
              strokeDashoffset={-before * LENGTH}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
            {arc > ICON + 8 && (
              <Icon
                size={ICON}
                x={CENTER + RADIUS * Math.sin(middle) - ICON / 2}
                y={CENTER - RADIUS * Math.cos(middle) - ICON / 2}
                color="var(--mantine-color-body)"
                pointerEvents="none"
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

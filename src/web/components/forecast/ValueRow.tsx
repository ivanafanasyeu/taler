import { Group, Text } from '@mantine/core'
import type { ReactNode } from 'react'

interface ValueRowProps {
  color: string
  dashed?: boolean
  strong?: boolean
  compact?: boolean
  name: string
  value: string
  detail?: string | null
  children?: ReactNode
}

export function ValueRow({
  color,
  dashed,
  strong,
  compact,
  name,
  value,
  detail,
  children,
}: ValueRowProps) {
  return (
    <Group component="li" wrap="nowrap" gap="xs" align="baseline">
      <span
        aria-hidden
        style={{
          flex: 'none',
          width: 16,
          borderTop: `${strong ? 3 : 2}px ${dashed ? 'dashed' : 'solid'} ${color}`,
          transform: 'translateY(-4px)',
        }}
      />
      <Text
        size="sm"
        flex={1}
        miw={0}
        truncate={compact}
        fw={strong ? 600 : undefined}
        style={{ overflowWrap: 'anywhere' }}
      >
        {name}
      </Text>
      <Text
        size="sm"
        ta="right"
        fw={strong ? 600 : undefined}
        style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
        {detail && (
          <Text span size="xs" c="dimmed" display="block">
            {detail}
          </Text>
        )}
      </Text>
      {children}
    </Group>
  )
}

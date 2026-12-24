import { Group, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import type { Category } from '../../../shared/model.ts'
import { kindLabels, NO_CATEGORY } from '../../helpers/labels.ts'
import { formatEuros } from '../../helpers/money.ts'
import { showShare, totalOf, type Slice } from '../../helpers/spread.ts'
import { CategoryIcon } from '../categories/CategoryIcon.tsx'
import { Donut } from './Donut.tsx'

const numbers = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const

export function SpreadPart({ kind, slices }: { kind: Category['kind']; slices: Slice[] }) {
  const [pointed, setPointed] = useState<number | null>(null)
  const titleId = `${kind}-spread-title`
  const total = formatEuros(
    totalOf(slices),
    slices.some(({ isConverted }) => isConverted),
  )

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="baseline">
        <Title order={3} size="h4" id={titleId}>
          {kindLabels[kind]}
        </Title>
        {slices.length > 0 && <Text fw={600}>{total}</Text>}
      </Group>
      {slices.length === 0 ? (
        <Text c="dimmed">
          {kind === 'income' ? 'No income is' : 'No expenses are'} planned for these dates.
        </Text>
      ) : (
        <Group gap="lg" justify="center">
          <Donut slices={slices} pointed={pointed} onPoint={setPointed} />
          <Stack
            component="ul"
            aria-labelledby={titleId}
            gap={0}
            m={0}
            p={0}
            flex="1 1 240px"
            style={{ listStyle: 'none' }}
          >
            {slices.map(({ category, amount, share, isConverted }, index) => (
              <Group
                key={category?.id ?? 'none'}
                component="li"
                wrap="nowrap"
                gap="xs"
                py={4}
                opacity={pointed === null || pointed === index ? 1 : 0.5}
                onPointerEnter={() => setPointed(index)}
                onPointerLeave={() => setPointed(null)}
              >
                <CategoryIcon category={category} size={18} />
                <Text size="sm" flex={1} style={{ overflowWrap: 'anywhere' }}>
                  {category?.name ?? NO_CATEGORY}
                </Text>
                <Text size="sm" style={numbers}>
                  {formatEuros(amount, isConverted)}
                </Text>
                <Text size="sm" c="dimmed" w={40} ta="right" style={numbers}>
                  {showShare(share)}
                </Text>
              </Group>
            ))}
          </Stack>
        </Group>
      )}
    </Stack>
  )
}

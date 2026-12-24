import { Group, Radio } from '@mantine/core'
import type { ReactNode } from 'react'

interface ChoiceGridProps<Choice extends string> {
  label: string
  choices: readonly Choice[]
  names: Record<Choice, string>
  value: Choice
  onChange: (choice: Choice) => void
  children: (choice: Choice, isChosen: boolean) => ReactNode
}

export function ChoiceGrid<Choice extends string>({
  label,
  choices,
  names,
  value,
  onChange,
  children,
}: ChoiceGridProps<Choice>) {
  return (
    <Radio.Group
      label={label}
      description={names[value]}
      value={value}
      onChange={(choice) => onChange(choice as Choice)}
    >
      <Group gap={6} mt={6}>
        {choices.map((choice) => {
          const isChosen = choice === value
          return (
            <Radio.Card
              key={choice}
              value={choice}
              aria-label={names[choice]}
              tabIndex={isChosen ? 0 : -1}
              w={44}
              h={44}
              style={{
                display: 'grid',
                placeItems: 'center',
                ...(isChosen && {
                  borderColor: 'var(--mantine-color-text)',
                  boxShadow: 'inset 0 0 0 1px var(--mantine-color-text)',
                }),
              }}
            >
              {children(choice, isChosen)}
            </Radio.Card>
          )
        })}
      </Group>
    </Radio.Group>
  )
}

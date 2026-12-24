import { Card, Grid, Stack, Text, Title } from '@mantine/core'
import { showDate } from '../../helpers/dates.ts'
import type { Spread } from '../../helpers/spread.ts'
import { SpreadPart } from './SpreadPart.tsx'

export function SpreadCard({ spread }: { spread: Spread }) {
  return (
    <Card withBorder component="section" aria-labelledby="spread-title">
      <Stack>
        <Title order={2} size="h3" id="spread-title">
          By category
        </Title>
        <Grid gap="xl">
          {(['expense', 'income'] as const).map((kind) => (
            <Grid.Col key={kind} span={{ base: 12, md: 6 }}>
              <SpreadPart kind={kind} slices={spread[kind]} />
            </Grid.Col>
          ))}
        </Grid>
        <Text size="sm" c="dimmed">
          From {showDate(spread.from)} to {showDate(spread.until)}, without transfers and items that
          are switched off.
        </Text>
      </Stack>
    </Card>
  )
}

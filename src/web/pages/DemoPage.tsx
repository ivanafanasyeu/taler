import { Container, Group, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import { today } from '../helpers/dates.ts'
import { demoFinances } from '../api/demoFinances.ts'
import { FinancesPage } from './FinancesPage.tsx'
import { createMemoryApi } from '../api/memoryApi.ts'

export function DemoPage() {
  const [api] = useState(() => createMemoryApi(demoFinances(today())))
  return (
    <Container component="main" size="lg" py="xl">
      <Stack gap="lg">
        <Group justify="space-between" align="baseline">
          <Title order={1}>taler</Title>
          <Text size="sm" c="dimmed">
            Demo with invented data. Changes are lost when you reload.
          </Text>
        </Group>
        <FinancesPage api={api} />
      </Stack>
    </Container>
  )
}

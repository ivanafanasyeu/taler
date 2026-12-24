import { Container, Group, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import { today } from './finances/dates.ts'
import { demoFinances } from './finances/demoFinances.ts'
import { Finances } from './finances/Finances.tsx'
import { createMemoryApi } from './finances/memoryApi.ts'

export function Demo() {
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
        <Finances api={api} />
      </Stack>
    </Container>
  )
}

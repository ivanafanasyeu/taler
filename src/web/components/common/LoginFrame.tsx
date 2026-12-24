import { Container, Stack, Title } from '@mantine/core'
import type { ReactNode } from 'react'

export function LoginFrame({ children }: { children: ReactNode }) {
  return (
    <Container size="xs" py="xl">
      <Stack>
        <Title order={1}>taler</Title>
        {children}
      </Stack>
    </Container>
  )
}

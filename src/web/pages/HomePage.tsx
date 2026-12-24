import { Button, Container, Group, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import { SettingsPage } from './SettingsPage.tsx'

export function HomePage({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [page, setPage] = useState<'home' | 'settings'>('home')
  return (
    <Container size="sm" py="xl">
      <Stack>
        <Group justify="space-between">
          <Title order={1}>taler</Title>
          {page === 'home' ? (
            <Button variant="subtle" onClick={() => setPage('settings')}>
              Settings
            </Button>
          ) : (
            <Button variant="subtle" onClick={() => setPage('home')}>
              Back
            </Button>
          )}
        </Group>
        {page === 'home' ? (
          <Text c="dimmed">Nothing here yet.</Text>
        ) : (
          <SettingsPage onLoggedOut={onLoggedOut} />
        )}
      </Stack>
    </Container>
  )
}

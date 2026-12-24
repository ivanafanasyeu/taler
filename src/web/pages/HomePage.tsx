import { Box, Button, Container, Group, Stack, Title } from '@mantine/core'
import { useState } from 'react'
import { serverApi } from '../api/serverApi.ts'
import { FinancesPage } from './FinancesPage.tsx'
import { SettingsPage } from './SettingsPage.tsx'

export function HomePage({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [page, setPage] = useState<'home' | 'settings'>('home')
  const isHome = page === 'home'
  return (
    <Container component="main" size={isHome ? 'lg' : 'sm'} py="xl">
      <Stack gap="lg">
        <Group justify="space-between">
          <Title order={1}>taler</Title>
          <Button variant="subtle" onClick={() => setPage(isHome ? 'settings' : 'home')}>
            {isHome ? 'Settings' : 'Back'}
          </Button>
        </Group>
        {/* Stays mounted, so a switch that is still being saved can report a failure. */}
        <Box display={isHome ? undefined : 'none'}>
          <FinancesPage api={serverApi} />
        </Box>
        {!isHome && <SettingsPage onLoggedOut={onLoggedOut} />}
      </Stack>
    </Container>
  )
}

import { Box, Button, Container, Group, Stack, Text, Title } from '@mantine/core'
import { useRef, useState, type ReactNode } from 'react'
import type { FinancesApi } from '../api/FinancesApi.ts'
import { AccountsSection } from '../components/accounts/AccountsSection.tsx'
import { CategoriesSection } from '../components/categories/CategoriesSection.tsx'
import { WaitForFinances } from '../components/common/WaitForFinances.tsx'
import { useFinancesStore } from '../hooks/useFinancesStore.ts'
import { FinancesPage } from './FinancesPage.tsx'

interface HomePageProps {
  api: FinancesApi
  note?: string
  /** More settings below the accounts and categories. */
  children?: ReactNode
}

export function HomePage({ api, note, children }: HomePageProps) {
  const [page, setPage] = useState<'home' | 'settings'>('home')
  const finances = useFinancesStore(api)
  const pageButton = useRef<HTMLButtonElement>(null)
  const isHome = page === 'home'
  return (
    <Container component="main" size={isHome ? 'lg' : 'sm'} py="xl">
      <Stack gap="lg">
        <div>
          <Group justify="space-between">
            <Title order={1}>taler</Title>
            <Button
              ref={pageButton}
              variant="subtle"
              onClick={() => setPage(isHome ? 'settings' : 'home')}
            >
              {isHome ? 'Settings' : 'Back'}
            </Button>
          </Group>
          {note && (
            <Text size="sm" c="dimmed">
              {note}
            </Text>
          )}
        </div>
        {/* Stays mounted, so a switch that is still being saved can report a failure. */}
        <Box display={isHome ? undefined : 'none'}>
          <WaitForFinances finances={finances}>
            {(store) => (
              <FinancesPage
                store={store}
                onOpenAccounts={() => {
                  setPage('settings')
                  pageButton.current?.focus()
                }}
              />
            )}
          </WaitForFinances>
        </Box>
        {!isHome && (
          <>
            <WaitForFinances finances={finances}>
              {(store) => (
                <Stack gap="lg">
                  <AccountsSection store={store} />
                  <CategoriesSection store={store} />
                </Stack>
              )}
            </WaitForFinances>
            {children}
          </>
        )}
      </Stack>
    </Container>
  )
}

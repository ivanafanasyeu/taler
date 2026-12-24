import {
  Alert,
  Button,
  Center,
  Container,
  Group,
  Loader,
  MantineProvider,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { RouteResponse } from '../shared/api.ts'
import { call, onSessionEnded } from './api.ts'
import { LoginScreen, SetupScreen } from './LoginScreens.tsx'
import { Settings } from './Settings.tsx'
import { useAction } from './useAction.ts'

const Demo = lazy(async () => ({ default: (await import('./Demo.tsx')).Demo }))

type SessionState = RouteResponse<'getSession'>['state']

function Home({ onLoggedOut }: { onLoggedOut: () => void }) {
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
          <Settings onLoggedOut={onLoggedOut} />
        )}
      </Stack>
    </Container>
  )
}

function Loading() {
  return (
    <Center h="100dvh">
      <Loader />
    </Center>
  )
}

function Start() {
  const [state, setState] = useState<SessionState | null>(null)
  const load = useAction(async () => setState((await call('getSession')).state))

  useEffect(() => {
    onSessionEnded(() => setState('out'))
    load.run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (state === 'in') return <Home onLoggedOut={() => setState('out')} />
  if (state === 'out') return <LoginScreen onDone={() => setState('in')} />
  if (state === 'setup') return <SetupScreen onDone={() => setState('in')} />
  if (!load.error) {
    return <Loading />
  }
  return (
    <Container size="xs" py="xl">
      <Stack>
        <Alert color="red">{load.error}</Alert>
        <Button onClick={load.run}>Try again</Button>
      </Stack>
    </Container>
  )
}

export function App() {
  return (
    <MantineProvider defaultColorScheme="auto">
      <Suspense fallback={<Loading />}>
        {/^\/demo\/?$/.test(location.pathname) ? <Demo /> : <Start />}
      </Suspense>
    </MantineProvider>
  )
}

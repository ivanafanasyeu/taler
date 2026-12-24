import { Alert, Button, Container, MantineProvider, Stack } from '@mantine/core'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { RouteResponse } from '../shared/api.ts'
import { call, onSessionEnded } from './api/client.ts'
import { serverApi } from './api/serverApi.ts'
import { LoadingScreen } from './components/common/LoadingScreen.tsx'
import { useAction } from './hooks/useAction.ts'
import { HomePage } from './pages/HomePage.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'
import { SetupPage } from './pages/SetupPage.tsx'

// Vite drops the demo from the production build, so the live app has none.
const DemoPage =
  import.meta.env.MODE === 'production'
    ? null
    : lazy(async () => ({ default: (await import('./pages/DemoPage.tsx')).DemoPage }))

type SessionState = RouteResponse<'getSession'>['state']

function Start() {
  const [state, setState] = useState<SessionState | null>(null)
  const load = useAction(async () => setState((await call('getSession')).state))

  useEffect(() => {
    onSessionEnded(() => setState('out'))
    load.run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (state === 'in') {
    return (
      <HomePage api={serverApi}>
        <SettingsPage onLoggedOut={() => setState('out')} />
      </HomePage>
    )
  }
  if (state === 'out') return <LoginPage onDone={() => setState('in')} />
  if (state === 'setup') return <SetupPage onDone={() => setState('in')} />
  if (!load.error) {
    return <LoadingScreen />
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
      <Suspense fallback={<LoadingScreen />}>
        {DemoPage && /^\/demo\/?$/.test(location.pathname) ? <DemoPage /> : <Start />}
      </Suspense>
    </MantineProvider>
  )
}

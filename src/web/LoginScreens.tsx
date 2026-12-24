import { Alert, Button, Container, PasswordInput, Stack, Text, Title } from '@mantine/core'
import { useState, type ReactNode } from 'react'
import { logIn, setUp } from './passkeys.ts'
import { useAction } from './useAction.ts'

function Screen({ children }: { children: ReactNode }) {
  return (
    <Container size="xs" py="xl">
      <Stack>
        <Title order={1}>taler</Title>
        {children}
      </Stack>
    </Container>
  )
}

export function LoginScreen({ onDone }: { onDone: () => void }) {
  const login = useAction(
    async () => {
      await logIn()
      onDone()
    },
    { unauthorized: 'This passkey was not accepted.' },
  )
  return (
    <Screen>
      {login.error && <Alert color="red">{login.error}</Alert>}
      <Button size="md" loading={login.busy} onClick={login.run}>
        Log in with a passkey
      </Button>
    </Screen>
  )
}

export function SetupScreen({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const setup = useAction(
    async () => {
      await setUp(code.trim())
      onDone()
    },
    {
      forbidden: 'The setup code is wrong, or this is not the main address of the app.',
      conflict: 'This setup code was already used.',
    },
  )
  return (
    <Screen>
      <Text>
        Enter your setup code to create a passkey on this device. Any older passkeys stop working.
      </Text>
      {setup.error && <Alert color="red">{setup.error}</Alert>}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setup.run()
        }}
      >
        <Stack>
          <PasswordInput
            label="Setup code"
            autoComplete="off"
            required
            value={code}
            onChange={(event) => setCode(event.currentTarget.value)}
          />
          <Button type="submit" size="md" loading={setup.busy}>
            Create a passkey
          </Button>
        </Stack>
      </form>
    </Screen>
  )
}

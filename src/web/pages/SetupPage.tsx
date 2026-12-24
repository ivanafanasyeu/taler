import { Alert, Button, PasswordInput, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import { setUp } from '../api/passkeys.ts'
import { LoginFrame } from '../components/common/LoginFrame.tsx'
import { useAction } from '../hooks/useAction.ts'

export function SetupPage({ onDone }: { onDone: () => void }) {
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
    <LoginFrame>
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
    </LoginFrame>
  )
}

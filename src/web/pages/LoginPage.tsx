import { Alert, Button } from '@mantine/core'
import { logIn } from '../api/passkeys.ts'
import { LoginFrame } from '../components/common/LoginFrame.tsx'
import { useAction } from '../hooks/useAction.ts'

export function LoginPage({ onDone }: { onDone: () => void }) {
  const login = useAction(
    async () => {
      await logIn()
      onDone()
    },
    { unauthorized: 'This passkey was not accepted.' },
  )
  return (
    <LoginFrame>
      {login.error && <Alert color="red">{login.error}</Alert>}
      <Button size="md" loading={login.busy} onClick={login.run}>
        Log in with a passkey
      </Button>
    </LoginFrame>
  )
}

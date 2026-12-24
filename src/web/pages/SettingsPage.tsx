import { Alert, Button, Card, Group, Loader, Modal, Stack, Text, Title } from '@mantine/core'
import { useEffect, useState } from 'react'
import type { RouteResponse } from '../../shared/api.ts'
import { call } from '../api/client.ts'
import { addPasskey } from '../api/passkeys.ts'
import { today } from '../helpers/dates.ts'
import { saveFile } from '../helpers/saveFile.ts'
import { useAction } from '../hooks/useAction.ts'

type Passkey = RouteResponse<'listPasskeys'>[number]

const showDate = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { dateStyle: 'medium' })

export function SettingsPage({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null)
  const [toDelete, setToDelete] = useState<Passkey | null>(null)

  const load = useAction(async () => setPasskeys(await call('listPasskeys')))
  const add = useAction(async () => {
    const added = await addPasskey()
    setPasskeys((list) => [...(list ?? []), added])
  })
  const remove = useAction(async () => {
    if (!toDelete) return
    await call('deletePasskey', { params: { passkeyId: toDelete.id } })
    setPasskeys((list) => list?.filter(({ id }) => id !== toDelete.id) ?? null)
    setToDelete(null)
  })
  const exportData = useAction(async () =>
    saveFile(`taler-export-${today()}.json`, await call('exportData')),
  )
  const logOut = useAction(async () => {
    await call('logout')
    onLoggedOut()
  })
  const logOutEverywhere = useAction(async () => {
    await call('logoutEverywhere')
    onLoggedOut()
  })

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load.run, [])

  const error = load.error ?? add.error ?? logOut.error ?? logOutEverywhere.error

  return (
    <Stack>
      <Title order={2}>Passkeys</Title>
      {error && <Alert color="red">{error}</Alert>}
      {load.busy && <Loader />}
      {passkeys?.length === 1 && (
        <Alert color="yellow">Add a second passkey as a backup, in case you lose this one.</Alert>
      )}
      {passkeys?.map((passkey) => (
        <Card key={passkey.id} withBorder>
          <Group justify="space-between">
            <div>
              <Text>Added {showDate(passkey.createdAt)}</Text>
              <Text size="sm" c="dimmed">
                {passkey.lastUsedAt
                  ? `Last login ${showDate(passkey.lastUsedAt)}`
                  : 'Not used to log in yet'}
              </Text>
            </div>
            {passkeys.length > 1 && (
              <Button variant="subtle" color="red" onClick={() => setToDelete(passkey)}>
                Delete
              </Button>
            )}
          </Group>
        </Card>
      ))}
      <Group>
        <Button variant="default" loading={add.busy} onClick={add.run}>
          Add a passkey
        </Button>
      </Group>

      <Title order={2}>Your data</Title>
      {exportData.error && <Alert color="red">{exportData.error}</Alert>}
      <Group>
        <Button variant="default" loading={exportData.busy} onClick={exportData.run}>
          Export to a file
        </Button>
      </Group>

      <Title order={2}>Sessions</Title>
      <Group>
        <Button variant="default" loading={logOut.busy} onClick={logOut.run}>
          Log out
        </Button>
        <Button variant="default" loading={logOutEverywhere.busy} onClick={logOutEverywhere.run}>
          Log out on all devices
        </Button>
      </Group>

      <Modal
        opened={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Delete this passkey?"
      >
        <Stack>
          <Text>
            It can no longer log in. Devices that are logged in stay logged in until you log out on
            all devices.
          </Text>
          {remove.error && <Alert color="red">{remove.error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button color="red" loading={remove.busy} onClick={remove.run}>
              Delete passkey
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import type { RouteBody } from '../../shared/api.ts'
import { call } from './client.ts'

type Passkey = RouteBody<'login'>['passkey']

async function createPasskey(options: unknown) {
  const optionsJSON = options as PublicKeyCredentialCreationOptionsJSON
  return (await startRegistration({ optionsJSON })) as unknown as Passkey
}

export async function setUp(setupCode: string) {
  const options = await call('setupOptions', { body: { setupCode } })
  await call('setup', { body: { setupCode, passkey: await createPasskey(options) } })
}

export async function logIn() {
  const optionsJSON = (await call(
    'loginOptions',
  )) as unknown as PublicKeyCredentialRequestOptionsJSON
  const passkey = (await startAuthentication({ optionsJSON })) as unknown as Passkey
  await call('login', { body: { passkey } })
}

export async function addPasskey() {
  const passkey = await createPasskey(await call('addPasskeyOptions'))
  return call('addPasskey', { body: { passkey } })
}

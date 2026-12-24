import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { createClient } from '@libsql/client'
import { isoCBOR } from '@simplewebauthn/server/helpers'
import { createApp } from './app.ts'
import { sha256 } from './crypto.ts'
import { openDatabase } from './db/database.ts'
import { migrateDatabase } from './db/migrate.ts'

export const origin = 'https://taler.example'
export const setupCode = 'a-setup-code-for-tests'

const noNetwork: typeof fetch = () => Promise.reject(new Error('Tests have no network'))

export async function createTestApp({ url = ':memory:', fetch = noNetwork } = {}) {
  const db = openDatabase(createClient({ url }))
  await migrateDatabase(db)
  const withCode = (next: string | undefined) =>
    createApp({ db, origin, setupCodeHash: next && sha256(next), fetch })
  return { db, app: withCode(setupCode), withCode }
}

export type App = ReturnType<typeof createApp>

export class Browser {
  cookie = ''
  setCookie = ''
  app: App
  origin: string | null = origin
  ip = '192.0.2.1'

  constructor(app: App) {
    this.app = app
  }

  async send(method: string, path: string, body?: unknown) {
    const headers = new Headers({ 'x-real-ip': this.ip })
    if (this.origin) headers.set('Origin', this.origin)
    if (this.cookie) headers.set('Cookie', this.cookie)
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    const response = await this.app.request(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const cookie = response.headers.get('Set-Cookie')
    if (cookie !== null) {
      this.setCookie = cookie
      this.cookie = cookie.includes('Max-Age=0') ? '' : (cookie.split(';')[0] ?? '')
    }
    return response
  }

  async challenge(path: string, body?: unknown) {
    const response = await this.send('POST', path, body)
    return ((await response.json()) as { challenge: string }).challenge
  }

  async setup(passkey: SoftPasskey, code = setupCode, changes?: Changes) {
    const challenge = await this.challenge('/api/setup/options', { setupCode: code })
    return this.send('POST', '/api/setup', {
      setupCode: code,
      passkey: passkey.create(challenge, changes),
    })
  }

  async login(passkey: SoftPasskey, changes?: Changes) {
    const challenge = await this.challenge('/api/login/options')
    return this.send('POST', '/api/login', { passkey: passkey.get(challenge, changes) })
  }

  async addPasskey(passkey: SoftPasskey) {
    const challenge = await this.challenge('/api/passkeys/options')
    return this.send('POST', '/api/passkeys', { passkey: passkey.create(challenge) })
  }

  async state() {
    const response = await this.send('GET', '/api/session')
    return ((await response.json()) as { state: string }).state
  }
}

interface Changes {
  origin?: string
  rpID?: string
  userVerified?: boolean
}

export class SoftPasskey {
  readonly id = randomBytes(16)
  counter = 0
  private readonly keys = generateKeyPairSync('ec', { namedCurve: 'P-256' })

  create(challenge: string, changes: Changes = {}) {
    const { x = '', y = '' } = this.keys.publicKey.export({ format: 'jwk' })
    const publicKey = isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, new Uint8Array(Buffer.from(x, 'base64url'))],
        [-3, new Uint8Array(Buffer.from(y, 'base64url'))],
      ]),
    )
    const idLength = Buffer.alloc(2)
    idLength.writeUInt16BE(this.id.length)
    const authData = Buffer.concat([
      this.authData(0x40, changes),
      Buffer.alloc(16),
      idLength,
      this.id,
      publicKey,
    ])
    const attestationObject = isoCBOR.encode(
      new Map<string, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', new Uint8Array(authData)],
      ]) as Parameters<typeof isoCBOR.encode>[0],
    )
    return this.answer({
      clientDataJSON: this.clientData('webauthn.create', challenge, changes).toString('base64url'),
      attestationObject: Buffer.from(attestationObject).toString('base64url'),
      transports: ['internal'],
    })
  }

  get(challenge: string, changes: Changes = {}) {
    this.counter += 1
    const authData = this.authData(0, changes)
    const clientData = this.clientData('webauthn.get', challenge, changes)
    const signed = Buffer.concat([authData, createHash('sha256').update(clientData).digest()])
    return this.answer({
      clientDataJSON: clientData.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      signature: sign('sha256', signed, this.keys.privateKey).toString('base64url'),
    })
  }

  private answer(response: object) {
    const id = this.id.toString('base64url')
    return { id, rawId: id, type: 'public-key', clientExtensionResults: {}, response }
  }

  private clientData(type: string, challenge: string, changes: Changes) {
    return Buffer.from(JSON.stringify({ type, challenge, origin: changes.origin ?? origin }))
  }

  private authData(extraFlags: number, { rpID = 'taler.example', userVerified = true }: Changes) {
    const rest = Buffer.alloc(5)
    rest.writeUInt8(0x01 | (userVerified ? 0x04 : 0) | extraFlags)
    rest.writeUInt32BE(this.counter, 1)
    return Buffer.concat([createHash('sha256').update(rpID).digest(), rest])
  }
}

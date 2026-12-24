import { createHash, randomBytes } from 'node:crypto'

const code = randomBytes(24).toString('base64url')
const hash = createHash('sha256').update(code).digest('hex')

console.info(`Setup code, keep it in your password manager until you have used it:\n  ${code}\n`)
console.info(`Value for SETUP_CODE_HASH:\n  ${hash}`)

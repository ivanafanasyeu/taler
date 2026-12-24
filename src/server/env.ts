import { z } from 'zod'

export const hostedDatabaseSchema = z.object({
  DATABASE_URL: z
    .string()
    .regex(/^(libsql|https):\/\/[^?]+$/, 'Use a libsql:// or https:// address'),
  DATABASE_AUTH_TOKEN: z.string().min(1),
})

export const localDatabaseSchema = z.object({
  DATABASE_URL: z.string().startsWith('file:').default('file:taler.db'),
})

const originSchema = (protocol: 'http:' | 'https:') =>
  z.string().refine((value) => {
    const url = URL.parse(value)
    return url?.protocol === protocol && url.origin === value
  }, `Use ${protocol}// and the address, with nothing after it`)

const setupCodeHashSchema = z
  .union([z.literal(''), z.string().regex(/^[0-9a-f]{64}$/, 'Run pnpm setup-code to make one')])
  .optional()
  .transform((hash) => hash || undefined)

export const hostedEnvSchema = z.preprocess(
  (env: NodeJS.ProcessEnv) =>
    env.VERCEL_ENV === 'preview' && !env.APP_ORIGIN
      ? { ...env, APP_ORIGIN: `https://${env.VERCEL_BRANCH_URL ?? env.VERCEL_URL}` }
      : env,
  hostedDatabaseSchema.extend({
    APP_ORIGIN: originSchema('https:'),
    SETUP_CODE_HASH: setupCodeHashSchema,
  }),
)

export const localEnvSchema = localDatabaseSchema.extend({
  APP_ORIGIN: originSchema('http:').default('http://localhost:5173'),
  SETUP_CODE_HASH: setupCodeHashSchema,
})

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

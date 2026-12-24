import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'turso',
  casing: 'snake_case',
  schema: './src/server/db/schema.ts',
  out: './src/server/db/migrations',
})

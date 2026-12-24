import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const hosting = JSON.parse(readFileSync(new URL('vercel.json', import.meta.url), 'utf8')) as {
  headers: { headers: { key: string; value: string }[] }[]
}
const headers = Object.fromEntries(
  hosting.headers.flatMap((entry) => entry.headers.map(({ key, value }) => [key, value])),
)
const proxy = { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 8791}` }

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy },
  preview: { strictPort: true, proxy, headers },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'test/**/*.test.ts'],
  },
})

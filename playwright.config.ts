import { defineConfig } from '@playwright/test'
import { apiPort, origin } from './e2e/settings.ts'

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: origin, channel: 'chrome' },
  webServer: [
    {
      command: 'node e2e/server.ts',
      url: `http://127.0.0.1:${apiPort}/api/health`,
    },
    {
      command: `vite preview --port ${new URL(origin).port}`,
      url: origin,
      env: { API_PORT: apiPort },
    },
  ],
})

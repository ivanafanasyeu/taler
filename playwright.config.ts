import { defineConfig } from '@playwright/test'
import { sha256 } from './src/server/crypto.ts'
import { apiPort, origin, setupCode } from './e2e/settings.ts'

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: origin, channel: 'chrome' },
  webServer: [
    {
      command: 'node src/server/dev.ts',
      url: `http://127.0.0.1:${apiPort}/api/health`,
      env: {
        API_PORT: apiPort,
        APP_ORIGIN: origin,
        DATABASE_URL: 'file::memory:',
        SETUP_CODE_HASH: sha256(setupCode),
      },
    },
    {
      command: `vite preview --port ${new URL(origin).port}`,
      url: origin,
      env: { API_PORT: apiPort },
    },
  ],
})

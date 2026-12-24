// The local server. Vite forwards /api to it.
import { serve } from '@hono/node-server'
import { app } from './app.ts'

serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8791 })

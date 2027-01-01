import { defineConfig, devices } from '@playwright/test'

const api = process.env.E2E_API_URL || 'http://127.0.0.1:3300'
const app = process.env.E2E_APP_URL || 'http://127.0.0.1:5173'
const appPort = new URL(app).port || '5173'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: app,
    ...devices['Desktop Chrome'],
    headless: true,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node e2e/test-server.js',
      url: `${api}/health`,
      reuseExistingServer: false,
      timeout: 30000,
      env: { ...process.env, E2E_APP_ORIGIN: app },
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${appPort} --strictPort --bypass-lock`,
      url: app,
      reuseExistingServer: false,
      timeout: 30000,
      env: { ...process.env, VITE_API_URL: api },
    },
  ],
})

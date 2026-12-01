import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://localhost:8787', launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } },
  webServer: {
    command: 'npm run db:local && npm run dev -- --port 8787',
    url: 'http://localhost:8787/api/v1/health',
    timeout: 180000,
  },
})

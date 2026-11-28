import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:13000',
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    actionTimeout: 10_000,
  },
})

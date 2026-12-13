// Tier 4: end-to-end tests against the production build at phone size.
//   pnpm build && pnpm test:e2e
// See TESTING.md.
import { defineConfig } from '@playwright/test'
import { E2E_BASE_URL } from './tests/e2e/constants'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'off',
    // iPhone 12-15 size. deviceScaleFactor 2 keeps screenshots sharp for review.
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  projects: [{ name: 'phone-chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'tsx tests/e2e/server.ts',
    url: `${E2E_BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
  },
})

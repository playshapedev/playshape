// Tier 4: end-to-end tests against the production build at phone size.
//   pnpm build && pnpm test:e2e
// See TESTING.md.
import { defineConfig } from '@playwright/test'
import { E2E_BASE_URL, E2E_DESKTOP_BASE_URL, E2E_DESKTOP_PORT } from './tests/e2e/constants'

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
  projects: [
    // The phone server: login gate on.
    { name: 'phone-chromium', use: { browserName: 'chromium' } },
    // Like the desktop app: no login, so the cross-site API guard is the only
    // thing between template code and the API. Preview isolation runs here too.
    {
      name: 'desktop-gate-off',
      testMatch: 'previewIsolation.spec.ts',
      use: { browserName: 'chromium', baseURL: E2E_DESKTOP_BASE_URL },
    },
  ],
  webServer: [
    {
      command: 'tsx tests/e2e/server.ts',
      url: `${E2E_BASE_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
    },
    {
      command: 'tsx tests/e2e/server.ts',
      url: `${E2E_DESKTOP_BASE_URL}/api/health`,
      env: { E2E_GATE: 'off', E2E_PORT: String(E2E_DESKTOP_PORT), E2E_MOCK: '0' },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
    },
  ],
})

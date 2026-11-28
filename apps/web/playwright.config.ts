import { defineConfig, devices } from '@playwright/test'

/**
 * E2E runs against a production build served by `vite preview` (real service
 * worker, real Supabase backend). Set E2E_BASE_URL to test a deployed URL.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4173'
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure', serviceWorkers: 'allow', locale: 'bn-BD' },
  projects: [{ name: 'android-chrome', use: { ...devices['Pixel 7'] } }],
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: baseURL, reuseExistingServer: true, timeout: 180_000,
  },
})

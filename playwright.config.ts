import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (`npm run test:e2e`) against the running app, through a real
 * browser. Start the app first (README, Quick start). The demo accounts'
 * passwords are read from umpisa-test-be/.env.
 *   E2E_BASE_URL  the frontend (default http://localhost:3000)
 *   E2E_API_URL   the API (default http://localhost:3001)
 * The tests share one database, so they run one at a time.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Logs each demo account in once and saves its session (login is rate-limited).
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.ts/,
    },
  ],
});

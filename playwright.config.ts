import { defineConfig, devices } from '@playwright/test';

const isCi = process.env['CI'] !== undefined;

/** Runs against the production bundle, in the engine of Android and in the one every iPhone uses. */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  workers: isCi ? 2 : 4,
  // The machines that run this on GitHub draw the game without a graphics chip.
  timeout: isCi ? 120_000 : 60_000,
  // A page alone can take them longer to open than the usual five seconds.
  expect: { timeout: isCi ? 20_000 : 5_000 },
  reporter: 'list',
  // Only tests/e2e/offline.spec.ts lets the service worker in. It serves the game itself.
  use: { baseURL: 'http://localhost:4173', trace: 'on-first-retry', serviceWorkers: 'block' },
  projects: [
    { name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'phone-webkit', use: { ...devices['iPhone 13'] } },
  ],
  // Always builds. A server left running would quietly test whatever it was built from.
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 180_000 },
});

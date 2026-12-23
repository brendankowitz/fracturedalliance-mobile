import { defineConfig } from '@playwright/test';

/** Takes the pictures in the README, from the game as it is built. Run by hand: `npm run screenshots`. */
export default defineConfig({
  testDir: './tests/screenshots',
  testMatch: '*.shots.ts',
  workers: 3,
  timeout: 90_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174', browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  webServer: { command: 'npm run build && npm run preview -- --port 4174 --strictPort', url: 'http://localhost:4174', reuseExistingServer: false, timeout: 180_000 },
});

import { defineConfig } from '@playwright/test';

/** Takes the pictures in the README, from the game as it is built. Run by hand: `npm run screenshots`. */
export default defineConfig({
  testDir: './tests/screenshots',
  // The pictures lie next to it, so that one can be taken again without the others.
  outputDir: './test-results/run',
  projects: [{ name: 'shots', testMatch: '*.shots.ts' }, { name: 'rows', testMatch: '*.rows.ts', dependencies: ['shots'] }],
  workers: 3,
  timeout: 90_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174', browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  webServer: { command: 'npm run build && npm run preview -- --port 4174 --strictPort', url: 'http://localhost:4174', reuseExistingServer: false, timeout: 180_000 },
});

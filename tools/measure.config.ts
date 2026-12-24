import { defineConfig } from '@playwright/test';

/**
 * How fast the game draws: `npx playwright test -c tools/measure.config.ts`. One scene at a time, and best on a quiet machine.
 * PORT is where the build is served, and SCENES picks some, such as SCENES='raid|belt'.
 */
const port = process.env['PORT'] ?? '4174', scenes = process.env['SCENES'];
export default defineConfig({
  testDir: '.',
  testMatch: 'measure.bench.ts',
  outputDir: '../test-results',
  ...(scenes === undefined ? {} : { grep: new RegExp(scenes) }),
  workers: 1,
  timeout: 300_000,
  reporter: 'line',
  use: { baseURL: `http://localhost:${port}`, browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block' },
  webServer: { command: `npm run build && npm run preview -- --port ${port} --strictPort`, cwd: '..', url: `http://localhost:${port}`, reuseExistingServer: false, timeout: 180_000 },
});

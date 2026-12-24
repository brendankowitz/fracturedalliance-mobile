/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Relative, so that one build runs from a GitHub Pages folder, a local preview and an app's own files alike.
  base: './',
  plugins: [react(), tsconfigPaths()],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  test: {
    environment: 'jsdom',
    globals: true,
    // Whole contracts and a lint run take seconds, and a busy machine takes several times longer.
    testTimeout: 30_000,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/{lint,balance}/**/*.test.ts'],
  },
});

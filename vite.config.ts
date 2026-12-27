/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

/** Tells the service worker, once everything else is written, which files make up this release and what each must contain. Recorded voices are left out: they are fetched when somebody speaks, and are too big for every phone to keep. */
function listRelease(): Plugin {
  return {
    name: 'list-release', apply: 'build',
    writeBundle({ dir = 'dist' }) {
      const hash = (text: Buffer | string): Buffer => createHash('sha256').update(text).digest(), worker = join(dir, 'sw.js');
      const page = join(dir, 'index.html'), list = (): Record<string, string> => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name)).filter((path) => path !== worker && !path.endsWith('.mp3')).sort()
        .map((path) => [relative(dir, path).split(sep).join('/'), `sha256-${hash(readFileSync(path)).toString('base64')}`]));
      // The page says which release it is, so that it knows a new one from its own. A worker that was mended is a new one too.
      const version = hash(JSON.stringify(list()) + readFileSync(worker, 'utf8')).toString('hex').slice(0, 12);
      writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', `<head>\n    <meta name="release" content="${version}" />`));
      const release = { version, files: list() };
      writeFileSync(worker, readFileSync(worker, 'utf8').replace('__RELEASE__', () => JSON.stringify(release)));
    },
  };
}

export default defineConfig({
  // Relative, so that one build runs from a GitHub Pages folder, a local preview and an app's own files alike.
  base: './',
  plugins: [react(), tsconfigPaths(), listRelease()],
  build: {
    assetsInlineLimit: 0, chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: { index: 'index.html', sw: 'src/offline/worker.ts' },
      // A worker rules over the folder it is in, and is looked up by a name that never changes.
      output: { entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    // Whole contracts and a lint run take seconds, and a busy machine takes several times longer.
    testTimeout: 30_000,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/{lint,balance}/**/*.test.ts'],
  },
});

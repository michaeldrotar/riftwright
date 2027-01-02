/// <reference types="vitest/config" />
import { studio } from 'stay-put-games/local';
import { offline } from 'stubworks/offline';
import { defineConfig, type Plugin } from 'vite';

/** Serve /play, /privacy and /admin without a trailing slash, as the website does. */
const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => { if (req.url) req.url = req.url.replace(/^\/(play|privacy|admin|admin\/best|admin\/dev)(?=$|\?)/, '/$1/'); next(); };
const cleanUrls: Plugin = { name: 'clean-urls', configureServer: (s) => void s.middlewares.use(rewrite), configurePreviewServer: (s) => void s.middlewares.use(rewrite) };

export default defineConfig({
  plugins: [studio(), cleanUrls, offline({ pages: { '/play': 'play/index.html' } })],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: { setupFiles: 'tests/setup.ts' },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000, rolldownOptions: { input: ['index.html', 'play/index.html', 'privacy/index.html', 'admin/index.html', 'admin/best/index.html', 'admin/dev/index.html'] } },
});

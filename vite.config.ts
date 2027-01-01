/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

/** Serve /play, /privacy and /admin without a trailing slash, as the website does. */
const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => { if (req.url) req.url = req.url.replace(/^\/(play|privacy|admin|admin\/best|admin\/dev)(?=$|\?)/, '/$1/'); next(); };
const cleanUrls: Plugin = { name: 'clean-urls', configureServer: (s) => void s.middlewares.use(rewrite), configurePreviewServer: (s) => void s.middlewares.use(rewrite) };

export default defineConfig({
  plugins: [cleanUrls],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: { setupFiles: 'tests/setup.ts' },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000, rolldownOptions: { input: ['index.html', 'play/index.html', 'privacy/index.html', 'admin/index.html', 'admin/best/index.html', 'admin/dev/index.html'] } },
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative Pfade: dist/ läuft unverändert auf GitHub Pages und auf einem eigenen Webserver.
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
});

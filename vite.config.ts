import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative Pfade: dist/ läuft unverändert auf GitHub Pages und auf einem eigenen Webserver.
  base: './',
  plugins: [
    VitePWA({
      // Registriert wird in main.ts. Updates greifen beim nächsten Öffnen, nie mitten im Training.
      injectRegister: false,
      registerType: 'autoUpdate',
      manifest: {
        name: 'RepFactory',
        short_name: 'RepFactory',
        description: 'Incremental Game, das mit echten Fitnessübungen gesteuert wird.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#14171c',
        theme_color: '#14171c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // Auch Modelle und WASM, damit das Spiel ohne Internet läuft.
        globPatterns: ['**/*.{html,js,css,svg,png,wasm,task}'],
        maximumFileSizeToCacheInBytes: 20_000_000,
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});

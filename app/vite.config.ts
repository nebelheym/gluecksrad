import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// BASE is set by CI: '/gluecksrad/next/' until the switchover (see docs/ARCHITECTURE.md §7).
export default defineConfig({
  base: process.env.BASE ?? '/gluecksrad/next/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      filename: 'sw.js',
      manifestFilename: 'manifest.webmanifest',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Startklar',
        short_name: 'Startklar',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#fdf6ec',
        theme_color: '#c8641e',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        cacheId: 'startklar',
        cleanupOutdatedCaches: true,
        // App shell, fonts and all language files are cached on first visit (works offline after).
        globPatterns: ['**/*.{js,css,html,woff2,svg,webmanifest}'],
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});

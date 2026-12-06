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
      includeAssets: ['buffel/mascot.svg', 'buffel/icon-192.png', 'buffel/icon-512.png'],
      manifest: {
        name: 'Startklar',
        short_name: 'Startklar',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f4f1fb',
        theme_color: '#6c5ce7',
        icons: [
          { src: 'buffel/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'buffel/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'buffel/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'buffel/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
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

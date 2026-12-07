import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { fileNameFor, parseVocab, sectionFor, toBuffelCsv } from './src/content/vocab/core.ts';

const here = dirname(fileURLToPath(import.meta.url));
const OLD_IMAGES = resolve(here, '../images');
// BASE is set by CI; the app lives at the site root since the switchover (docs/ARCHITECTURE.md §7).
const BASE = process.env.BASE ?? '/gluecksrad/';

/**
 * Photo data of the old site (images/manifest.json, images/credits.json) as `virtual:photos`, so it is
 * bundled and cached by the service worker. The long source URLs of credits.json are dropped.
 * In dev/preview the photos themselves are served from ../images (CI copies them to images/).
 */
function photos(): Plugin {
  const ID = 'virtual:photos';
  const serve =
    (mount: string) => (req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const url = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
      if (!url.startsWith(mount)) return next();
      const file = join(OLD_IMAGES, url.slice(mount.length));
      if (!file.startsWith(OLD_IMAGES) || !existsSync(file) || !statSync(file).isFile())
        return next();
      res.setHeader(
        'Content-Type',
        file.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream',
      );
      createReadStream(file).pipe(res);
    };
  return {
    name: 'startklar-photos',
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      const manifest = JSON.parse(readFileSync(join(OLD_IMAGES, 'manifest.json'), 'utf8'));
      const raw = JSON.parse(readFileSync(join(OLD_IMAGES, 'credits.json'), 'utf8'));
      const credits: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(raw as Record<string, Record<string, string>>)) {
        credits[k] = { author: v?.author, source: v?.source, license: v?.license, page: v?.page };
      }
      return `export default ${JSON.stringify({ manifest, credits })}`;
    },
    configureServer(server) {
      server.middlewares.use(serve(`${BASE}images/`));
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve(`${BASE}images/`));
    },
  };
}

/**
 * Word lists as static files `words/<file>.csv` + `words/index.json` (Büffel import CSV, same files as the
 * "Learn the words in Büffel" button). GitHub Pages serves them with `Access-Control-Allow-Origin: *`,
 * so Büffel can fetch them by URL without any server of ours.
 */
function wordFiles(): Plugin {
  const vocabDir = join(here, 'src/content/vocab');
  const levelsDir = join(here, 'src/levels');
  return {
    name: 'flinki-word-files',
    generateBundle() {
      const index: { level: string; topic: string; title: string; count: number; file: string }[] =
        [];
      for (const f of readdirSync(levelsDir).filter((f) => f.endsWith('.json'))) {
        const level = JSON.parse(readFileSync(join(levelsDir, f), 'utf8')) as {
          id: string;
          label: string;
          topics: { id: string; lesson?: number; title: string }[];
        };
        const vocab = parseVocab(readFileSync(join(vocabDir, `${level.id}.txt`), 'utf8'));
        for (const topic of level.topics) {
          const words = vocab.get(topic.id) ?? [];
          if (words.length === 0) continue;
          const file = fileNameFor(level.id, topic.id);
          this.emitFile({
            type: 'asset',
            fileName: `words/${file}`,
            source: toBuffelCsv(words, sectionFor(level.label, topic), `Flinki ${level.label}`),
          });
          index.push({
            level: level.id,
            topic: topic.id,
            title: topic.title,
            count: words.length,
            file,
          });
        }
      }
      this.emitFile({
        type: 'asset',
        fileName: 'words/index.json',
        source: `${JSON.stringify(index, null, 2)}\n`,
      });
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    photos(),
    wordFiles(),
    VitePWA({
      registerType: 'prompt',
      filename: 'sw.js',
      manifestFilename: 'manifest.webmanifest',
      includeAssets: [
        'flinki/favicon.svg',
        'flinki/icon-180.png',
        'flinki/icon-192.png',
        'flinki/icon-512.png',
      ],
      manifest: {
        name: 'Flinki',
        short_name: 'Flinki',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#fbf6f0',
        theme_color: '#fbf6f0',
        icons: [
          { src: 'flinki/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'flinki/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'flinki/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'flinki/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cacheId: 'startklar',
        cleanupOutdatedCaches: true,
        // The old Glücksrad site (/old/) and the /next/ redirect stub have their own pages and service workers.
        navigateFallbackDenylist: [
          /\/old\//,
          /\/next\//,
          /\/privacy\.html/,
          /\/impressum\.html/,
          /\/words\//,
        ],
        // Removes the caches of the old site's service worker that this one replaced at the same URL.
        importScripts: ['legacy-cleanup.js'],
        // App shell, fonts and all language files are cached on first visit (works offline after).
        globPatterns: ['**/*.{js,css,html,woff2,svg,webmanifest}'],
        // 137 photos are not cached at install (first load on a phone stays light): they are cached as they are viewed
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.includes('/images/') && url.pathname.endsWith('.jpg'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'startklar-photos',
              expiration: { maxEntries: 200 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
  },
});

// Renders the PWA icons (Vite loads the TSX component) from the Flinki fox (greeting pose). Run: `node scripts/make-icons.ts` (needs Playwright's Chromium).
// "any": fox on the app background; "maskable": smaller, inside the 80 % safe zone. Output is committed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const OUT = join(import.meta.dirname, '../public/flinki');
const BG = '#fbf6f0';
mkdirSync(OUT, { recursive: true });
const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});
const { Flinki } = await vite.ssrLoadModule('/src/components/mascot/Flinki.tsx');
const fox = renderToStaticMarkup(createElement(Flinki, { pose: 'greeting', size: 64 }));
await vite.close();
// browser tab icon: the fox itself on a transparent background
writeFileSync(
  join(OUT, 'favicon.svg'),
  fox
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace(/ (width|height)="64"/g, ''),
);
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
for (const v of [
  { name: 'icon', share: 0.8 },
  { name: 'icon-maskable', share: 0.6 },
]) {
  for (const px of v.name === 'icon' ? [180, 192, 512] : [192, 512]) {
    const page = await browser.newPage({ viewport: { width: px, height: px } });
    await page.setContent(
      `<body style="margin:0;background:${BG};display:grid;place-items:center;width:${px}px;height:${px}px">${fox.replace('width="64" height="64"', `width="${Math.round(px * v.share)}" height="${Math.round(px * v.share)}"`)}</body>`,
    );
    await page.screenshot({ path: join(OUT, `${v.name}-${px}.png`) });
    await page.close();
  }
}
await browser.close();

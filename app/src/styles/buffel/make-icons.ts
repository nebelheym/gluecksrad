// Derived from Büffel (https://github.com/hatnerz/project-deutsch), Required Notice: Copyright (c) 2026 Vladyslav Tsvyk.
// Licensed under PolyForm Noncommercial 1.0.0 — https://polyformproject.org/licenses/noncommercial/1.0.0
// See THIRD_PARTY_NOTICES.md.
// Generates PWA icons from the mockup bison (docs/design/mockup/More.dc.html). Run: pnpm --filter @buffel/web icons
// "any" — bison on the app background; "maskable" — smaller, inside the 80 % safe zone. Output is committed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../public/icons');
const BG = '#F4F1FB'; // token «Фон»

const BISON = `
  <path d="M14 24C5 22 3 13 7 8c1 7 5 10 11 11z" fill="#EADFC8"/>
  <path d="M50 24c9-2 11-11 7-16-1 7-5 10-11 11z" fill="#EADFC8"/>
  <ellipse cx="32" cy="34" rx="18" ry="17" fill="#8B5E3C"/>
  <ellipse cx="32" cy="22" rx="11" ry="6" fill="#6E4529"/>
  <ellipse cx="32" cy="43" rx="11" ry="8" fill="#C99C74"/>
  <circle cx="25" cy="32" r="2.6" fill="#1F1B2E"/>
  <circle cx="39" cy="32" r="2.6" fill="#1F1B2E"/>
  <circle cx="25.8" cy="31.2" r=".8" fill="#fff"/>
  <circle cx="39.8" cy="31.2" r=".8" fill="#fff"/>
  <circle cx="28.5" cy="43" r="1.7" fill="#6E4529"/>
  <circle cx="35.5" cy="43" r="1.7" fill="#6E4529"/>`;

/** The bison spans x 3…61, y 8…51 of its 64×64 box; centre it and scale to `share` of the icon width. */
function svg(share: number): string {
  const scale = (64 * share) / 58;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${BG}"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -29.5)">${BISON}</g>
</svg>`;
}

mkdirSync(OUT, { recursive: true });
const variants = [
  { name: 'icon', share: 0.84 },
  { name: 'icon-maskable', share: 0.62 },
];
for (const { name, share } of variants) {
  for (const size of [192, 512]) {
    const png = new Resvg(svg(share), { fitTo: { mode: 'width', value: size } }).render().asPng();
    const file = join(OUT, `${name}-${size}.png`);
    writeFileSync(file, png);
    console.log(`${file} ${png.length} B`);
  }
}

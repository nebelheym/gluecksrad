import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const base = readFileSync(new URL('./buffel/styles.css', import.meta.url), 'utf8');

/** `--color-x: #rrggbb;` pairs of one CSS block. */
const vars = (block: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g))
    out[m[1] as string] = (m[2] as string).toLowerCase();
  return out;
};
const rootBlock = /:root\s*\{[^}]*--color-accent:[^}]*\}/.exec(css)?.[0] ?? '';
const projectorBlock = /:root\[data-scale="projector"\]\s*\{[^}]*\}/.exec(css)?.[0] ?? '';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// text colour on background, all used together in the app (normal text needs 4.5:1)
const PAIRS: [string, string][] = [
  ['ink', 'bg'],
  ['ink', 'surface'],
  ['ink-2', 'surface'],
  ['ink-2', 'bg'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['white', 'accent'],
  ['white', 'tile-blue'],
  ['white', 'tile-green'],
  ['white', 'tile-purple'],
  ['white', 'tile-amber'],
  ['accent', 'surface'],
  ['accent', 'bg'],
  ['accent', 'accent-soft'],
  ['again', 'again-bg'],
  ['good', 'good-bg'],
  ['hard', 'hard-bg'],
  ['easy', 'easy-bg'],
  ['label', 'label-bg'],
  ['plural-only', 'plural-only-bg'],
  ['die', 'surface'],
  ['der', 'surface'],
  ['das', 'surface'],
  ['pl', 'surface'],
];

describe('Flinki palette: WCAG AA (4.5:1)', () => {
  const normal = { ...vars(base), ...vars(rootBlock) };
  const projector = { ...normal, ...vars(projectorBlock) };
  for (const [name, tokens] of [
    ['normal mode', normal],
    ['projector mode', projector],
  ] as const) {
    describe(name, () => {
      for (const [fg, bg] of PAIRS) {
        it(`${fg} on ${bg}`, () => {
          const f = tokens[fg];
          const b = tokens[bg];
          expect(f, fg).toBeTruthy();
          expect(b, bg).toBeTruthy();
          expect(ratio(f as string, b as string)).toBeGreaterThanOrEqual(4.5);
        });
      }
    });
  }

  it('accent is orange and the neutrals are warm', () => {
    const hue = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
        number,
        number,
        number,
      ];
      return { r, g, b };
    };
    const a = hue(normal.accent as string);
    expect(a.r).toBeGreaterThan(a.g);
    expect(a.g).toBeGreaterThan(a.b);
    const bg = hue(normal.bg as string);
    expect(bg.r).toBeGreaterThanOrEqual(bg.b);
  });
});

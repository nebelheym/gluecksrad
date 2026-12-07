/**
 * Word lists per lesson/topic for the "Learn words in Büffel" button.
 * Own word lists (not copied from a textbook), reviewed: false until Сергей's weekly German check.
 * Source format: `# <topicId>` headers, then lines `german | plural | ru | en` (see vocab.test.ts).
 * Output format: Büffel full import CSV (IMP-01 of github.com/hatnerz/project-deutsch, docs/spec/import.md);
 * only the format is used here, none of Büffel's code.
 */
const files = import.meta.glob<string>('./*.txt', {
  eager: true,
  query: '?raw',
  import: 'default',
});

export interface VocabEntry {
  type: 'word' | 'phrase';
  german: string;
  pos: string;
  gender: string;
  plural: string;
  reflexive: boolean;
  translations: string[];
}

const ARTICLES = ['der', 'die', 'das'];

/** One source line → one entry; `null` for blank/comment lines. */
export function parseLine(line: string): VocabEntry | null {
  const raw = line.trim();
  if (!raw) return null;
  const parts = raw.split('|').map((p) => p.trim());
  if (parts.length < 4) throw new Error(`vocab line needs 4 columns: ${line}`);
  let german = parts[0] as string;
  const plural = parts[1] as string;
  const translations = [parts[2], parts[3]].filter((x): x is string => !!x);
  let type: VocabEntry['type'] = 'word';
  let pos = '';
  let gender = '';
  let reflexive = false;
  if (german.startsWith('~ ')) {
    type = 'phrase';
    german = german.slice(2).trim();
  } else {
    const [first, ...rest] = german.split(/\s+/);
    if (ARTICLES.includes(first as string) && rest.length > 0) {
      gender = first as string;
      pos = 'noun';
      german = rest.join(' ');
    } else if (first === 'sich' && rest.length === 1) {
      reflexive = true;
      pos = 'verb';
      german = rest[0] as string;
    } else if (/\s/.test(german) || german.includes('…')) {
      type = 'phrase';
    }
  }
  return { type, german, pos, gender, plural, reflexive, translations };
}

/** Topic id → entries, for one level file. */
export function parseVocab(text: string): Map<string, VocabEntry[]> {
  const out = new Map<string, VocabEntry[]>();
  let current: VocabEntry[] | null = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('# ')) {
      current = [];
      out.set(line.slice(2).trim(), current);
      continue;
    }
    const e = parseLine(line);
    if (e && current) current.push(e);
  }
  return out;
}

const byLevel = new Map<string, Map<string, VocabEntry[]>>();
for (const [path, text] of Object.entries(files)) {
  const id = path.replace(/^\.\//, '').replace(/\.txt$/, '');
  byLevel.set(id, parseVocab(text));
}

export const getVocab = (levelId: string, topicId: string): VocabEntry[] =>
  byLevel.get(levelId)?.get(topicId) ?? [];

export const vocabTopicIds = (levelId: string): string[] => [
  ...(byLevel.get(levelId)?.keys() ?? []),
];

const HEADER = [
  'type',
  'german',
  'pos',
  'gender',
  'plural',
  'reflexive',
  'translations',
  'section',
  'tags',
];

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV in Büffel's full import format (IMP-01); one file = one section (IMP-02). */
export function toBuffelCsv(entries: VocabEntry[], section: string, tag: string): string {
  const rows = entries.map((e) =>
    [
      e.type,
      e.german,
      e.pos,
      e.gender,
      e.plural,
      e.reflexive ? '1' : '',
      e.translations.join(' | '),
      section,
      tag,
    ]
      .map(cell)
      .join(','),
  );
  return `﻿${[HEADER.join(','), ...rows].join('\n')}\n`;
}

export const fileNameFor = (levelId: string, topicId: string) => `flinki-${levelId}-${topicId}.csv`;

export * from './core.ts';

import { parseVocab, type VocabEntry } from './core.ts';

const files = import.meta.glob<string>('./*.txt', {
  eager: true,
  query: '?raw',
  import: 'default',
});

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

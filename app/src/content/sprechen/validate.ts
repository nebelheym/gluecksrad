import type { PhotoManifest, RedemittelContent, SprechenContent } from './types';

const GROUPS = ['vorschlagen', 'zustimmen', 'ablehnen', 'nachfragen', 'zusammenfassen'] as const;

/** Returns a list of problems; empty = content is valid. Run by the tests, which CI runs before the build. */
export function validateContent(c: SprechenContent, manifest: PhotoManifest): string[] {
  const errors: string[] = [];
  const text = (v: unknown, where: string) => {
    if (typeof v !== 'string' || !v.trim()) errors.push(`${where}: empty text`);
  };
  const unique = (ids: string[], where: string) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`${where}: duplicate id ${id}`);
      seen.add(id);
    }
  };

  const points = new Set(c.teil1.leitpunkte.map((p) => p.id));
  if (c.teil1.leitpunkte.length !== 6) errors.push('teil1: exactly 6 Leitpunkte expected');
  for (const p of c.teil1.leitpunkte) text(p.text, `teil1 ${p.id}`);
  unique(
    [...c.teil1.leitpunkte, ...c.teil1.zusatzfragen].map((x) => x.id),
    'teil1',
  );
  for (const q of c.teil1.zusatzfragen) {
    text(q.text, `teil1 ${q.id}`);
    if (!points.has(q.leitpunkt)) errors.push(`teil1 ${q.id}: unknown Leitpunkt ${q.leitpunkt}`);
    if (typeof q.reviewed !== 'boolean') errors.push(`teil1 ${q.id}: reviewed must be a boolean`);
  }

  if (c.teil2.einleitung.length === 0) errors.push('teil2: einleitung is empty');
  for (const [i, e] of c.teil2.einleitung.entries()) text(e, `teil2 einleitung[${i}]`);
  unique(
    c.teil2.themen.map((x) => x.id),
    'teil2',
  );
  for (const th of c.teil2.themen) {
    text(th.title, `teil2 ${th.id}`);
    const set = manifest[th.photoSet];
    if (!set)
      errors.push(`teil2 ${th.id}: photo set ${th.photoSet} is not in images/manifest.json`);
    else if (set.files.length < 2) errors.push(`teil2 ${th.id}: a pair needs at least 2 photos`);
    if (th.fragen.length === 0) errors.push(`teil2 ${th.id}: no questions`);
    for (const f of th.fragen) text(f, `teil2 ${th.id} frage`);
  }

  unique(
    c.teil3.situationen.map((x) => x.id),
    'teil3',
  );
  for (const s of c.teil3.situationen) {
    text(s.title, `teil3 ${s.id}`);
    text(s.aufgabe, `teil3 ${s.id} aufgabe`);
    if (s.leitpunkte.length < 4 || s.leitpunkte.length > 5)
      errors.push(`teil3 ${s.id}: 4-5 Leitpunkte expected, got ${s.leitpunkte.length}`);
    for (const p of s.leitpunkte) text(p, `teil3 ${s.id} punkt`);
  }

  if (c.textThemen.themen.length === 0) errors.push('textThemen: empty');
  if (new Set(c.textThemen.themen).size !== c.textThemen.themen.length)
    errors.push('textThemen: duplicate topic');
  for (const th of c.textThemen.themen) text(th, 'textThemen');
  if (typeof c.textThemen.reviewed !== 'boolean')
    errors.push('textThemen: reviewed must be a boolean');

  const r: RedemittelContent = c.redemittel;
  for (const g of GROUPS) {
    if (!Array.isArray(r[g]) || r[g].length === 0) errors.push(`redemittel: group ${g} is empty`);
    else for (const x of r[g]) text(x, `redemittel ${g}`);
  }
  return errors;
}

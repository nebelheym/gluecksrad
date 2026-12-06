import type { HoerenSet } from '../../content/hoeren';

/** For the attempt log: a Hören set looks like any other set (id, version, questions). */
export const setLikeOf = (set: HoerenSet) => ({
  id: set.id,
  version: set.version,
  questions: set.teile.flatMap((t) => t.items.map((i) => ({ id: i.id }))),
});

// Fur colours live apart from the drawing so that the profile store can use them without an import cycle.
export const ORANGE = '#E8590C';
export const ORANGE_DARK = '#B8430A';

/** PRF-01: fur colours of the profile avatar, [fur, dark]. 0 = the classic orange Flinki. */
export const FLINKI_FURS: readonly (readonly [string, string])[] = [
  [ORANGE, ORANGE_DARK],
  ['#C0392B', '#8E2A1F'],
  ['#D4A017', '#9C7610'],
  ['#8D6E63', '#5D4037'],
  ['#90A4AE', '#607D8B'],
  ['#5C6BC0', '#3949AB'],
  ['#26A69A', '#00796B'],
  ['#AB47BC', '#7B1FA2'],
];

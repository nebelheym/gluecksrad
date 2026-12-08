import type { TFunction } from 'i18next';

type Kind = 'yes' | 'teach' | 'cheer' | 'proud' | 'teacher';

/** A kind line from the fox; `n` rotates the wording so it does not repeat on every answer. */
export function say(t: TFunction, kind: Kind, n = 0): string {
  const k = (n % 3) as 0 | 1 | 2;
  const keys = {
    yes: ['mascot.say.right0', 'mascot.say.right1', 'mascot.say.right2'],
    teach: ['mascot.say.teach0', 'mascot.say.teach1', 'mascot.say.teach2'],
    cheer: ['mascot.say.cheer0', 'mascot.say.cheer1', 'mascot.say.cheer2'],
    proud: ['mascot.say.proud0', 'mascot.say.proud1', 'mascot.say.proud2'],
    teacher: ['mascot.say.teacher0', 'mascot.say.teacher1', 'mascot.say.teacher2'],
  } as const;
  return t(keys[kind][k]);
}

/** The line for the result of a round, matching `poseForScore`. */
export function sayResult(t: TFunction, score: number, total: number): string {
  const r = total > 0 ? score / total : 0;
  return say(t, r >= 0.9 ? 'cheer' : r >= 0.5 ? 'proud' : 'teacher', total);
}

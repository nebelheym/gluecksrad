/** LSN-08: where a learner stopped in a run, kept on this device only (key `startklar_resume`). */
export interface ResumePoint {
  /** index of the next question/step to show */
  idx: number;
  /** points scored so far in this run */
  score: number;
  /** number of steps in the run when saved; a changed length makes the point stale */
  n: number;
}

export const RESUME_KEY = 'startklar_resume';

type Store = Record<string, ResumePoint & { at: string }>;

const read = (storage: Storage): Store => {
  try {
    const v = JSON.parse(storage.getItem(RESUME_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Store) : {};
  } catch {
    return {};
  }
};

const write = (storage: Storage, s: Store) => {
  try {
    storage.setItem(RESUME_KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked: resuming is a convenience, never an error
  }
};

const valid = (p: Partial<ResumePoint> | undefined, n: number): p is ResumePoint =>
  !!p &&
  Number.isInteger(p.idx) &&
  Number.isFinite(p.score) &&
  p.n === n &&
  (p.idx as number) > 0 &&
  (p.idx as number) < n;

/** The saved point of a run, if it is still usable for a run of `n` steps. */
export function loadResume(
  key: string,
  n: number,
  storage: Storage = localStorage,
): ResumePoint | null {
  const p = read(storage)[key];
  return valid(p, n) ? { idx: p.idx, score: p.score, n: p.n } : null;
}

/** Saves the point, or clears it when the run is finished (idx ≥ n). */
export function saveResume(key: string, p: ResumePoint, storage: Storage = localStorage): void {
  const s = read(storage);
  if (p.idx >= p.n) delete s[key];
  else s[key] = { ...p, at: new Date().toISOString() };
  write(storage, s);
}

export function clearResume(key: string, storage: Storage = localStorage): void {
  const s = read(storage);
  if (key in s) {
    delete s[key];
    write(storage, s);
  }
}

/** Keys of full runs (not "mistakes" rounds, not the random lesson test). */
export const setRunKey = (setId: string, version: number) => `set:${setId}@${version}`;
export const topicRunKey = (lessonId: string, version: number, topicId: string) =>
  `lesson:${lessonId}@${version}/${topicId}`;

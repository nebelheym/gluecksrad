import { lessonFor, lessons } from '../../content/lessons';
import { type QuestionSet, questionSets } from '../../content/questions';
import { FALLBACK_LEVEL, getLevel, type LevelId, levels } from '../../levels';
import { coveredQuestions, isCovered } from '../lessons/session';

/** Latest version of every set (older versions stay for old Blooket reports, QST-06). */
export const latest = (): QuestionSet[] =>
  questionSets.filter((s) => !questionSets.some((o) => o.id === s.id && o.version > s.version));

/**
 * Per topic of a level: its lesson (LSN-03) and the sets still shown as sets. A set whose
 * questions all live in lessons is shown only through them (LSN-07.3); sets that no topic
 * lists yet go to "other" of the fallback level.
 */
export function topicsFor(levelId: LevelId, all: QuestionSet[]) {
  const covered = coveredQuestions(lessons, questionSets);
  const sets = all.filter((s) => !isCovered(s, covered));
  const listed = new Set(levels.flatMap((l) => l.topics.flatMap((x) => x.sets)));
  const level = getLevel(levelId);
  const rows = (level?.topics ?? []).map((tp) => ({
    topic: tp,
    lesson: lessonFor(levelId, tp.lesson),
    sets: tp.sets.map((id) => sets.find((s) => s.id === id)).filter((s): s is QuestionSet => !!s),
  }));
  const rest = levelId === FALLBACK_LEVEL ? sets.filter((s) => !listed.has(s.id)) : [];
  return { rows, rest };
}

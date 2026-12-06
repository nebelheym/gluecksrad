import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { questionSets } from '../../content/questions';
import { openDb } from './db';
import {
  attemptCount,
  attemptsFor,
  exportLog,
  importLog,
  latestByQuestion,
  recordAttempt,
  summarize,
  wipeAllData,
  wrongQuestionIds,
} from './log';
import { buildSession, correctPosition, judge, shuffle } from './session';

const set = questionSets[0]!;
const ids = set.questions.map((q) => q.id);
let n = 0;
const fresh = () => openDb(`test-${++n}`);
const tick = () => new Promise((r) => setTimeout(r, 2));

const add = async (
  db: ReturnType<typeof fresh>,
  qid: string,
  correct: boolean,
  version = set.version,
) => {
  await recordAttempt(
    { setId: set.id, setVersion: version, questionId: qid, answer: '1', correct },
    'dev',
    db,
  );
  await tick();
};

describe('attempt log (QST-07)', () => {
  let db: ReturnType<typeof fresh>;
  beforeEach(() => {
    db = fresh();
  });

  it('writes and reads attempts with the required fields', async () => {
    const a = await recordAttempt(
      { setId: set.id, setVersion: 1, questionId: ids[0]!, answer: '2', correct: true },
      'device-1',
      db,
    );
    expect(Object.keys(a).sort()).toEqual(
      [
        'answer',
        'correct',
        'createdAt',
        'deviceId',
        'id',
        'questionId',
        'setId',
        'setVersion',
      ].sort(),
    );
    const read = await attemptsFor(set, db);
    expect(read).toHaveLength(1);
    expect(read[0]).toMatchObject({ deviceId: 'device-1', answer: '2', correct: true });
    expect(await attemptCount(db)).toBe(1);
  });

  it('repeat mistakes: the latest answer decides', async () => {
    await add(db, ids[0]!, false);
    await add(db, ids[1]!, false);
    await add(db, ids[2]!, true);
    await add(db, ids[1]!, true); // fixed later
    await add(db, ids[3]!, false);
    const all = await attemptsFor(set, db);
    expect(wrongQuestionIds(set, all)).toEqual([ids[0], ids[3]]);
    expect(summarize(set, all)).toEqual({ total: 30, answered: 4, correct: 2 });
    expect(latestByQuestion(all).get(ids[1]!)?.correct).toBe(true);
  });

  it('attempts of another set version do not count', async () => {
    await add(db, ids[0]!, false, 1);
    const v2 = { ...set, version: 2 };
    expect(wrongQuestionIds(v2, await db.attempts.toArray())).toEqual([]);
    expect(summarize(v2, await db.attempts.toArray()).answered).toBe(0);
    expect(wrongQuestionIds(set, await db.attempts.toArray())).toEqual([ids[0]]);
  });

  it('survives reopening the database (reload)', async () => {
    await add(db, ids[0]!, true);
    const name = db.name;
    db.close();
    const again = openDb(name);
    expect(await attemptCount(again)).toBe(1);
  });

  it('export, wipe, import restores everything without duplicates', async () => {
    await add(db, ids[0]!, true);
    await add(db, ids[1]!, false);
    const file = await exportLog(db);
    expect(await importLog(file, db)).toBe(0); // already there: no duplicates
    expect(await attemptCount(db)).toBe(2);
    const other = fresh();
    expect(await importLog(file, other)).toBe(2);
    expect(await importLog(file, other)).toBe(0);
    expect((await other.attempts.toArray()).map((a) => a.id).sort()).toEqual(
      (await db.attempts.toArray()).map((a) => a.id).sort(),
    );
  });

  it('import rejects a foreign file', async () => {
    await expect(importLog('{"hello":1}', db)).rejects.toThrow();
    await expect(importLog('nope', db)).rejects.toThrow();
  });

  it('wipe empties the log and removes only startklar_* keys', async () => {
    await add(db, ids[0]!, true);
    const data = new Map([
      ['startklar_v1', 'x'],
      ['startklar_lang', 'ru'],
      ['gluecksrad_v5', 'old'],
    ]);
    const storage = {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    await wipeAllData(db, storage);
    expect([...data.keys()]).toEqual(['gluecksrad_v5']);
    const reopened = openDb(db.name);
    expect(await attemptCount(reopened)).toBe(0);
  });
});

describe('shuffled options', () => {
  it('shuffle keeps all elements', () => {
    expect(shuffle([0, 1, 2, 3]).sort()).toEqual([0, 1, 2, 3]);
  });
  it('answer number refers to the original order', () => {
    // reverse order: display position 0 shows original answer 4
    const item = { question: set.questions[0]!, order: [3, 2, 1, 0] };
    const c = set.questions[0]!.correct;
    const pos = correctPosition(item);
    expect(item.order[pos]).toBe(c - 1);
    expect(judge(item, pos)).toEqual({ answer: String(c), correct: true });
    const wrongPos = (pos + 1) % 4;
    const j = judge(item, wrongPos);
    expect(j.correct).toBe(false);
    expect(j.answer).toBe(String(item.order[wrongPos]! + 1));
  });
  it('buildSession can be limited to given questions and keeps set order', () => {
    const s = buildSession(set, [ids[5]!, ids[2]!]);
    expect(s.map((i) => i.question.id)).toEqual([ids[2], ids[5]]);
    for (const i of s) expect([...i.order].sort()).toEqual([0, 1, 2, 3]);
  });
});

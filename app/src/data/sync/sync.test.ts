import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openDb } from '../../features/questions/db';
import { recordAttempt } from '../../features/questions/log';
import { defaultProfile, type Profile } from '../profile';
import { memoryStore } from './remote';
import { emptyMemo, ownName, PROFILE_FILE, removeAll, syncOnce } from './sync';

let n = 0;
const fresh = () => openDb(`sync-test-${++n}`);
const answer = (q: string, correct = true) => ({
  setId: 's1',
  setVersion: 1,
  questionId: q,
  answer: 'a',
  correct,
});

describe('SYNC-03 merging through the Drive app folder', () => {
  it('SYNC-03: offline 20 answers on the phone and 10 on the laptop -> 30 on both, no duplicates', async () => {
    const drive = memoryStore();
    const phone = fresh();
    const laptop = fresh();
    for (let i = 0; i < 20; i++) await recordAttempt(answer(`p${i}`), 'phone', phone);
    for (let i = 0; i < 10; i++) await recordAttempt(answer(`l${i}`), 'laptop', laptop);

    let mp = (await syncOnce(drive, 'phone', emptyMemo(), phone)).memo;
    const rl = await syncOnce(drive, 'laptop', emptyMemo(), laptop);
    expect(rl.added).toBe(20);
    // SYNC-04.3: the laptop sees both devices on the Drive
    expect(rl.memo.devices).toBe(2);
    expect(mp.devices).toBe(1);
    const rp = await syncOnce(drive, 'phone', mp, phone);
    expect(rp.added).toBe(10);
    mp = rp.memo;

    expect(await phone.attempts.count()).toBe(30);
    expect(await laptop.attempts.count()).toBe(30);
    // each device writes only its own file
    expect([...drive.files.values()].map((f) => f.name).sort()).toEqual(
      [ownName('laptop'), ownName('phone')].sort(),
    );

    // a second round changes nothing and uploads nothing
    const again = await syncOnce(drive, 'phone', mp, phone);
    expect(again.added).toBe(0);
    expect(again.uploaded).toBe(false);
    expect(await phone.attempts.count()).toBe(30);
  });

  it('SYNC-03: answers received from another device are not uploaded again', async () => {
    const drive = memoryStore();
    const a = fresh();
    const b = fresh();
    await recordAttempt(answer('q1'), 'A', a);
    await syncOnce(drive, 'A', emptyMemo(), a);
    await syncOnce(drive, 'B', emptyMemo(), b);
    const bFile = [...drive.files.values()].find((f) => f.name === ownName('B'));
    expect(JSON.parse(bFile?.body ?? '{}').attempts).toEqual([]);
  });

  it('SYNC-03: a new answer is uploaded in the next round; a broken file of another device is skipped', async () => {
    const drive = memoryStore();
    const a = fresh();
    const b = fresh();
    await drive.write(ownName('broken'), '{not json');
    let memo = (await syncOnce(drive, 'A', emptyMemo(), a)).memo;
    await recordAttempt(answer('q2'), 'A', a);
    const r = await syncOnce(drive, 'A', memo, a);
    expect(r.uploaded).toBe(true);
    memo = r.memo;
    expect((await syncOnce(drive, 'B', emptyMemo(), b)).added).toBe(1);
  });

  it('SYNC-09: a new device (or after "delete all my data") gets everything back', async () => {
    const drive = memoryStore();
    const old = fresh();
    for (let i = 0; i < 5; i++) await recordAttempt(answer(`q${i}`), 'old', old);
    await syncOnce(drive, 'old', emptyMemo(), old);
    const neu = fresh();
    expect((await syncOnce(drive, 'new', emptyMemo(), neu)).added).toBe(5);
  });

  it('SYNC-05: the own file is written again when it was deleted from the Drive', async () => {
    const drive = memoryStore();
    const a = fresh();
    await recordAttempt(answer('q1'), 'A', a);
    const memo = (await syncOnce(drive, 'A', emptyMemo(), a)).memo;
    expect(await removeAll(drive)).toBe(1);
    const r = await syncOnce(drive, 'A', memo, a);
    expect(r.uploaded).toBe(true);
    expect(drive.files.size).toBe(1);
  });
});

describe('PRF-04 profile through the Drive app folder', () => {
  const io = (p: Profile) => {
    const box = { p };
    return { box, io: { get: () => box.p, set: (x: Profile) => (box.p = x) } };
  };
  it('PRF-04: nick changed on the phone shows up on the laptop; the newer change wins', async () => {
    const drive = memoryStore();
    const phone = io({ nick: 'Fuchs', avatar: 3, updatedAt: '2026-12-07T10:00:00Z' });
    const laptop = io({ nick: '', avatar: 0, updatedAt: '' });
    await syncOnce(drive, 'phone', emptyMemo(), fresh(), phone.io);
    await syncOnce(drive, 'laptop', emptyMemo(), fresh(), laptop.io);
    expect(laptop.box.p).toEqual({ nick: 'Fuchs', avatar: 3, updatedAt: '2026-12-07T10:00:00Z' });

    laptop.box.p = { nick: 'Wolf', avatar: 5, updatedAt: '2026-12-07T11:00:00Z' };
    await syncOnce(drive, 'laptop', emptyMemo(), fresh(), laptop.io);
    await syncOnce(drive, 'phone', emptyMemo(), fresh(), phone.io);
    expect(phone.box.p.nick).toBe('Wolf');
    expect((await drive.list()).filter((f) => f.name === PROFILE_FILE)).toHaveLength(1);
  });

  it('PRF-04: an untouched default profile is not uploaded', async () => {
    const drive = memoryStore();
    await syncOnce(drive, 'phone', emptyMemo(), fresh(), io(defaultProfile()).io);
    expect((await drive.list()).some((f) => f.name === PROFILE_FILE)).toBe(false);
  });
});

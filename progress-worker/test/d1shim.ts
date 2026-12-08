import { DatabaseSync } from 'node:sqlite';

/** Tiny D1 stand-in on node:sqlite, so the real SQL runs in tests. */
export function makeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => (db.prepare(sql).get(...(args as never[])) as never) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) as never[] }),
    run: async () => {
      db.prepare(sql).run(...(args as never[]));
      return { success: true };
    },
    _run: () => db.prepare(sql).run(...(args as never[])),
  });
  return {
    prepare: (sql: string) => stmt(sql),
    batch: async (list: { _run: () => unknown }[]) => {
      db.exec('BEGIN');
      try {
        for (const s of list) s._run();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return [];
    },
    _raw: db,
  } as unknown as D1Database;
}

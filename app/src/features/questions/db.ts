import Dexie, { type EntityTable } from 'dexie';
import type { Attempt } from '../../data/types';

/** IndexedDB `startklar`, table `attempts`: append-only attempt log (docs/ARCHITECTURE.md §6.2). */
export const DB_NAME = 'startklar';

export type StartklarDb = Dexie & { attempts: EntityTable<Attempt, 'id'> };

export function openDb(name = DB_NAME): StartklarDb {
  const db = new Dexie(name) as StartklarDb;
  db.version(1).stores({ attempts: 'id, [setId+setVersion], questionId, createdAt' });
  return db;
}

export const db = openDb();

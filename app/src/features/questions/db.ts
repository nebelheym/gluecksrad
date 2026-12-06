import Dexie, { type EntityTable } from 'dexie';
import type { Attempt } from '../../data/types';

/** IndexedDB `startklar`, table `attempts`: append-only attempt log (docs/ARCHITECTURE.md §6.2). */
export const DB_NAME = 'startklar';

/** A picture the teacher loaded for Teil 2. Stays on the device. */
export interface UserPhoto {
  id: string;
  topic: string;
  name: string;
  blob: Blob;
  createdAt: string;
}

export type StartklarDb = Dexie & {
  attempts: EntityTable<Attempt, 'id'>;
  userPhotos: EntityTable<UserPhoto, 'id'>;
};

export function openDb(name = DB_NAME): StartklarDb {
  const db = new Dexie(name) as StartklarDb;
  db.version(1).stores({ attempts: 'id, [setId+setVersion], questionId, createdAt' });
  db.version(2).stores({
    attempts: 'id, [setId+setVersion], questionId, createdAt',
    userPhotos: 'id, topic',
  });
  return db;
}

export const db = openDb();

import type { Env } from './env';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS groups (
     code TEXT PRIMARY KEY, teacher_hash TEXT NOT NULL, created TEXT NOT NULL, active TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS members (
     group_code TEXT NOT NULL, nick_key TEXT NOT NULL, nick TEXT NOT NULL, secret_hash TEXT NOT NULL,
     joined TEXT NOT NULL, active TEXT NOT NULL, PRIMARY KEY (group_code, nick_key))`,
  `CREATE TABLE IF NOT EXISTS topics (
     group_code TEXT NOT NULL, nick_key TEXT NOT NULL, topic_id TEXT NOT NULL,
     attempts INTEGER NOT NULL, best INTEGER NOT NULL, last INTEGER NOT NULL, last_at TEXT NOT NULL,
     PRIMARY KEY (group_code, nick_key, topic_id))`,
  `CREATE TABLE IF NOT EXISTS fails (
     group_code TEXT NOT NULL, hour TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (group_code, hour))`,
];

let ready: WeakSet<object> = new WeakSet();

/** Creates the tables on first use: no separate migration step to forget (a fresh D1 is empty). */
export async function ensureSchema(env: Env): Promise<void> {
  if (ready.has(env.DB)) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  ready.add(env.DB);
}

export const resetSchemaCache = () => {
  ready = new WeakSet();
};

import { newId } from './ids';
import { toClass } from './legacy';
import type { ClassRecord } from './types';

/**
 * Share a class as a link (docs/ARCHITECTURE.md §6.3). No server: the names live in the URL fragment,
 * which browsers never send. Optionally encrypted (AES-GCM, key from a password via PBKDF2).
 * The format is the one of the old site, so old links keep working.
 */

const b64u = {
  enc(bytes: Uint8Array): string {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str: string): Uint8Array {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
  },
};

/** A link longer than this is not a class (SEC, pentest 07.12.2026): ~100 KB of text, thousands of names. */
export const MAX_HASH_CHARS = 100_000;
/** Size of the unpacked JSON: a "zip bomb" link must not freeze the tab. */
export const MAX_UNPACKED_BYTES = 1_000_000;

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  maxOut = Number.POSITIVE_INFINITY,
) {
  const w = stream.writable.getWriter();
  // A damaged or hostile stream rejects here; the read below reports it, so do not leave it unhandled.
  w.write(bytes as BufferSource).catch(() => {});
  w.close().catch(() => {});
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxOut) {
      await reader.cancel();
      throw new Error('too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
const deflate = (b: Uint8Array) => pipe(b, new CompressionStream('deflate-raw'));
const inflate = (b: Uint8Array) =>
  pipe(b, new DecompressionStream('deflate-raw'), MAX_UNPACKED_BYTES);

async function deriveKey(pw: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 200000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export const isShareHash = (hash: string): boolean => /^#[ce]=/.test(hash);
export const isEncryptedHash = (hash: string): boolean => hash.startsWith('#e=');
export const shareSupported = (): boolean =>
  typeof CompressionStream === 'function' && typeof crypto?.subtle !== 'undefined';

/** `base` is the page address without fragment, e.g. `https://…/next/`. */
export async function buildShareLink(
  c: Pick<ClassRecord, 'name' | 'students'>,
  base: string,
  password = '',
): Promise<string> {
  const absent: number[] = [];
  c.students.forEach((s, i) => {
    if (!s.present) absent.push(i);
  });
  const payload = { n: c.name, s: c.students.map((s) => s.name), a: absent };
  let bytes = await deflate(new TextEncoder().encode(JSON.stringify(payload)));
  let prefix = 'c=';
  if (password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const ct = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        bytes as BufferSource,
      ),
    );
    bytes = new Uint8Array(28 + ct.length);
    bytes.set(salt, 0);
    bytes.set(iv, 16);
    bytes.set(ct, 28);
    prefix = 'e=';
  }
  return `${base}#${prefix}${b64u.enc(bytes)}`;
}

/** Throws on a damaged link or a wrong password. */
export async function parseShare(
  hash: string,
  deviceId: string,
  password = '',
): Promise<ClassRecord> {
  if (hash.length > MAX_HASH_CHARS) throw new Error('too large');
  let bytes = b64u.dec(hash.slice(3));
  if (isEncryptedHash(hash)) {
    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const ct = bytes.slice(28);
    const key = await deriveKey(password, salt);
    bytes = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        ct as BufferSource,
      ),
    );
  }
  const p = JSON.parse(new TextDecoder().decode(await inflate(bytes)));
  const absent = new Set<number>(Array.isArray(p.a) ? p.a : []);
  const names: unknown[] = Array.isArray(p.s) ? p.s : [];
  const students = names.map((name, i) => ({ id: newId(), name, present: !absent.has(i) }));
  const c = toClass({ name: p.n, students }, deviceId, '–');
  if (!c || !c.students.length) throw new Error('empty');
  return { ...c, id: newId() };
}

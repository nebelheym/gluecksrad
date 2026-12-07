/**
 * Remote storage for sync (SYNC-02): the hidden app folder of the person's own Google Drive (`drive.appdata`).
 * Behind an interface so the sync logic is tested without Google.
 */
export interface RemoteFile {
  id: string;
  name: string;
  /** changes whenever the content changes */
  md5: string;
}

export interface RemoteStore {
  list(): Promise<RemoteFile[]>;
  read(id: string): Promise<string>;
  /** creates the file when `id` is missing, otherwise replaces its content */
  write(name: string, body: string, id?: string): Promise<RemoteFile>;
  remove(id: string): Promise<void>;
}

/** The token was refused (expired or revoked): sign in again. */
export class AuthError extends Error {}

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,md5Checksum';

interface DriveFile {
  id: string;
  name: string;
  md5Checksum?: string;
}

const toFile = (f: DriveFile): RemoteFile => ({ id: f.id, name: f.name, md5: f.md5Checksum ?? '' });

export function driveStore(token: () => string, fetchFn: typeof fetch = fetch): RemoteStore {
  const call = async (url: string, init: RequestInit = {}) => {
    const res = await fetchFn(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token()}` },
    });
    if (res.status === 401 || res.status === 403) throw new AuthError(String(res.status));
    if (!res.ok) throw new Error(`drive ${res.status}`);
    return res;
  };

  const multipart = (meta: object, body: string) => {
    const b = `flinki${Math.random().toString(36).slice(2)}`;
    return {
      headers: { 'Content-Type': `multipart/related; boundary=${b}` },
      body:
        `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
        `--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`,
    };
  };

  return {
    async list() {
      const out: RemoteFile[] = [];
      let page = '';
      do {
        const q = new URLSearchParams({
          spaces: 'appDataFolder',
          pageSize: '1000',
          fields: `nextPageToken,files(${FIELDS})`,
        });
        if (page) q.set('pageToken', page);
        const r = (await (await call(`${API}?${q}`)).json()) as {
          files?: DriveFile[];
          nextPageToken?: string;
        };
        out.push(...(r.files ?? []).map(toFile));
        page = r.nextPageToken ?? '';
      } while (page);
      return out;
    },
    async read(id) {
      return (await call(`${API}/${id}?alt=media`)).text();
    },
    async write(name, body, id) {
      const req = id
        ? multipart({}, body)
        : multipart({ name, parents: ['appDataFolder'], mimeType: 'application/json' }, body);
      const url = id
        ? `${UPLOAD}/${id}?uploadType=multipart&fields=${FIELDS}`
        : `${UPLOAD}?uploadType=multipart&fields=${FIELDS}`;
      const r = await call(url, { method: id ? 'PATCH' : 'POST', ...req });
      return toFile((await r.json()) as DriveFile);
    },
    async remove(id) {
      await call(`${API}/${id}`, { method: 'DELETE' });
    },
  };
}

/** In-memory store for unit tests. */
export function memoryStore(): RemoteStore & {
  files: Map<string, { name: string; body: string }>;
} {
  const files = new Map<string, { name: string; body: string }>();
  let n = 0;
  const md5 = (s: string) =>
    `${s.length}:${[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)}`;
  return {
    files,
    async list() {
      return [...files].map(([id, f]) => ({ id, name: f.name, md5: md5(f.body) }));
    },
    async read(id) {
      const f = files.get(id);
      if (!f) throw new Error('drive 404');
      return f.body;
    },
    async write(name, body, id) {
      const key = id && files.has(id) ? id : `f${++n}`;
      files.set(key, { name: files.get(key)?.name ?? name, body });
      return { id: key, name, md5: md5(body) };
    },
    async remove(id) {
      files.delete(id);
    },
  };
}

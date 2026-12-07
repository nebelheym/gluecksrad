// LH-05: audio availability and the offline cache. The audio is not precached by the service worker
// (it is big); a set is downloaded as a whole into this cache, by button or on first open.
export const AUDIO_CACHE = 'startklar-audio-v1';
// Cache keys and network URLs carry the track's hash from manifest.json (`?v=<hash>`): when a track is
// regenerated (new voice), phones fetch the new file instead of replaying the old cached one.

export const trackUrl = (id: string): string => `${import.meta.env.BASE_URL}audio/hoeren/${id}.mp3`;
const manifestUrl = () => `${import.meta.env.BASE_URL}audio/hoeren/manifest.json`;

const hasCache = () => typeof caches !== 'undefined';

export type TrackSource = { url: string; fromCache: boolean } | null;

/** A playable URL: the cached copy (as a blob, works offline) or the network URL. null = not available. */
export async function trackSource(id: string): Promise<TrackSource> {
  const m = await sizes();
  const url = versionedUrl(id, m);
  if (hasCache()) {
    const hit = await cachedTrack(await caches.open(AUDIO_CACHE), id, m);
    if (hit) return { url: URL.createObjectURL(await hit.blob()), fromCache: true };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const r = await fetch(url, { method: 'HEAD' });
    if (r.ok && (r.headers.get('content-type') ?? '').startsWith('audio'))
      return { url, fromCache: false };
  } catch {
    // network error: not available
  }
  return null;
}

export interface SetStatus {
  cached: number;
  total: number;
  /** bytes of the cached tracks (from the manifest when known) */
  bytes: number;
  /** bytes of the whole set (0 = unknown) */
  totalBytes: number;
}

type ManifestEntry = { bytes: number; engine?: string; hash?: string };

async function sizes(): Promise<Record<string, ManifestEntry>> {
  try {
    const r = await fetch(manifestUrl(), { cache: 'no-cache' });
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) return await r.json();
  } catch {
    // no manifest: sizes unknown
  }
  return {};
}

function versionedUrl(id: string, m: Record<string, ManifestEntry>): string {
  const h = m[id]?.hash;
  return h ? `${trackUrl(id)}?v=${h}` : trackUrl(id);
}

/** The stored copy of a track. Offline the manifest cannot be read, so any stored version counts. */
function cachedTrack(cache: Cache, id: string, m: Record<string, ManifestEntry>) {
  return cache.match(versionedUrl(id, m), { ignoreSearch: !m[id]?.hash });
}

/** true when the track was made with the new Gemini voices (trial audio, audioReviewed: false). */
export async function isNewVoice(id: string): Promise<boolean> {
  return (await sizes())[id]?.engine === 'gemini';
}

export async function setStatus(ids: string[]): Promise<SetStatus> {
  const sz = await sizes();
  const cache = hasCache() ? await caches.open(AUDIO_CACHE) : null;
  let cached = 0;
  let bytes = 0;
  for (const id of ids) {
    if (cache && (await cachedTrack(cache, id, sz))) {
      cached++;
      bytes += sz[id]?.bytes ?? 0;
    }
  }
  return {
    cached,
    total: ids.length,
    bytes,
    totalBytes: ids.reduce((n, id) => n + (sz[id]?.bytes ?? 0), 0),
  };
}

/** Downloads missing tracks one by one. Throws if a track cannot be fetched (the already stored ones stay). */
export async function downloadSet(
  ids: string[],
  onProgress?: (done: number) => void,
): Promise<void> {
  if (!hasCache()) throw new Error('no-cache');
  const cache = await caches.open(AUDIO_CACHE);
  const m = await sizes();
  let done = 0;
  for (const id of ids) {
    const url = versionedUrl(id, m);
    if (!(await cachedTrack(cache, id, m))) {
      const r = await fetch(url);
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('audio'))
        throw new Error(`missing:${id}`);
      await cache.put(url, r);
      // drop older versions of this track
      const base = trackUrl(id);
      for (const k of await cache.keys())
        if (k.url !== new URL(url, location.href).href && k.url.includes(base))
          await cache.delete(k);
    }
    onProgress?.(++done);
  }
}

export async function clearAudioCache(): Promise<void> {
  if (hasCache()) await caches.delete(AUDIO_CACHE);
}

export const formatBytes = (n: number, lang: string): string =>
  `${new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n / 1_048_576)} MB`;

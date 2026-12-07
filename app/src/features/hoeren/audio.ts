// LH-05: audio availability and the offline cache. The audio is not precached by the service worker
// (it is big); a set is downloaded as a whole into this cache, by button or on first open.
export const AUDIO_CACHE = 'startklar-audio-v1';

export const trackUrl = (id: string): string => `${import.meta.env.BASE_URL}audio/hoeren/${id}.mp3`;
const manifestUrl = () => `${import.meta.env.BASE_URL}audio/hoeren/manifest.json`;

const hasCache = () => typeof caches !== 'undefined';

export type TrackSource = { url: string; fromCache: boolean } | null;

/** A playable URL: the cached copy (as a blob, works offline) or the network URL. null = not available. */
export async function trackSource(id: string): Promise<TrackSource> {
  const url = trackUrl(id);
  if (hasCache()) {
    const hit = await (await caches.open(AUDIO_CACHE)).match(url);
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

type ManifestEntry = { bytes: number; engine?: string };

async function sizes(): Promise<Record<string, ManifestEntry>> {
  try {
    const r = await fetch(manifestUrl());
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) return await r.json();
  } catch {
    // no manifest: sizes unknown
  }
  return {};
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
    if (cache && (await cache.match(trackUrl(id)))) {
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
  let done = 0;
  for (const id of ids) {
    const url = trackUrl(id);
    if (!(await cache.match(url))) {
      const r = await fetch(url);
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('audio'))
        throw new Error(`missing:${id}`);
      await cache.put(url, r);
    }
    onProgress?.(++done);
  }
}

export async function clearAudioCache(): Promise<void> {
  if (hasCache()) await caches.delete(AUDIO_CACHE);
}

export const formatBytes = (n: number, lang: string): string =>
  `${new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n / 1_048_576)} MB`;

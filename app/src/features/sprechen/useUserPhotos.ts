import { useCallback, useEffect, useState } from 'react';
import type { Teil2Thema } from '../../content/sprechen';
import { loadUserPhotos } from './userPhotos';

/** The teacher's own pictures as extra Teil 2 themes (`user:<topic>`), with object URLs that are cleaned up. */
export function useUserPhotos() {
  const [urls, setUrls] = useState<Record<string, string[]>>({});
  const [version, setVersion] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-runs the load after a change
  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    void loadUserPhotos().then((by) => {
      if (!alive) return;
      const next: Record<string, string[]> = {};
      for (const [topic, list] of Object.entries(by))
        next[`user:${topic}`] = list.map((p) => {
          const u = URL.createObjectURL(p.blob);
          made.push(u);
          return u;
        });
      setUrls(next);
    });
    return () => {
      alive = false;
      for (const u of made) URL.revokeObjectURL(u);
    };
  }, [version]);

  const themes: Teil2Thema[] = Object.keys(urls).map((set) => ({
    id: set,
    photoSet: set,
    title: set.slice(5),
    fragen: [],
    reviewed: true,
  }));
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { urls, themes, reload, count: Object.values(urls).reduce((n, l) => n + l.length, 0) };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_SECONDS } from './api';

export type RecState = 'idle' | 'recording' | 'done' | 'denied' | 'unsupported';

export const recorderSupported = () =>
  typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/** Records one answer. The audio lives in memory only: no storage, no cache (SPA-01.3). */
export function useRecorder() {
  const [state, setState] = useState<RecState>(recorderSupported() ? 'idle' : 'unsupported');
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const started = useRef(0);
  const tick = useRef<number>(0);

  const release = useCallback(() => {
    window.clearInterval(tick.current);
    for (const t of stream.current?.getTracks() ?? []) t.stop();
    stream.current = null;
  }, []);

  const reset = useCallback(() => {
    if (rec.current?.state === 'recording') {
      rec.current.onstop = null;
      rec.current.stop();
    }
    release();
    setUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return null;
    });
    setBlob(null);
    setSeconds(0);
    setState(recorderSupported() ? 'idle' : 'unsupported');
  }, [release]);

  const stop = useCallback(() => {
    if (rec.current?.state === 'recording') rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    reset();
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState('denied');
      return;
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream.current);
    rec.current = r;
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      release();
      const b = new Blob(chunks, { type: r.mimeType || 'audio/webm' });
      setBlob(b);
      setUrl(URL.createObjectURL(b));
      setSeconds(Math.min(MAX_SECONDS, Math.round((Date.now() - started.current) / 1000)));
      setState('done');
    };
    started.current = Date.now();
    r.start();
    setState('recording');
    tick.current = window.setInterval(() => {
      const s = Math.round((Date.now() - started.current) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
  }, [reset, release, stop]);

  // leaving the page throws the recording away
  useEffect(() => reset, [reset]);

  return { state, seconds, blob, url, start, stop, reset };
}

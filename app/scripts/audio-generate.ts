// LH-04: `npm run audio:generate` — transcripts -> Piper -> mono MP3 in public/audio/hoeren.
// Needs: python3 with `piper-tts`, and ffmpeg. NOT part of the normal build (see .github/workflows/audio.yml).
// Only tracks whose text/voices/params changed are regenerated (hash kept in manifest.json).
// Flags: --force (regenerate all), --fake (silent placeholder audio, only to test plumbing; never commit).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HoerenSet, Track, Voice } from '../src/content/hoeren/types.ts';

const root = join(import.meta.dirname, '..');
const contentDir = join(root, 'src/content/hoeren');
const outDir = join(root, 'public/audio/hoeren');
const modelDir = process.env.PIPER_DATA_DIR ?? join(homedir(), '.cache/startklar-piper');
const force = process.argv.includes('--force');
const fake = process.argv.includes('--fake');

// Voice -> Piper model and extra processing. `thorsten2` is Thorsten with a higher pitch and a slightly different speed.
const MODELS: Record<Voice, { model: string; lengthScale: number; pitch: number }> = {
  thorsten: { model: 'de_DE-thorsten-medium', lengthScale: 1, pitch: 1 },
  kerstin: { model: 'de_DE-kerstin-low', lengthScale: 1, pitch: 1 },
  thorsten2: { model: 'de_DE-thorsten-medium', lengthScale: 0.93, pitch: 1.12 },
};
const PAUSE_BETWEEN_LINES = 0.7; // seconds
const BITRATE = '40k';
const PARAMS_VERSION = 1; // bump to force regeneration after changing processing

type Manifest = Record<string, { hash: string; bytes: number; seconds: number }>;
const manifestPath = join(outDir, 'manifest.json');
const manifest: Manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8'))
  : {};

const run = (cmd: string, args: string[], input?: string) =>
  execFileSync(cmd, args, { input, stdio: ['pipe', 'pipe', 'inherit'] });

function hashOf(track: Track): string {
  const payload = JSON.stringify([
    PARAMS_VERSION,
    track.lines.map((l) => [l.text, track.speakers[l.who]?.voice]),
    Object.values(MODELS),
  ]);
  return createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

function ensureModel(model: string) {
  if (fake || existsSync(join(modelDir, `${model}.onnx`))) return;
  mkdirSync(modelDir, { recursive: true });
  run('python3', ['-m', 'piper.download_voices', model, '--download-dir', modelDir]);
}

function synth(text: string, voice: Voice, wav: string) {
  const m = MODELS[voice];
  if (fake) {
    const secs = Math.max(1, text.length / 14).toFixed(2);
    run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      `anullsrc=r=22050:cl=mono`,
      '-t',
      secs,
      wav,
    ]);
    return;
  }
  const raw = `${wav}.raw.wav`;
  run(
    'python3',
    [
      '-m',
      'piper',
      '-m',
      m.model,
      '--data-dir',
      modelDir,
      '--length-scale',
      String(m.lengthScale),
      '-f',
      raw,
    ],
    text,
  );
  // Pitch shift without changing the length: resample up/down, then restore tempo.
  const filter =
    m.pitch === 1
      ? 'anull'
      : `asetrate=22050*${m.pitch},aresample=22050,atempo=${(1 / m.pitch).toFixed(4)}`;
  run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    raw,
    '-af',
    filter,
    '-ar',
    '22050',
    '-ac',
    '1',
    wav,
  ]);
  rmSync(raw);
}

function buildTrack(track: Track) {
  const tmp = join(tmpdir(), `startklar-${track.id}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const parts: string[] = [];
  const silence = join(tmp, 'pause.wav');
  run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=22050:cl=mono',
    '-t',
    String(PAUSE_BETWEEN_LINES),
    silence,
  ]);
  track.lines.forEach((line, i) => {
    const wav = join(tmp, `${String(i).padStart(3, '0')}.wav`);
    synth(line.text, track.speakers[line.who]?.voice ?? 'thorsten', wav);
    parts.push(wav);
    if (i < track.lines.length - 1) parts.push(silence);
  });
  const list = join(tmp, 'list.txt');
  writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
  const mp3 = join(outDir, `${track.id}.mp3`);
  run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    list,
    '-ac',
    '1',
    '-ar',
    '22050',
    '-c:a',
    'libmp3lame',
    '-b:a',
    BITRATE,
    mp3,
  ]);
  const dur = Number(
    run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3])
      .toString()
      .trim(),
  );
  rmSync(tmp, { recursive: true, force: true });
  manifest[track.id] = {
    hash: hashOf(track),
    bytes: statSync(mp3).size,
    seconds: Math.round(dur * 10) / 10,
  };
}

mkdirSync(outDir, { recursive: true });
const tracks: Track[] = [];
for (const f of readdirSync(contentDir).filter(
  (f) => f.startsWith('hoeren-') && f.endsWith('.json'),
)) {
  const set = JSON.parse(readFileSync(join(contentDir, f), 'utf8')) as HoerenSet;
  for (const teil of set.teile) tracks.push(...teil.tracks);
}
const todo = tracks.filter(
  (t) =>
    force || fake || manifest[t.id]?.hash !== hashOf(t) || !existsSync(join(outDir, `${t.id}.mp3`)),
);
console.log(
  `Треков: ${tracks.length}, к генерации: ${todo.length}${fake ? ' (FAKE: тишина!)' : ''}`,
);
if (!fake)
  for (const v of new Set(
    todo.flatMap((t) => Object.values(t.speakers).map((s) => MODELS[s.voice].model)),
  ))
    ensureModel(v);
for (const t of todo) {
  console.log(`  ${t.id}`);
  buildTrack(t);
}
if (!fake) {
  // Drop manifest entries for tracks that no longer exist
  const ids = new Set(tracks.map((t) => t.id));
  for (const id of Object.keys(manifest)) if (!ids.has(id)) delete manifest[id];
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
console.log('Готово.');

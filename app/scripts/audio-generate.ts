// LH-04: `npm run audio:generate` — transcripts -> TTS -> genre processing + background -> mono MP3 in public/audio/hoeren.
// Engines: `google` (Google Cloud Text-to-Speech, needs GOOGLE_TTS_API_KEY — the key lives only in the environment /
// GitHub secret, never in the repo) or `piper` (offline fallback, python3 + `piper-tts`). Default: google if the key
// is set, otherwise piper. Always needs ffmpeg. NOT part of the normal build (see .github/workflows/audio.yml).
// Only tracks whose text/voices/params changed are regenerated (hash kept in manifest.json).
// Flags: --force (regenerate all), --fake (silent placeholder audio, only to test plumbing; never commit),
//        --engine=google|piper.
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
import { CLOUD_VOICES, GENRES, PIPER_FALLBACK } from './audio-profiles.ts';

const root = join(import.meta.dirname, '..');
const contentDir = join(root, 'src/content/hoeren');
const outDir = join(root, 'public/audio/hoeren');
const modelDir = process.env.PIPER_DATA_DIR ?? join(homedir(), '.cache/startklar-piper');
const force = process.argv.includes('--force');
const fake = process.argv.includes('--fake');
const engineArg = process.argv.find((a) => a.startsWith('--engine='))?.slice(9);
const apiKey = process.env.GOOGLE_TTS_API_KEY;
const engine: 'google' | 'piper' =
  engineArg === 'google' || engineArg === 'piper' ? engineArg : apiKey ? 'google' : 'piper';
if (engine === 'google' && !apiKey && !fake) throw new Error('GOOGLE_TTS_API_KEY is not set');
const ambienceDir = join(root, 'audio-assets/ambience');

// Voice -> Piper model and extra processing. `thorsten2` is Thorsten with a higher pitch and a slightly different speed.
const MODELS: Record<
  'thorsten' | 'kerstin' | 'thorsten2',
  { model: string; lengthScale: number; pitch: number }
> = {
  thorsten: { model: 'de_DE-thorsten-medium', lengthScale: 1, pitch: 1 },
  kerstin: { model: 'de_DE-kerstin-low', lengthScale: 1, pitch: 1 },
  thorsten2: { model: 'de_DE-thorsten-medium', lengthScale: 0.93, pitch: 1.12 },
};
const BITRATE = '40k';
const PARAMS_VERSION = 2; // bump to force regeneration after changing processing

type Manifest = Record<string, { hash: string; bytes: number; seconds: number }>;
const manifestPath = join(outDir, 'manifest.json');
const manifest: Manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8'))
  : {};

const run = (cmd: string, args: string[], input?: string) =>
  execFileSync(cmd, args, { input, stdio: ['pipe', 'pipe', 'inherit'] });

function hashOf(track: Track): string {
  const genre = track.genre ?? 'monologue';
  const amb = ambienceFor(track);
  const payload = JSON.stringify([
    PARAMS_VERSION,
    engine,
    track.lines.map((l) => [l.text, track.speakers[l.who]?.voice]),
    engine === 'google' ? CLOUD_VOICES : MODELS,
    genre,
    track.genre ? GENRES[genre] : null,
    amb,
    amb && existsSync(amb) ? statSync(amb).size : 0,
  ]);
  return createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

function ensureModel(model: string) {
  if (fake || existsSync(join(modelDir, `${model}.onnx`))) return;
  mkdirSync(modelDir, { recursive: true });
  run('python3', ['-m', 'piper.download_voices', model, '--download-dir', modelDir]);
}

/** Google Cloud TTS (REST, API key in the header). Returns 24 kHz mono LINEAR16 -> wav. */
async function synthGoogle(text: string, voice: Voice, wav: string) {
  const v = CLOUD_VOICES[voice];
  const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey ?? '' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'de-DE', name: v.name },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000, speakingRate: v.rate },
    }),
  });
  if (!res.ok) throw new Error(`Google TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const { audioContent } = (await res.json()) as { audioContent: string };
  writeFileSync(wav, Buffer.from(audioContent, 'base64'));
}

function synth(text: string, voice: Voice, wav: string) {
  const m = MODELS[PIPER_FALLBACK[voice]];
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

/** Background file for a track: explicit `ambience` wins, then the genre default. Missing file = no background. */
function ambienceFor(track: Track): string | null {
  const name =
    track.ambience !== undefined
      ? track.ambience
      : track.genre
        ? GENRES[track.genre].ambience
        : null;
  return name ? join(ambienceDir, `${name}.mp3`) : null;
}

/** Repeatable "random" in [0,1) from the track id and line number, so a regenerated track has the same pauses. */
function rand(seed: string): number {
  return parseInt(createHash('sha256').update(seed).digest('hex').slice(0, 8), 16) / 0x100000000;
}

const SR = 24000;
const wavSilence = (file: string, secs: number) =>
  run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    `anullsrc=r=${SR}:cl=mono`,
    '-t',
    secs.toFixed(2),
    file,
  ]);

async function buildTrack(track: Track) {
  const tmp = join(tmpdir(), `startklar-${track.id}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const spec = GENRES[track.genre ?? 'monologue'];
  const parts: string[] = [];
  const add = (file: string) => parts.push(file);
  const lead = join(tmp, 'lead.wav');
  wavSilence(lead, spec.lead);
  add(lead);
  for (const [i, line] of track.lines.entries()) {
    const wav = join(tmp, `${String(i).padStart(3, '0')}.wav`);
    const voice = track.speakers[line.who]?.voice ?? 'thorsten';
    if (engine === 'google' && !fake) await synthGoogle(line.text, voice, wav);
    else synth(line.text, voice, wav);
    add(wav);
    if (i < track.lines.length - 1) {
      const gap = join(tmp, `gap${i}.wav`);
      const [lo, hi] = spec.gap;
      wavSilence(gap, lo + (hi - lo) * rand(`${track.id}:${i}`));
      add(gap);
    }
  }
  const tail = join(tmp, 'tail.wav');
  wavSilence(tail, spec.tail);
  add(tail);
  const list = join(tmp, 'list.txt');
  writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
  const speech = join(tmp, 'speech.wav');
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
    '-ar',
    String(SR),
    '-ac',
    '1',
    speech,
  ]);

  // Channel filter (phone / radio / PA hall) on the speech, then the background under it.
  // Background is a CC0/free file in audio-assets/ambience (see its README); without it the track has none.
  const mp3 = join(outDir, `${track.id}.mp3`);
  const amb = ambienceFor(track);
  const enc = ['-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', BITRATE, mp3];
  if (amb && existsSync(amb)) {
    run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      speech,
      '-stream_loop',
      '-1',
      '-i',
      amb,
      '-filter_complex',
      `[0:a]${spec.filter}[s];[1:a]volume=-${spec.ambienceDb}dB[b];[s][b]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95`,
      ...enc,
    ]);
  } else {
    if (amb) console.warn(`    нет файла фона ${amb} — трек без фона`);
    run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      speech,
      '-af',
      `${spec.filter},alimiter=limit=0.95`,
      ...enc,
    ]);
  }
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
if (!fake && engine === 'piper')
  for (const v of new Set(
    todo.flatMap((t) =>
      Object.values(t.speakers).map((s) => MODELS[PIPER_FALLBACK[s.voice]].model),
    ),
  ))
    ensureModel(v);
for (const t of todo) {
  console.log(`  ${t.id}`);
  await buildTrack(t);
}
if (!fake) {
  // Drop manifest entries for tracks that no longer exist
  const ids = new Set(tracks.map((t) => t.id));
  for (const id of Object.keys(manifest)) if (!ids.has(id)) delete manifest[id];
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
console.log('Готово.');

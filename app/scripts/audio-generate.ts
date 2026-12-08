// LH-04: `npm run audio:generate` — transcripts -> TTS -> genre processing + background -> mono MP3 in public/audio/hoeren.
// Engines: `gemini` (Gemini TTS via a Google AI Studio key, needs GEMINI_API_KEY — the key lives only in the environment /
// GitHub secret, never in the repo) or `piper` (offline fallback, python3 + `piper-tts`). Default: gemini if the key
// is set, otherwise piper. Always needs ffmpeg. NOT part of the normal build (see .github/workflows/audio.yml).
// Only tracks whose text/voices/params changed are regenerated (hash kept in manifest.json).
// Flags: --force (regenerate all), --fake (silent placeholder audio, only to test plumbing; never commit),
//        --engine=gemini|piper, --partial (on a failure keep the built tracks and exit 0; the rest stays as it was).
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
const apiKey = process.env.GEMINI_API_KEY;
const ttsModel = process.env.GEMINI_TTS_MODEL ?? 'gemini-2.5-flash-preview-tts';
const cacheDir = process.env.AUDIO_CACHE_DIR ?? join(tmpdir(), 'startklar-tts-cache');
const engine: 'gemini' | 'piper' =
  engineArg === 'gemini' || engineArg === 'piper' ? engineArg : apiKey ? 'gemini' : 'piper';
if (engine === 'gemini' && !apiKey && !fake) throw new Error('GEMINI_API_KEY is not set');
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

type Manifest = Record<
  string,
  { hash: string; bytes: number; seconds: number; engine?: 'gemini' | 'piper' }
>;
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
    engine === 'gemini' ? CLOUD_VOICES : MODELS,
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type SpeechConfig =
  | { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } }
  | {
      multiSpeakerVoiceConfig: {
        speakerVoiceConfigs: {
          speaker: string;
          voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
        }[];
      };
    };

/** Gemini TTS (generateContent, API key in the header). Result is cached by prompt+voices+model, so an interrupted
 * run (free-tier limits!) continues where it stopped. Output: 24 kHz mono s16le PCM -> wav. */
async function geminiCall(prompt: string, speechConfig: SpeechConfig, wav: string) {
  const key = createHash('sha256')
    .update(JSON.stringify([ttsModel, prompt, speechConfig]))
    .digest('hex')
    .slice(0, 24);
  mkdirSync(cacheDir, { recursive: true });
  const cached = join(cacheDir, `${key}.wav`);
  if (existsSync(cached)) return void writeFileSync(wav, readFileSync(cached));
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${ttsModel}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey ?? '' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig },
        }),
      },
    );
    if (res.status === 429 || res.status >= 500) {
      const body = (await res.text()).replace(/\s+/g, ' ').slice(0, 400);
      if (attempt >= 6)
        throw new Error(`Gemini TTS ${res.status} after ${attempt} attempts: ${body}`);
      const wait = Math.min(65000, 15000 * attempt);
      console.warn(`    Gemini ${res.status}, повтор через ${wait / 1000} с: ${body}`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`Gemini TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
    };
    const b64 = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData
      ?.data;
    if (!b64) {
      if (attempt >= 3) throw new Error('Gemini TTS: ответ без аудио');
      await sleep(3000);
      continue;
    }
    const pcm = join(tmpdir(), `startklar-${key}.pcm`);
    writeFileSync(pcm, Buffer.from(b64, 'base64'));
    run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-f',
      's16le',
      '-ar',
      '24000',
      '-ac',
      '1',
      '-i',
      pcm,
      cached,
    ]);
    rmSync(pcm);
    writeFileSync(wav, readFileSync(cached));
    await sleep(Number(process.env.GEMINI_TTS_DELAY_MS ?? 0));
    return;
  }
}

const geminiVoice = (v: string) => ({ prebuiltVoiceConfig: { voiceName: v } });

/** Whole track in ONE request when it has one or two speakers (free tier counts requests, not seconds);
 * the model sets the pauses itself. Tracks with more speakers fall back to one request per line. */
async function synthGeminiTrack(track: Track, wav: string): Promise<boolean> {
  const who = [...new Set(track.lines.map((l) => l.who))];
  const voiceOf = (k: string): Voice => track.speakers[k]?.voice ?? 'thorsten';
  if (who.length === 1) {
    const v = CLOUD_VOICES[voiceOf(who[0] as string)];
    const text = track.lines.map((l) => l.text).join('\n');
    const prompt = `Sprich auf Deutsch wie ${v.style}. Lies nur den Text nach dem Doppelpunkt vor: ${text}`;
    await geminiCall(prompt, { voiceConfig: geminiVoice(v.name) }, wav);
    return true;
  }
  if (who.length === 2) {
    const label = (k: string) => `${track.speakers[k]?.name ?? k} (${k})`;
    const [a, b] = who as [string, string];
    const va = CLOUD_VOICES[voiceOf(a)];
    const vb = CLOUD_VOICES[voiceOf(b)];
    const head = `Sprich auf Deutsch. Lies das Gespräch zwischen ${label(a)} und ${label(b)} vor: ${label(a)} ist ${va.style}, ${label(b)} ist ${vb.style}. Natürliche kurze Pausen zwischen den Sprechern.`;
    const body = track.lines.map((l) => `${label(l.who)}: ${l.text}`).join('\n');
    await geminiCall(
      `${head}\n${body}`,
      {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: label(a), voiceConfig: geminiVoice(va.name) },
            { speaker: label(b), voiceConfig: geminiVoice(vb.name) },
          ],
        },
      },
      wav,
    );
    return true;
  }
  return false;
}

async function synthGeminiLine(text: string, voice: Voice, wav: string) {
  const v = CLOUD_VOICES[voice];
  const prompt = `Sprich auf Deutsch wie ${v.style}. Lies nur den Text nach dem Doppelpunkt vor: ${text}`;
  await geminiCall(prompt, { voiceConfig: geminiVoice(v.name) }, wav);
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
  if (!name) return null;
  // a real recording `<name>.mp3` wins; otherwise the synthetic bed from scripts/ambience-generate.ts
  const real = join(ambienceDir, `${name}.mp3`);
  return existsSync(real) ? real : join(ambienceDir, `synthetic-${name}.mp3`);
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
  const whole = join(tmp, 'whole.wav');
  if (engine === 'gemini' && !fake && (await synthGeminiTrack(track, whole))) {
    add(whole);
  } else {
    for (const [i, line] of track.lines.entries()) {
      const wav = join(tmp, `${String(i).padStart(3, '0')}.wav`);
      const voice = track.speakers[line.who]?.voice ?? 'thorsten';
      if (engine === 'gemini' && !fake) await synthGeminiLine(line.text, voice, wav);
      else synth(line.text, voice, wav);
      add(wav);
      if (i < track.lines.length - 1) {
        const gap = join(tmp, `gap${i}.wav`);
        const [lo, hi] = spec.gap;
        wavSilence(gap, lo + (hi - lo) * rand(`${track.id}:${i}`));
        add(gap);
      }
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
    engine: fake ? undefined : engine,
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
const partial = process.argv.includes('--partial');
for (const t of todo) {
  console.log(`  ${t.id}`);
  try {
    await buildTrack(t);
  } catch (e) {
    if (!partial) throw e;
    // Free-tier quota ran out: keep what is built (the rest stays on the old audio), the next run continues.
    console.warn(`Остановка на ${t.id}: ${(e as Error).message.slice(0, 200)}`);
    break;
  }
}
if (!fake) {
  // Drop manifest entries for tracks that no longer exist
  const ids = new Set(tracks.map((t) => t.id));
  for (const id of Object.keys(manifest)) if (!ids.has(id)) delete manifest[id];
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
console.log('Готово.');

// LH-04: voice profiles, genres and sound processing for `audio-generate.ts`.
// Cloud voices are Gemini TTS (Google AI Studio API key, free tier; German is detected from the text).
// Names are config, not content: the 30 prebuilt voice names are listed at
// https://ai.google.dev/gemini-api/docs/speech-generation. Change here if a voice sounds wrong.
import type { Genre, Voice } from '../src/content/hoeren/types.ts';

export interface CloudVoice {
  /** Gemini prebuilt voice name */
  name: string;
  /** natural-language delivery hint put before the text ("Sprich ..."), keeps age/pace consistent between lines */
  style: string;
}

export const CLOUD_VOICES: Record<Voice, CloudVoice> = {
  'm-young': { name: 'Puck', style: 'ein junger Mann, locker und klar' },
  'm-adult': { name: 'Orus', style: 'ein Mann mittleren Alters, ruhig und deutlich' },
  'm-senior': { name: 'Rasalgethi', style: 'ein älterer Mann, etwas langsamer' },
  'f-young': { name: 'Leda', style: 'eine junge Frau, freundlich und klar' },
  'f-adult': { name: 'Aoede', style: 'eine Frau mittleren Alters, ruhig und deutlich' },
  'f-senior': { name: 'Gacrux', style: 'eine ältere Frau, etwas langsamer' },
  'announcer-m': {
    name: 'Fenrir',
    style: 'ein Sprecher bei einer Durchsage, sachlich, langsam und sehr deutlich',
  },
  'announcer-f': {
    name: 'Kore',
    style: 'eine Sprecherin bei einer Durchsage, sachlich, langsam und sehr deutlich',
  },
  // legacy names: closest cloud voice, so old transcripts still work with --engine=gemini
  thorsten: { name: 'Orus', style: 'ein Mann mittleren Alters, ruhig und deutlich' },
  thorsten2: { name: 'Puck', style: 'ein junger Mann, locker und klar' },
  kerstin: { name: 'Aoede', style: 'eine Frau mittleren Alters, ruhig und deutlich' },
};

/** Piper fallback for the new profiles (offline, 0 EUR). */
export const PIPER_FALLBACK: Record<Voice, 'thorsten' | 'kerstin' | 'thorsten2'> = {
  thorsten: 'thorsten',
  kerstin: 'kerstin',
  thorsten2: 'thorsten2',
  'm-young': 'thorsten2',
  'm-adult': 'thorsten',
  'm-senior': 'thorsten',
  'f-young': 'kerstin',
  'f-adult': 'kerstin',
  'f-senior': 'kerstin',
  'announcer-m': 'thorsten',
  'announcer-f': 'kerstin',
};

export interface GenreSpec {
  /** seconds between lines: [min, max], picked per line from a seeded sequence so the result is repeatable */
  gap: [number, number];
  /** silence before the first and after the last line */
  lead: number;
  tail: number;
  /** default background name (file audio-assets/ambience/<name>.mp3) and its level in dB below the speech */
  ambience: string | null;
  ambienceDb: number;
  /** ffmpeg audio filter applied to the speech (the "channel": phone, radio, PA hall) */
  filter: string;
}

// Exam texts are played once, with a short lead-in. Pauses follow how people speak: a bit longer than TTS default.
export const GENRES: Record<Genre, GenreSpec> = {
  dialogue: {
    gap: [0.35, 0.8],
    lead: 1.0,
    tail: 1.5,
    ambience: null,
    ambienceDb: 18,
    filter: 'anull',
  },
  monologue: {
    gap: [0.5, 0.9],
    lead: 1.0,
    tail: 1.5,
    ambience: null,
    ambienceDb: 24,
    filter: 'anull',
  },
  'answering-machine': {
    gap: [0.5, 0.9],
    lead: 1.2,
    tail: 1.0,
    ambience: null,
    ambienceDb: 30,
    // phone band 300-3400 Hz, light compression
    filter: 'highpass=f=300,lowpass=f=3400,acompressor=threshold=-18dB:ratio=3',
  },
  'station-announcement': {
    gap: [0.8, 1.2],
    lead: 1.5,
    tail: 1.5,
    ambience: 'station',
    ambienceDb: 14,
    // PA loudspeaker: band-limited and compressed, no echo (a 70 ms echo made the voice sound doubled)
    filter: 'highpass=f=250,lowpass=f=5500,acompressor=threshold=-16dB:ratio=4',
  },
  'shop-announcement': {
    gap: [0.8, 1.2],
    lead: 1.2,
    tail: 1.2,
    ambience: 'shop',
    ambienceDb: 12,
    filter:
      'highpass=f=250,lowpass=f=6000,aecho=0.8:0.6:50:0.25,acompressor=threshold=-16dB:ratio=3',
  },
  radio: {
    gap: [0.5, 0.9],
    lead: 1.0,
    tail: 1.0,
    ambience: null,
    ambienceDb: 28,
    filter: 'highpass=f=120,lowpass=f=9000,acompressor=threshold=-20dB:ratio=4:makeup=3',
  },
};

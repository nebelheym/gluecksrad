// LH-04: voice profiles, genres and sound processing for `audio-generate.ts`.
// Cloud voices are Google Cloud Text-to-Speech (de-DE). Names are config, not content: check them against
// https://cloud.google.com/text-to-speech/docs/list-voices-and-types and change here if Google renames a voice.
import type { Genre, Voice } from '../src/content/hoeren/types.ts';

export interface CloudVoice {
  /** Google voice name, e.g. de-DE-Chirp3-HD-Aoede */
  name: string;
  /** 1 = normal; <1 slower. Chirp 3 HD ignores pitch and SSML, so only the rate is used */
  rate: number;
}

export const CLOUD_VOICES: Record<Voice, CloudVoice> = {
  'm-young': { name: 'de-DE-Chirp3-HD-Puck', rate: 1.0 },
  'm-adult': { name: 'de-DE-Chirp3-HD-Charon', rate: 0.97 },
  'm-senior': { name: 'de-DE-Chirp3-HD-Orus', rate: 0.88 },
  'f-young': { name: 'de-DE-Chirp3-HD-Leda', rate: 1.0 },
  'f-adult': { name: 'de-DE-Chirp3-HD-Aoede', rate: 0.97 },
  'f-senior': { name: 'de-DE-Chirp3-HD-Vindemiatrix', rate: 0.88 },
  'announcer-m': { name: 'de-DE-Chirp3-HD-Fenrir', rate: 0.9 },
  'announcer-f': { name: 'de-DE-Chirp3-HD-Kore', rate: 0.9 },
  // legacy names: closest cloud voice, so old transcripts still work with --engine google
  thorsten: { name: 'de-DE-Chirp3-HD-Charon', rate: 0.97 },
  thorsten2: { name: 'de-DE-Chirp3-HD-Puck', rate: 1.0 },
  kerstin: { name: 'de-DE-Chirp3-HD-Aoede', rate: 0.97 },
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
    ambienceDb: 24,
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
    ambienceDb: 18,
    // PA hall: narrow band + short echoes
    filter:
      'highpass=f=250,lowpass=f=5500,aecho=0.8:0.7:70|140:0.35|0.2,acompressor=threshold=-16dB:ratio=4',
  },
  'shop-announcement': {
    gap: [0.8, 1.2],
    lead: 1.2,
    tail: 1.2,
    ambience: 'shop',
    ambienceDb: 20,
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

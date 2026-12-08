// LH-04: `node scripts/ambience-generate.ts` — synthetic background beds for Hören (own work, MIT, no third-party rights).
// Pink/brown/white noise shaped with ffmpeg filters into a crowd murmur, a hall rumble and occasional clatter.
// Output: audio-assets/ambience/synthetic-<name>.mp3. A real recording named `<name>.mp3` (CC0/CC-BY, listed in
// the README and THIRD_PARTY_NOTICES.md) always wins over the synthetic one (see audio-generate.ts).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const outDir = join(import.meta.dirname, '../audio-assets/ambience');
const SR = 22050;
const noise = (color: string, seed: number) => [
  '-f',
  'lavfi',
  '-i',
  `anoisesrc=color=${color}:seed=${seed}:amplitude=0.9:sample_rate=${SR}:duration=45`,
];
const END = 'loudnorm=I=-22:TP=-3:LRA=7,afade=t=in:d=1,afade=t=out:st=44:d=1';

const BEDS: Record<string, { inputs: string[]; graph: string }> = {
  // supermarket: crowd murmur (syllable-rate tremolo on band-limited noise), quiet room, occasional clatter
  shop: {
    inputs: [
      ...noise('pink', 11),
      ...noise('pink', 12),
      ...noise('brown', 13),
      ...noise('white', 14),
    ],
    graph: `[0]highpass=f=220,lowpass=f=2600,tremolo=f=3.7:d=0.7,tremolo=f=0.31:d=0.5[m1];
[1]highpass=f=500,lowpass=f=3400,tremolo=f=5.3:d=0.75,tremolo=f=0.17:d=0.6,volume=0.7[m2];
[2]lowpass=f=250,volume=0.9[room];
[3]highpass=f=2500,lowpass=f=7000,volume='if(gt(sin(2*PI*0.23*t)*sin(2*PI*0.71*t),0.9),0.5,0)':eval=frame,aecho=0.7:0.5:60:0.3[clat];
[m1][m2][room][clat]amix=inputs=4:normalize=0,${END}`,
  },
  // station hall: low rumble, wide reverberant crowd, a slow swell like a passing train
  station: {
    inputs: [...noise('brown', 21), ...noise('pink', 22), ...noise('brown', 23)],
    graph: `[0]lowpass=f=180,volume=1.0[rumble];
[1]highpass=f=200,lowpass=f=3000,tremolo=f=3.3:d=0.55,tremolo=f=0.23:d=0.5,aecho=0.8:0.8:180|340:0.4|0.25[crowd];
[2]lowpass=f=600,volume='0.15+0.85*pow(max(0,sin(2*PI*0.04*t)),6)':eval=frame[train];
[rumble][crowd][train]amix=inputs=3:normalize=0,${END}`,
  },
};

mkdirSync(outDir, { recursive: true });
for (const [name, b] of Object.entries(BEDS)) {
  const out = join(outDir, `synthetic-${name}.mp3`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      ...b.inputs,
      '-filter_complex',
      b.graph.replace(/\n/g, ''),
      '-ac',
      '1',
      '-ar',
      String(SR),
      '-c:a',
      'libmp3lame',
      '-b:a',
      '40k',
      out,
    ],
    { stdio: 'inherit' },
  );
  console.log(out);
}

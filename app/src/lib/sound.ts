/** Sound effects (Web Audio, no files). The caller decides whether sound is on. */
let ctx: AudioContext | null = null;

export function initAudio() {
  if (!ctx) {
    const C =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (C) ctx = new C();
  }
  if (ctx?.state === 'suspended') void ctx.resume();
}

export function blip(type: OscillatorType, f0: number, f1: number, dur: number, vol: number) {
  try {
    initAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(now + dur + 0.005);
  } catch {
    // audio not available
  }
}

export const playTick = (pitch = 620) => blip('triangle', pitch, 180, 0.035, 0.15);

export function playFanfare() {
  try {
    initAudio();
    const c = ctx;
    if (!c) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      const st = c.currentTime + i * 0.085;
      const d = i === notes.length - 1 ? 0.45 : 0.15;
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.2, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + d);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(st);
      osc.stop(st + d);
    });
  } catch {
    // ignore
  }
}

/** Timer cues (SPK-05): a soft beep for the warning zone, a fanfare for the goal, three beeps at the end. */
export function playZoneCue(zone: 'yellow' | 'green' | 'over') {
  if (zone === 'yellow') blip('sine', 600, 900, 0.18, 0.15);
  else if (zone === 'green') playFanfare();
  else for (const d of [0, 220, 440]) setTimeout(() => blip('triangle', 880, 700, 0.16, 0.18), d);
}

export const playStart = () => blip('sine', 500, 800, 0.12, 0.14);

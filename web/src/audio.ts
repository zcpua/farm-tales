/** Tiny chiptune blips. No sample files. */

export type Sfx = 'merge' | 'spawn' | 'deliver' | 'coin' | 'reject' | 'ui' | 'unlock';

let ctx: AudioContext | null = null;

function ac(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlockAudio(): void {
  try {
    ac();
  } catch {
    /* autoplay policies vary; silence is fine */
  }
}

function tone(freq: number, when: number, dur: number, type: OscillatorType, gain: number): void {
  if (!ctx) return;
  const oscillator = ctx.createOscillator();
  const amp = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(freq, when);
  amp.gain.setValueAtTime(gain, when);
  amp.gain.exponentialRampToValueAtTime(0.0008, when + dur);
  oscillator.connect(amp);
  amp.connect(ctx.destination);
  oscillator.start(when);
  oscillator.stop(when + dur + 0.02);
}

export function play(kind: Sfx, muted: boolean): void {
  if (muted) return;
  let context: AudioContext;
  try {
    context = ac();
  } catch {
    return;
  }
  const t = context.currentTime;
  if (kind === 'merge') {
    tone(523, t, 0.08, 'square', 0.045);
    tone(784, t + 0.07, 0.12, 'square', 0.04);
  } else if (kind === 'spawn') {
    tone(660, t, 0.07, 'triangle', 0.04);
  } else if (kind === 'deliver') {
    tone(523, t, 0.08, 'square', 0.04);
    tone(659, t + 0.08, 0.08, 'square', 0.04);
    tone(784, t + 0.16, 0.14, 'square', 0.045);
  } else if (kind === 'coin') {
    tone(988, t, 0.06, 'square', 0.03);
    tone(1318, t + 0.05, 0.08, 'square', 0.028);
  } else if (kind === 'unlock') {
    tone(392, t, 0.08, 'square', 0.04);
    tone(523, t + 0.08, 0.12, 'triangle', 0.04);
  } else if (kind === 'reject') {
    tone(196, t, 0.1, 'square', 0.04);
  } else {
    tone(440, t, 0.05, 'triangle', 0.03);
  }
}

/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** Tiny chiptune blips shared by the web game and Cocos browser preview. No sample files. */

export type Sfx = 'merge' | 'spawn' | 'deliver' | 'coin' | 'reject' | 'ui' | 'unlock';

type OscKind = 'square' | 'triangle';

type Osc = {
  type: OscKind;
  frequency: { setValueAtTime(value: number, time: number): void };
  connect(node: unknown): void;
  start(when: number): void;
  stop(when: number): void;
};

type Amp = {
  gain: {
    setValueAtTime(value: number, time: number): void;
    exponentialRampToValueAtTime(value: number, time: number): void;
  };
  connect(node: unknown): void;
};

type AudioContextLike = {
  state: string;
  currentTime: number;
  destination: unknown;
  resume(): Promise<void> | void;
  createOscillator(): Osc;
  createGain(): Amp;
};

type AudioContextCtor = new () => AudioContextLike;

let ctx: AudioContextLike | null = null;

type WxAudio = { createWebAudioContext?: () => AudioContextLike };

function contextCtor(): AudioContextCtor | null {
  const host = globalThis as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return host.AudioContext ?? host.webkitAudioContext ?? null;
}

function wxAudio(): WxAudio | null {
  return (globalThis as { wx?: WxAudio }).wx ?? null;
}

function hasAudio(): boolean {
  return Boolean(contextCtor()) || Boolean(wxAudio()?.createWebAudioContext);
}

function ac(): AudioContextLike {
  if (!ctx) {
    const Ctor = contextCtor();
    if (Ctor) ctx = new Ctor();
    else ctx = wxAudio()?.createWebAudioContext?.() ?? null;
  }
  if (!ctx) throw new Error('no audio');
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlockAudio(): void {
  if (!hasAudio()) return;
  try {
    ac();
  } catch {
    /* autoplay policies vary; silence is fine */
  }
}

function tone(freq: number, when: number, dur: number, type: OscKind, gain: number): void {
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
  if (muted || !hasAudio()) return;
  let context: AudioContextLike;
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

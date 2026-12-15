/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** Short-lived juice shared by the web canvas and the Cocos scene. */

export type Fx =
  | { kind: 'shake'; index: number; t0: number; dur: number }
  | { kind: 'pop'; index: number; t0: number; dur: number }
  | { kind: 'float'; x: number; y: number; text: string; t0: number; dur: number; color?: string }
  | { kind: 'spark'; x: number; y: number; t0: number; dur: number; bits: { dx: number; dy: number; color: string }[] }
  | { kind: 'coin'; x0: number; y0: number; x1: number; y1: number; t0: number; dur: number };

export function sparkBits(x: number, y: number, now: number): Fx {
  const colors = ['#E6B325', '#F8E7C4', '#FFFFFF', '#E24B4B'];
  const bits = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI * 2 * i) / 8;
    bits.push({ dx: Math.cos(angle) * 40, dy: Math.sin(angle) * 40, color: colors[i % colors.length] ?? '#E6B325' });
  }
  return { kind: 'spark', x, y, t0: now, dur: 480, bits };
}

export function pruneFx(fx: Fx[], now: number): void {
  for (let i = fx.length - 1; i >= 0; i -= 1) {
    const item = fx[i];
    if (item && now - item.t0 >= item.dur) fx.splice(i, 1);
  }
}

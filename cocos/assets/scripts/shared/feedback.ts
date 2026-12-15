/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** What a successful or rejected action should show. Both shells play it the same way. */

import type { Sfx } from './audio';
import { sparkBits, type Fx } from './fx';
import { customerOf, itemName, REASON, type Action } from './game-core';
import { cellRect, centerOf, CREAM, GOLD } from './layout';
import type { GameConfig } from './schema';

export type Feedback = {
  sfx: Sfx | null;
  note: string | null;
  fx: Fx[];
  clearSelection: boolean;
};

export function feedbackFor(config: GameConfig, result: Action, now: number, shake = -1): Feedback {
  if (result.type === 'cancel') return { sfx: null, note: null, fx: [], clearSelection: false };
  if (result.type === 'reject') {
    const fx: Fx[] = [];
    if (shake >= 0) fx.push({ kind: 'shake', index: shake, t0: now, dur: 280 });
    return { sfx: 'reject', note: REASON[result.reason], fx, clearSelection: false };
  }
  const fx: Fx[] = [];
  let sfx: Sfx = 'ui';
  let note: string | null = null;
  let clearSelection = false;
  if (result.type === 'merge') {
    const rect = cellRect(config, result.to);
    const center = centerOf(rect);
    fx.push({ kind: 'pop', index: result.to, t0: now, dur: 320 });
    fx.push({
      kind: 'float',
      x: center.x,
      y: rect.y - 8,
      text: itemName(config, result.chain, result.lv),
      t0: now,
      dur: 1000,
      color: '#FFF6D8',
    });
    fx.push(sparkBits(center.x, center.y, now));
    if (result.unlocked.length) {
      note = '旁边的锁松开了';
      sfx = 'unlock';
    } else sfx = 'merge';
  } else if (result.type === 'spawn') {
    fx.push({ kind: 'pop', index: result.at, t0: now, dur: 280 });
    sfx = 'spawn';
  } else if (result.type === 'move') {
    sfx = 'ui';
  } else if (result.type === 'deliver') {
    const customer = customerOf(config, result.customer);
    fx.push({ kind: 'coin', x0: 360, y0: 420, x1: 300, y1: 38, t0: now, dur: 680 });
    fx.push({ kind: 'float', x: 360, y: 400, text: `+${result.reward}`, t0: now, dur: 900, color: GOLD });
    note = `${customer?.name ?? '客人'}很满意`;
    sfx = 'deliver';
  } else if (result.type === 'bundle') {
    note = '收集包交上去了';
    fx.push({ kind: 'float', x: 360, y: 360, text: '收集完成', t0: now, dur: 1000, color: CREAM });
    sfx = result.unlocked.length ? 'unlock' : 'deliver';
  } else if (result.type === 'sell') {
    note = `${result.name} 出货 +${result.coins}`;
    sfx = 'coin';
    clearSelection = true;
  } else {
    note = `体力 +${result.gain}`;
    sfx = 'coin';
  }
  return { sfx, note, fx, clearSelection };
}

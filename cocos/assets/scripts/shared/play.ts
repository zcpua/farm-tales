/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** Pointer decisions shared by the web page and the Cocos scene. */

import {
  activeBundle,
  buyEnergy,
  deliver,
  drop,
  produce,
  sell,
  submitBundle,
  type Action,
} from './game-core';
import { controls, type Control, type Tab } from './layout';
import type { GameConfig } from './schema';
import type { GameState } from './game-core';

export const RESET_NOTE = '农场回到第一天';
export const SELL_MISSING = '先点一件食材';

export type ControlEffect =
  | { type: 'none' }
  | { type: 'close-reset' }
  | { type: 'open-reset' }
  | { type: 'restart' }
  | { type: 'tab'; tab: Tab; openBundle?: boolean }
  | { type: 'cycle-bundle' }
  | { type: 'mute' }
  | { type: 'editor' }
  | { type: 'note'; text: string }
  | { type: 'action'; action: Action; shake?: number };

export function uiControls(
  config: GameConfig,
  state: GameState,
  tab: Tab,
  resetOpen: boolean,
  bundleOpen: boolean,
): Control[] {
  return controls(config, tab, resetOpen, bundleOpen, state.orders.length, Boolean(activeBundle(config, state)));
}

export function runControl(config: GameConfig, state: GameState, id: string, selected: number, now: number): ControlEffect {
  if (id === 'shade' || id === 'reset-stay') return { type: 'close-reset' };
  if (id === 'energy') return { type: 'action', action: buyEnergy(config, state, now) };
  if (id === 'ship-top' || id === 'tab-ship') return { type: 'tab', tab: 'ship' };
  if (id === 'tab-bundles') return { type: 'tab', tab: 'bundles', openBundle: true };
  if (id === 'tab-guests') return { type: 'tab', tab: 'guests' };
  if (id === 'bundle-next') {
    state.bundleCursor += 1;
    return { type: 'cycle-bundle' };
  }
  if (id === 'bundle-submit') {
    const bundle = activeBundle(config, state);
    if (!bundle) return { type: 'none' };
    return { type: 'action', action: submitBundle(config, state, bundle.id) };
  }
  if (id === 'mute') {
    state.muted = !state.muted;
    return { type: 'mute' };
  }
  if (id === 'reset') return { type: 'open-reset' };
  if (id === 'reset-clear') return { type: 'restart' };
  if (id === 'editor') return { type: 'editor' };
  if (id === 'sell') {
    if (selected < 0) return { type: 'note', text: SELL_MISSING };
    return { type: 'action', action: sell(config, state, selected), shake: selected };
  }
  if (id.startsWith('card-')) return { type: 'action', action: deliver(config, state, Number(id.slice(5))) };
  return { type: 'none' };
}

export type CellRelease =
  | { kind: 'select'; index: number }
  | { kind: 'shake'; index: number }
  | { kind: 'apply'; action: Action; shake: number; selected: number };

export function releaseCell(
  config: GameConfig,
  state: GameState,
  from: number,
  moved: boolean,
  target: number,
  selected: number,
  now: number,
): CellRelease {
  if (!moved) {
    const cell = state.board[from];
    if (cell?.t === 'p') {
      return { kind: 'apply', action: produce(config, state, from, now), shake: from, selected: from };
    }
    if (selected >= 0 && selected !== from) {
      const action = drop(config, state, selected, from);
      const next = action.type === 'merge' || action.type === 'move' ? -1 : from;
      return { kind: 'apply', action, shake: selected, selected: next };
    }
    return { kind: 'select', index: selected === from ? -1 : from };
  }
  if (target < 0) return { kind: 'shake', index: from };
  return { kind: 'apply', action: drop(config, state, from, target), shake: from, selected: -1 };
}

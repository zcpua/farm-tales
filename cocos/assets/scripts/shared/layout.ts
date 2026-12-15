/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** 720×1280 layout shared by the web canvas and the Cocos scene, so hit targets match. */

import type { GameConfig } from './schema';

export const W = 720;
export const H = 1280;
export const INK = '#3A2415';
export const CREAM = '#F8E7C4';
export const GOLD = '#E6B325';
export const GREEN = '#3C9A45';

export type Rect = { x: number; y: number; w: number; h: number };
export type Tab = 'bundles' | 'guests' | 'ship';
export type Align = 'left' | 'center' | 'right';
export type Control = { id: string } & Rect;

export type Metrics = {
  frame: Rect;
  cell: number;
  gap: number;
  ox: number;
  oy: number;
  panel: Rect;
};

export function metrics(config: GameConfig): Metrics {
  const frame = { x: 22, y: 636, w: 676, h: 540 };
  const pad = 14;
  const gap = 4;
  const innerW = frame.w - pad * 2;
  const innerH = frame.h - pad * 2 - 28;
  const cell = Math.floor(Math.min(
    (innerW - gap * (config.cols - 1)) / config.cols,
    (innerH - gap * (config.rows - 1)) / config.rows,
  ));
  const gridW = cell * config.cols + gap * (config.cols - 1);
  const gridH = cell * config.rows + gap * (config.rows - 1);
  return {
    frame,
    cell,
    gap,
    ox: frame.x + (frame.w - gridW) / 2,
    oy: frame.y + pad + Math.max(0, (innerH - gridH) / 2),
    panel: { x: 36, y: 228, w: 648, h: 392 },
  };
}

export function cellRect(config: GameConfig, index: number): Rect {
  const box = metrics(config);
  const col = index % config.cols;
  const row = Math.floor(index / config.cols);
  return {
    x: box.ox + col * (box.cell + box.gap),
    y: box.oy + row * (box.cell + box.gap),
    w: box.cell,
    h: box.cell,
  };
}

export function pointIn(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h;
}

export function hitCell(config: GameConfig, x: number, y: number): number {
  for (let i = 0; i < config.cols * config.rows; i += 1) {
    if (pointIn(cellRect(config, i), x, y)) return i;
  }
  return -1;
}

export function centerOf(rect: Rect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function tabButtons(): Control[] {
  return [
    { id: 'tab-bundles', x: 16, y: 1190, w: 220, h: 72 },
    { id: 'tab-guests', x: 248, y: 1190, w: 220, h: 72 },
    { id: 'tab-ship', x: 480, y: 1190, w: 220, h: 72 },
  ];
}

export function controls(
  config: GameConfig,
  tab: Tab,
  resetOpen: boolean,
  bundleOpen: boolean,
  orders: number,
  showSubmit: boolean,
): Control[] {
  if (resetOpen) {
    return [
      { id: 'shade', x: 0, y: 0, w: W, h: H },
      { id: 'reset-stay', x: 160, y: 640, w: 160, h: 52 },
      { id: 'reset-clear', x: 400, y: 640, w: 160, h: 52 },
    ];
  }
  const list: Control[] = [
    { id: 'energy', x: 18, y: 16, w: 220, h: 44 },
    { id: 'ship-top', x: 548, y: 16, w: 150, h: 44 },
    ...tabButtons(),
  ];
  const panel = metrics(config).panel;
  if (tab === 'bundles' && bundleOpen) {
    list.push({ id: 'bundle-next', x: panel.x + panel.w - 78, y: panel.y + 18, w: 52, h: 42 });
    if (showSubmit) list.push({ id: 'bundle-submit', x: panel.x + panel.w / 2 - 90, y: panel.y + 226, w: 180, h: 46 });
  }
  if (tab === 'guests') {
    list.push({ id: 'mute', x: panel.x + 250, y: panel.y + 16, w: 100, h: 40 });
    list.push({ id: 'reset', x: panel.x + 360, y: panel.y + 16, w: 100, h: 40 });
    list.push({ id: 'editor', x: panel.x + 470, y: panel.y + 16, w: 150, h: 40 });
    for (let i = 0; i < orders; i += 1) {
      const rect = { x: panel.x + 24, y: panel.y + 72 + i * 100, w: panel.w - 48, h: 92 };
      list.push({ id: `card-${i}`, x: rect.x + rect.w - 120, y: rect.y + 24, w: 100, h: 44 });
    }
  }
  if (tab === 'ship') {
    list.push({ id: 'sell', x: panel.x + panel.w / 2 - 90, y: panel.y + 270, w: 180, h: 52 });
  }
  return list;
}

export function hitControl(list: Control[], x: number, y: number): string | null {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const hit = list[i];
    if (hit && pointIn(hit, x, y)) return hit.id;
  }
  return null;
}

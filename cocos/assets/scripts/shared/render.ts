/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** Frame drawing shared by the web canvas and the Cocos scene. */

import type { Fx } from './fx';
import {
  activeBundle,
  bundleReady,
  countItems,
  customerOf,
  itemName,
  itemSprite,
  orderReady,
  producerOf,
  regenLeftMs,
  sellPrice,
  type GameState,
} from './game-core';
import {
  cellRect,
  CREAM,
  GOLD,
  GREEN,
  H,
  INK,
  metrics,
  W,
  type Align,
  type Rect,
  type Tab,
} from './layout';
import type { GameConfig } from './schema';

export type CellDrag = { index: number; x: number; y: number; moved: boolean };

export type Painter = {
  fill(x: number, y: number, w: number, h: number, color: string, alpha?: number): void;
  stroke(x: number, y: number, w: number, h: number, color: string, width: number): void;
  poly(points: { x: number; y: number }[], color: string, alpha?: number): void;
  blit(name: string | null, x: number, y: number, scale: number, alpha?: number): void;
  text(
    id: string,
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align?: Align,
    alpha?: number,
    shadow?: boolean,
  ): void;
  /** Draw a named bitmap centered on x. Return false when it is not ready. */
  image?(name: string, x: number, y: number, w: number): boolean;
};

export type Frame = {
  config: GameConfig;
  state: GameState;
  tab: Tab;
  selected: number;
  drag: CellDrag | null;
  fx: Fx[];
  now: number;
  nowMs: number;
  tip: string;
  tipUntil: number;
  resetOpen: boolean;
  bundleOpen: boolean;
};

function label(
  p: Painter,
  id: string,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: Align = 'left',
): void {
  p.text(id, value, x, y, size, color, align, 1, true);
}

function brass(p: Painter, x: number, y: number): void {
  p.fill(x, y, 16, 16, '#F0D48A');
  p.fill(x + 4, y + 4, 8, 8, '#A56B32');
  p.fill(x + 6, y + 6, 4, 4, '#F8E7B0');
}

function woodPanel(p: Painter, x: number, y: number, w: number, h: number, fill = '#C4894A'): void {
  p.fill(x, y, w, h, '#5C3A22');
  p.fill(x + 7, y + 7, w - 14, h - 14, fill);
  for (let row = y + 12; row < y + h - 10; row += 11) p.fill(x + 10, row, w - 20, 2, 'rgba(255,236,196,0.16)');
  brass(p, x + 4, y + 4);
  brass(p, x + w - 20, y + 4);
  brass(p, x + 4, y + h - 20);
  brass(p, x + w - 20, y + h - 20);
}

function parchment(p: Painter, x: number, y: number, w: number, h: number): void {
  p.fill(x, y, w, h, '#E7C99A');
  p.fill(x + 6, y + 6, w - 12, h - 12, '#F6E4C0');
  for (let row = y + 16; row < y + h - 10; row += 14) p.fill(x + 12, row, w - 24, 1, 'rgba(120,72,36,0.08)');
}

function button(
  p: Painter,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  kind: 'green' | 'wood' | 'red',
  hot: boolean,
): void {
  const fill = kind === 'green' ? (hot ? GREEN : '#6E8A62') : kind === 'red' ? '#D24B4B' : (hot ? '#E7C27A' : '#C49555');
  const edge = kind === 'green' ? '#246B32' : kind === 'red' ? '#8E2430' : '#6B4224';
  p.fill(x, y, w, h, edge);
  p.fill(x + 3, y + 3, w - 6, h - 6, fill);
  p.fill(x + 5, y + 5, w - 10, 4, 'rgba(255,255,255,0.28)');
  if (!text) return;
  label(p, id, text, x + w / 2, y + h / 2 + 1, Math.min(22, h - 10), kind === 'wood' ? INK : '#FFF8E8', 'center');
}

function drawWindow(p: Painter, x: number, y: number): void {
  p.fill(x, y, 78, 64, '#5C3A22');
  p.fill(x + 6, y + 6, 30, 24, '#F8E7B0');
  p.fill(x + 42, y + 6, 30, 24, '#F8E7B0');
  p.fill(x + 6, y + 34, 30, 24, '#F8E7B0');
  p.fill(x + 42, y + 34, 30, 24, '#F8E7B0');
  p.fill(x + 8, y + 8, 8, 16, 'rgba(255,255,255,0.45)');
}

function drawRoom(p: Painter, time: number): void {
  p.fill(12, 74, 696, 210, '#6A432C');
  for (let y = 82; y < 210; y += 16) {
    p.fill(24, y, 672, 14, ((y / 16) | 0) % 2 === 0 ? '#A86B3E' : '#8C5730');
  }
  p.poly([{ x: 360, y: 78 }, { x: 40, y: 168 }, { x: 680, y: 168 }], '#4E311C');
  drawWindow(p, 78, 96);
  drawWindow(p, 564, 96);
  for (let i = 0; i < 6; i += 1) {
    p.fill(12, 198 + i * 14, 696, 14, i % 2 === 0 ? '#E2B56E' : '#C9954C');
    p.fill(12, 210 + i * 14, 696, 2, 'rgba(92,58,34,0.25)');
  }
  if (p.image?.('logo', 360, 82, 300)) {
    p.fill(244, 76, 6, 14, '#6B4224');
    p.fill(470, 76, 6, 14, '#6B4224');
  } else {
    woodPanel(p, 214, 92, 292, 48, '#C9954C');
    p.fill(248, 78, 6, 16, '#6B4224');
    p.fill(466, 78, 6, 16, '#6B4224');
    label(p, 'room-title', '社区小屋', 360, 116, 24, INK, 'center');
  }
  p.fill(250, 168, 150, 10, '#6B4224');
  p.fill(262, 178, 10, 28, '#6B4224');
  p.fill(378, 178, 10, 28, '#6B4224');
  p.fill(268, 156, 46, 14, '#7EB0D4');
  p.blit('bench', 318, 148, 2);
  p.fill(500, 150, 54, 46, '#C9954C');
  p.fill(508, 132, 38, 28, '#F6E4C0');
  p.fill(512, 148, 30, 3, '#5C3A22');
  const bob = Math.sin(time / 500) * 2;
  p.blit('pip', 430, 168 + bob, 3);
  p.blit('pip', 560, 176 - bob, 3);
}

function drawHud(p: Painter, config: GameConfig, state: GameState, nowMs: number): void {
  woodPanel(p, 8, 8, 704, 60, '#C9954C');
  woodPanel(p, 18, 16, 220, 44, '#F0D7A4');
  p.blit('bolt', 26, 24, 2);
  label(p, 'energy-num', `${state.energy}/${config.energyMax}`, 66, 32, 20, INK, 'left');
  const left = Math.ceil(regenLeftMs(config, state, nowMs) / 1000);
  p.text(
    'energy-sub',
    state.energy >= config.energyMax ? '已满 · 点这里买' : `${left}秒 +1 · 点这里买`,
    66,
    50,
    12,
    '#6B4224',
    'left',
    1,
    false,
  );
  woodPanel(p, 250, 16, 180, 44, '#F0D7A4');
  p.blit('coin', 260, 24, 2);
  label(p, 'coins', String(state.coins), 300, 38, 22, INK, 'left');
  button(p, 'ship-top', 548, 16, 150, 44, '', 'wood', true);
  p.blit('chest', 560, 22, 2);
  label(p, 'ship-label', '出货', 640, 38, 20, INK, 'center');
}

function slotState(have: number, need: number): 'done' | 'glow' | 'count' {
  if (have >= need) return 'done';
  if (have > 0) return 'glow';
  return 'count';
}

function drawSlot(
  p: Painter,
  id: string,
  rect: Rect,
  sprite: string | null,
  have: number,
  need: number,
  glow: boolean,
): void {
  p.fill(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, glow ? '#E6B325' : '#8A5A32');
  p.fill(rect.x, rect.y, rect.w, rect.h, glow ? '#FFF6D0' : '#F8E7C4');
  if (glow) p.fill(rect.x + 6, rect.y + 6, rect.w - 12, rect.h - 12, 'rgba(255,220,120,0.45)');
  if (sprite) p.blit(sprite, rect.x + (rect.w - 48) / 2, rect.y + 16, 3);
  if (have >= need) p.blit('check', rect.x + rect.w - 36, rect.y + rect.h - 36, 2);
  else button(p, id, rect.x + rect.w - 58, rect.y + rect.h - 32, 50, 24, `${have}/${need}`, 'red', true);
}

function drawBundle(p: Painter, config: GameConfig, state: GameState): void {
  const panel = metrics(config).panel;
  woodPanel(p, panel.x, panel.y, panel.w, panel.h, '#C9954C');
  p.blit('star', panel.x + panel.w / 2 - 24, panel.y - 28, 3);
  parchment(p, panel.x + 16, panel.y + 16, panel.w - 32, 46);
  const bundle = activeBundle(config, state);
  label(p, 'bundle-title', bundle ? bundle.name : '收集包都完成了', panel.x + panel.w / 2, panel.y + 40, 26, INK, 'center');
  button(p, 'bundle-next', panel.x + panel.w - 78, panel.y + 18, 52, 42, '关', 'red', true);
  if (!bundle) {
    label(p, 'bundle-done', '社区小屋的锁都打开了', panel.x + panel.w / 2, panel.y + 180, 20, INK, 'center');
    return;
  }
  const ready = bundleReady(state, bundle);
  bundle.wants.slice(0, 3).forEach((want, index) => {
    const count = Math.min(bundle.wants.length, 3);
    const w = 150;
    const gap = 18;
    const total = count * w + (count - 1) * gap;
    const x = panel.x + (panel.w - total) / 2 + index * (w + gap);
    const have = countItems(state, want.c, want.lv);
    const sprite = itemSprite(config, { t: 'i', c: want.c, lv: want.lv });
    const glow = slotState(have, want.n) === 'glow'
      || index === bundle.wants.findIndex((item) => countItems(state, item.c, item.lv) < item.n);
    drawSlot(p, `slot-count-${index}`, { x, y: panel.y + 84, w, h: 128 }, sprite, have, want.n, glow && have < want.n);
    label(p, `slot-name-${index}`, itemName(config, want.c, want.lv), x + w / 2, panel.y + 78, 14, INK, 'center');
  });
  button(p, 'bundle-submit', panel.x + panel.w / 2 - 90, panel.y + 226, 180, 46, '提交', 'green', ready);
  p.fill(panel.x + 28, panel.y + 286, panel.w - 56, 8, '#8A5A32');
  label(p, 'reward-title', '奖励', panel.x + panel.w / 2, panel.y + 310, 16, INK, 'center');
  const rewards = bundle.rewards.slice(0, 4);
  const gap = 8;
  const cardW = Math.floor((panel.w - 40 - gap * Math.max(0, rewards.length - 1)) / Math.max(1, rewards.length));
  rewards.forEach((reward, index) => {
    const x = panel.x + 20 + index * (cardW + gap);
    const y = panel.y + 324;
    woodPanel(p, x, y, cardW, 52, '#F0D7A4');
    if (reward.type === 'energy') {
      p.blit('bolt', x + 6, y + 10, 2);
      label(p, `reward-${index}`, `+${reward.n}`, x + cardW / 2 + 8, y + 26, 16, INK, 'center');
    } else if (reward.type === 'coins') {
      p.blit('coin', x + 6, y + 10, 2);
      label(p, `reward-${index}`, `+${reward.n}`, x + cardW / 2 + 8, y + 26, 16, INK, 'center');
    } else if (reward.type === 'producer') {
      const producer = producerOf(config, reward.id);
      p.blit(producer?.sprite ?? 'chest', x + 6, y + 8, 2);
      label(p, `reward-${index}`, producer?.name ?? '建筑', x + cardW / 2 + 6, y + 26, 14, INK, 'center');
    } else {
      p.blit('vine', x + 6, y + 8, 2);
      label(p, `reward-${index}`, '开锁', x + cardW / 2 + 6, y + 26, 14, INK, 'center');
    }
  });
}

function drawGuest(p: Painter, config: GameConfig, state: GameState): void {
  const panel = metrics(config).panel;
  woodPanel(p, panel.x, panel.y, panel.w, panel.h, '#C9954C');
  label(p, 'guests-title', '客人订单', panel.x + 28, panel.y + 36, 24, INK, 'left');
  button(p, 'mute', panel.x + 250, panel.y + 16, 100, 40, state.muted ? '静音' : '音效', 'wood', false);
  button(p, 'reset', panel.x + 360, panel.y + 16, 100, 40, '重开', 'wood', false);
  button(p, 'editor', panel.x + 470, panel.y + 16, 150, 40, '编辑器', 'green', true);
  state.orders.slice(0, 3).forEach((order, index) => {
    const rect = { x: panel.x + 24, y: panel.y + 72 + index * 100, w: panel.w - 48, h: 92 };
    const ready = orderReady(state, order);
    parchment(p, rect.x, rect.y, rect.w, rect.h);
    const customer = customerOf(config, order.customer);
    p.blit(customer?.sprite ?? 'pip', rect.x + 10, rect.y + 14, 3);
    label(p, `guest-name-${index}`, customer?.name ?? '客人', rect.x + 70, rect.y + 28, 18, INK, 'left');
    const want = order.wants[0];
    if (!want) return;
    const have = countItems(state, want.c, want.lv);
    p.blit(itemSprite(config, { t: 'i', c: want.c, lv: want.lv }), rect.x + 180, rect.y + 16, 2);
    label(p, `guest-want-${index}`, `${itemName(config, want.c, want.lv)} ${have}/${want.n}`, rect.x + 230, rect.y + 36, 16, INK, 'left');
    p.blit('coin', rect.x + 400, rect.y + 22, 2);
    label(p, `guest-reward-${index}`, String(order.reward), rect.x + 438, rect.y + 38, 16, INK, 'left');
    button(p, `card-${index}`, rect.x + rect.w - 120, rect.y + 24, 100, 44, ready ? '上菜' : '还差', 'green', ready);
  });
}

function drawShip(p: Painter, config: GameConfig, state: GameState, selected: number): void {
  const panel = metrics(config).panel;
  woodPanel(p, panel.x, panel.y, panel.w, panel.h, '#C9954C');
  parchment(p, panel.x + 24, panel.y + 24, panel.w - 48, panel.h - 48);
  label(p, 'ship-title', '出货箱', panel.x + panel.w / 2, panel.y + 64, 28, INK, 'center');
  p.blit('chest', panel.x + 80, panel.y + 40, 3);
  const cell = selected >= 0 ? state.board[selected] : null;
  if (cell?.t === 'i') {
    p.blit(itemSprite(config, cell), panel.x + panel.w / 2 - 32, panel.y + 110, 4);
    label(p, 'ship-name', itemName(config, cell.c, cell.lv), panel.x + panel.w / 2, panel.y + 200, 22, INK, 'center');
    label(p, 'ship-price', `可卖 ${sellPrice(config, cell)} 金币`, panel.x + panel.w / 2, panel.y + 236, 18, '#6B4224', 'center');
    button(p, 'sell', panel.x + panel.w / 2 - 90, panel.y + 270, 180, 52, '出售', 'green', true);
  } else {
    label(p, 'ship-empty', '点选棋盘上的食材', panel.x + panel.w / 2, panel.y + 180, 22, INK, 'center');
    label(p, 'ship-hint', '建筑和锁格不能出货', panel.x + panel.w / 2, panel.y + 220, 16, '#6B4224', 'center');
    button(p, 'sell', panel.x + panel.w / 2 - 90, panel.y + 270, 180, 52, '出售', 'green', false);
  }
}

function popScale(u: number): number {
  if (u < 0.35) return 0.45 + (u / 0.35) * 0.85;
  return 1.3 - ((u - 0.35) / 0.65) * 0.3;
}

function drawBoard(p: Painter, frame: Frame): void {
  const { config, state, selected, drag, fx, now } = frame;
  const box = metrics(config);
  woodPanel(p, box.frame.x, box.frame.y, box.frame.w, box.frame.h, '#8A5A32');
  for (let i = 0; i < config.cols * config.rows; i += 1) {
    const rect = cellRect(config, i);
    const cell = state.board[i];
    const shake = fx.find((item) => item.kind === 'shake' && item.index === i && now - item.t0 < item.dur);
    let ox = 0;
    if (shake && shake.kind === 'shake') {
      const u = (now - shake.t0) / shake.dur;
      ox = Math.sin(u * Math.PI * 6) * 4 * (1 - u);
    }
    const x = rect.x + ox;
    const alt = ((i % config.cols) + Math.floor(i / config.cols)) % 2 === 0;
    p.fill(x, rect.y, rect.w, rect.h, cell?.t === 'lock' ? (alt ? '#C4A574' : '#B08A5A') : (alt ? '#F0D7B0' : '#E4C496'));
    if (selected === i && cell?.t !== 'lock') p.stroke(x + 2, rect.y + 2, rect.w - 4, rect.h - 4, GOLD, 3);
    if (!cell) continue;
    const hidden = Boolean(drag && drag.index === i && drag.moved);
    const pop = fx.find((item) => item.kind === 'pop' && item.index === i && now - item.t0 < item.dur);
    let scale = cell.t === 'p' || cell.t === 'lock' ? 2 : 3;
    if (pop && pop.kind === 'pop') scale *= popScale((now - pop.t0) / pop.dur);
    const size = 16 * scale;
    p.blit(itemSprite(config, cell), x + (rect.w - size) / 2, rect.y + (cell.t === 'i' ? 4 : 8), scale, hidden ? 0.25 : 1);
    if (cell.t === 'p') {
      p.text(`prod-${i}`, producerOf(config, cell.id)?.name ?? '', x + rect.w / 2, rect.y + rect.h - 10, 12, '#3E6B30', 'center', 1, false);
    } else if (cell.t === 'i') {
      const total = cell.lv * 6 + (cell.lv - 1) * 2;
      let px = x + (rect.w - Math.min(total, rect.w - 8)) / 2;
      for (let lv = 1; lv <= Math.min(5, cell.lv); lv += 1) {
        p.fill(px, rect.y + rect.h - 10, 6, 6, GOLD);
        px += 8;
      }
    }
  }
  if (drag?.moved) {
    const cell = state.board[drag.index];
    if (cell && cell.t !== 'lock') p.blit(itemSprite(config, cell), drag.x - 24, drag.y - 36, 3);
  }
  p.text('board-hint', '拖动或点选，两个相同的就合成', box.frame.x + box.frame.w / 2, box.frame.y + box.frame.h - 16, 14, CREAM, 'center', 1, false);
}

function drawTabs(p: Painter, tab: Tab): void {
  const labels: { id: Tab; text: string }[] = [
    { id: 'bundles', text: '收集包' },
    { id: 'guests', text: '客人' },
    { id: 'ship', text: '出货箱' },
  ];
  labels.forEach((item, index) => {
    const x = 16 + index * 232;
    button(p, `tab-${item.id}`, x, 1190, 220, 72, item.text, 'wood', tab === item.id);
    if (item.id === 'ship') p.blit('chest', x + 18, 1210, 2);
    if (item.id === 'bundles' && tab === item.id) p.blit('star', x + 18, 1208, 2);
  });
}

function drawFx(p: Painter, fx: Fx[], now: number): void {
  fx.forEach((item, index) => {
    const u = (now - item.t0) / item.dur;
    if (u < 0 || u >= 1) return;
    if (item.kind === 'float') {
      p.text(`fx-float-${index}`, item.text, item.x, item.y - u * 36, 20, item.color ?? CREAM, 'center', 1 - u, true);
    } else if (item.kind === 'spark') {
      for (const bit of item.bits) {
        p.fill(item.x + bit.dx * u - 2, item.y + bit.dy * u - 2, 4, 4, bit.color, 1 - u);
      }
    } else if (item.kind === 'coin') {
      const eased = 1 - (1 - u) * (1 - u);
      p.blit('coin', item.x0 + (item.x1 - item.x0) * eased - 12, item.y0 + (item.y1 - item.y0) * eased - Math.sin(u * Math.PI) * 30 - 12, 2);
    }
  });
}

function drawReset(p: Painter): void {
  p.fill(0, 0, W, H, 'rgba(36, 22, 15, 0.55)');
  woodPanel(p, 110, 470, 500, 250);
  parchment(p, 130, 490, 460, 210);
  label(p, 'reset-title', '重新开张？', 360, 540, 28, INK, 'center');
  label(p, 'reset-body', '田地、金币和收集包会回到第一天。', 360, 590, 16, '#6B4224', 'center');
  button(p, 'reset-stay', 160, 640, 160, 52, '留下', 'wood', false);
  button(p, 'reset-clear', 400, 640, 160, 52, '清空', 'red', true);
}

export function paintFrame(p: Painter, frame: Frame): void {
  const { config, state, tab, now, nowMs } = frame;
  p.fill(0, 0, W, H, '#3A2416');
  drawHud(p, config, state, nowMs);
  if (tab === 'bundles') drawRoom(p, now);
  else {
    p.fill(12, 74, 696, 146, '#6A432C');
    if (p.image?.('logo', 360, 92, 480)) label(p, 'scene-title', config.title, 360, 204, 24, CREAM, 'center');
    else label(p, 'scene-title', config.title, 360, 150, 28, CREAM, 'center');
  }
  if (tab === 'bundles' && frame.bundleOpen) drawBundle(p, config, state);
  if (tab === 'guests') drawGuest(p, config, state);
  if (tab === 'ship') drawShip(p, config, state, frame.selected);
  drawBoard(p, frame);
  drawTabs(p, tab);
  drawFx(p, frame.fx, now);
  if (frame.tip && now < frame.tipUntil) {
    woodPanel(p, 160, 588, 400, 40, '#F0D7A4');
    label(p, 'tip', frame.tip, 360, 608, 16, INK, 'center');
  }
  if (frame.resetOpen) drawReset(p);
}

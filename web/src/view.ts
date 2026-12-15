import { blit } from './art';
import { play, unlockAudio, type Sfx } from './audio';
import {
  REASON,
  activeBundle,
  bundleReady,
  buyEnergy,
  countItems,
  customerOf,
  deliver,
  drop,
  findMergePair,
  firstProducer,
  freshState,
  itemName,
  itemSprite,
  normalize,
  orderReady,
  produce,
  producerOf,
  regenLeftMs,
  ruleLabel,
  sell,
  sellPrice,
  submitBundle,
  syncEnergy,
  type Action,
  type GameState,
  type RuntimeCell,
} from './game-core';
import { SAVE_KEY, type GameConfig } from './schema';

type Rect = { x: number; y: number; w: number; h: number };
type Tab = 'bundles' | 'guests' | 'ship';
type Align = 'left' | 'center' | 'right';
type Control = { id: string } & Rect;
type Drag =
  | { kind: 'ui'; id: string; pointerId: number }
  | { kind: 'cell'; index: number; pointerId: number; x: number; y: number; sx: number; sy: number; moved: boolean };
type Fx =
  | { kind: 'shake'; index: number; t0: number; dur: number }
  | { kind: 'pop'; index: number; t0: number; dur: number }
  | { kind: 'float'; x: number; y: number; text: string; t0: number; dur: number; color?: string }
  | { kind: 'spark'; x: number; y: number; t0: number; dur: number; bits: { dx: number; dy: number; color: string }[] }
  | { kind: 'coin'; x0: number; y0: number; x1: number; y1: number; t0: number; dur: number };

const W = 720;
const H = 1280;
const INK = '#3A2415';
const CREAM = '#F8E7C4';
const GOLD = '#E6B325';
const GREEN = '#3C9A45';

type Metrics = {
  frame: Rect;
  cell: number;
  gap: number;
  ox: number;
  oy: number;
  panel: Rect;
};

function metrics(config: GameConfig): Metrics {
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

function cellRect(config: GameConfig, index: number): Rect {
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

function pointIn(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}

function hitCell(config: GameConfig, x: number, y: number): number {
  for (let i = 0; i < config.cols * config.rows; i += 1) {
    if (pointIn(cellRect(config, i), x, y)) return i;
  }
  return -1;
}

function centerOf(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

function font(ctx: CanvasRenderingContext2D, size: number, weight = ''): void {
  ctx.font = `${weight} ${size}px "WenQuanYi Micro Hei", "Droid Sans Fallback", sans-serif`;
  ctx.textBaseline = 'middle';
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, align: Align = 'left'): void {
  font(ctx, size);
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(60,32,16,0.35)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function brass(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#F0D48A';
  ctx.fillRect(x, y, 16, 16);
  ctx.fillStyle = '#A56B32';
  ctx.fillRect(x + 4, y + 4, 8, 8);
  ctx.fillStyle = '#F8E7B0';
  ctx.fillRect(x + 6, y + 6, 4, 4);
}

function woodPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = '#C4894A'): void {
  ctx.fillStyle = '#5C3A22';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
  ctx.fillStyle = 'rgba(255,236,196,0.16)';
  for (let row = y + 12; row < y + h - 10; row += 11) ctx.fillRect(x + 10, row, w - 20, 2);
  brass(ctx, x + 4, y + 4);
  brass(ctx, x + w - 20, y + 4);
  brass(ctx, x + 4, y + h - 20);
  brass(ctx, x + w - 20, y + h - 20);
}

function parchment(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = '#E7C99A';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#F6E4C0';
  ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
  ctx.fillStyle = 'rgba(120,72,36,0.08)';
  for (let row = y + 16; row < y + h - 10; row += 14) ctx.fillRect(x + 12, row, w - 24, 1);
}

function button(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string, kind: 'green' | 'wood' | 'red', hot: boolean): void {
  const fill = kind === 'green' ? (hot ? GREEN : '#6E8A62') : kind === 'red' ? '#D24B4B' : (hot ? '#E7C27A' : '#C49555');
  const edge = kind === 'green' ? '#246B32' : kind === 'red' ? '#8E2430' : '#6B4224';
  ctx.fillStyle = edge;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x + 5, y + 5, w - 10, 4);
  label(ctx, text, x + w / 2, y + h / 2 + 1, Math.min(22, h - 10), kind === 'wood' ? INK : '#FFF8E8', 'center');
}

function drawWindow(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#5C3A22';
  ctx.fillRect(x, y, 78, 64);
  ctx.fillStyle = '#F8E7B0';
  ctx.fillRect(x + 6, y + 6, 30, 24);
  ctx.fillRect(x + 42, y + 6, 30, 24);
  ctx.fillRect(x + 6, y + 34, 30, 24);
  ctx.fillRect(x + 42, y + 34, 30, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(x + 8, y + 8, 8, 16);
}

const logo = new Image();
logo.src = '/merge-valley-logo.png';

function drawLogo(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number): void {
  if (!logo.complete || logo.naturalWidth === 0) return;
  const h = Math.round((w * logo.naturalHeight) / logo.naturalWidth);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logo, Math.round(cx - w / 2), y, w, h);
  ctx.restore();
}

function drawRoom(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = '#6A432C';
  ctx.fillRect(12, 74, 696, 210);
  for (let y = 82; y < 210; y += 16) {
    ctx.fillStyle = ((y / 16) | 0) % 2 === 0 ? '#A86B3E' : '#8C5730';
    ctx.fillRect(24, y, 672, 14);
  }
  ctx.fillStyle = '#4E311C';
  ctx.beginPath();
  ctx.moveTo(360, 78);
  ctx.lineTo(40, 168);
  ctx.lineTo(680, 168);
  ctx.fill();
  drawWindow(ctx, 78, 96);
  drawWindow(ctx, 564, 96);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#E2B56E' : '#C9954C';
    ctx.fillRect(12, 198 + i * 14, 696, 14);
    ctx.fillStyle = 'rgba(92,58,34,0.25)';
    ctx.fillRect(12, 210 + i * 14, 696, 2);
  }
  ctx.fillStyle = '#6B4224';
  ctx.fillRect(244, 76, 6, 14);
  ctx.fillRect(470, 76, 6, 14);
  drawLogo(ctx, 360, 82, 300);

  ctx.fillStyle = '#6B4224';
  ctx.fillRect(250, 168, 150, 10);
  ctx.fillRect(262, 178, 10, 28);
  ctx.fillRect(378, 178, 10, 28);
  ctx.fillStyle = '#7EB0D4';
  ctx.fillRect(268, 156, 46, 14);
  blit(ctx, 'bench', 318, 148, 2);

  ctx.fillStyle = '#C9954C';
  ctx.fillRect(500, 150, 54, 46);
  ctx.fillStyle = '#F6E4C0';
  ctx.fillRect(508, 132, 38, 28);
  ctx.fillStyle = '#5C3A22';
  ctx.fillRect(512, 148, 30, 3);
  const bob = Math.sin(time / 500) * 2;
  blit(ctx, 'pip', 430, 168 + bob, 3);
  blit(ctx, 'pip', 560, 176 - bob, 3);
}

function drawHud(ctx: CanvasRenderingContext2D, config: GameConfig, state: GameState, now: number): void {
  woodPanel(ctx, 8, 8, 704, 60, '#C9954C');
  woodPanel(ctx, 18, 16, 220, 44, '#F0D7A4');
  blit(ctx, 'bolt', 26, 24, 2);
  label(ctx, `${state.energy}/${config.energyMax}`, 66, 32, 20, INK, 'left');
  font(ctx, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#6B4224';
  const left = Math.ceil(regenLeftMs(config, state, now) / 1000);
  ctx.fillText(state.energy >= config.energyMax ? '已满 · 点这里买' : `${left}秒 +1 · 点这里买`, 66, 50);

  woodPanel(ctx, 250, 16, 180, 44, '#F0D7A4');
  blit(ctx, 'coin', 260, 24, 2);
  label(ctx, String(state.coins), 300, 38, 22, INK, 'left');

  button(ctx, 548, 16, 150, 44, '', 'wood', true);
  blit(ctx, 'chest', 560, 22, 2);
  label(ctx, '出货', 640, 38, 20, INK, 'center');
}

function slotState(have: number, need: number): 'done' | 'glow' | 'count' {
  if (have >= need) return 'done';
  if (have > 0) return 'glow';
  return 'count';
}

function drawSlot(ctx: CanvasRenderingContext2D, r: Rect, sprite: string | null, have: number, need: number, glow: boolean): void {
  ctx.fillStyle = glow ? '#E6B325' : '#8A5A32';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.fillStyle = glow ? '#FFF6D0' : '#F8E7C4';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  if (glow) {
    ctx.fillStyle = 'rgba(255,220,120,0.45)';
    ctx.fillRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
  }
  if (sprite) blit(ctx, sprite, r.x + (r.w - 48) / 2, r.y + 16, 3);
  if (have >= need) blit(ctx, 'check', r.x + r.w - 36, r.y + r.h - 36, 2);
  else {
    button(ctx, r.x + r.w - 58, r.y + r.h - 32, 50, 24, `${have}/${need}`, 'red', true);
  }
}

function drawBundle(ctx: CanvasRenderingContext2D, config: GameConfig, state: GameState): void {
  const panel = metrics(config).panel;
  woodPanel(ctx, panel.x, panel.y, panel.w, panel.h, '#C9954C');
  blit(ctx, 'star', panel.x + panel.w / 2 - 24, panel.y - 28, 3);
  parchment(ctx, panel.x + 16, panel.y + 16, panel.w - 32, 46);
  const bundle = activeBundle(config, state);
  label(ctx, bundle ? bundle.name : '收集包都完成了', panel.x + panel.w / 2, panel.y + 40, 26, INK, 'center');
  button(ctx, panel.x + panel.w - 78, panel.y + 18, 52, 42, '关', 'red', true);
  if (!bundle) {
    label(ctx, '社区小屋的锁都打开了', panel.x + panel.w / 2, panel.y + 180, 20, INK, 'center');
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
    const glow = slotState(have, want.n) === 'glow' || (index === bundle.wants.findIndex((item) => countItems(state, item.c, item.lv) < item.n));
    drawSlot(ctx, { x, y: panel.y + 84, w, h: 128 }, sprite, have, want.n, glow && have < want.n);
    label(ctx, itemName(config, want.c, want.lv), x + w / 2, panel.y + 78, 14, INK, 'center');
  });
  button(ctx, panel.x + panel.w / 2 - 90, panel.y + 226, 180, 46, '提交', 'green', ready);
  ctx.fillStyle = '#8A5A32';
  ctx.fillRect(panel.x + 28, panel.y + 286, panel.w - 56, 8);
  label(ctx, '奖励', panel.x + panel.w / 2, panel.y + 310, 16, INK, 'center');
  const rewards = bundle.rewards.slice(0, 4);
  const gap = 8;
  const cardW = Math.floor((panel.w - 40 - gap * Math.max(0, rewards.length - 1)) / Math.max(1, rewards.length));
  rewards.forEach((reward, index) => {
    const x = panel.x + 20 + index * (cardW + gap);
    const y = panel.y + 324;
    woodPanel(ctx, x, y, cardW, 52, '#F0D7A4');
    if (reward.type === 'energy') {
      blit(ctx, 'bolt', x + 6, y + 10, 2);
      label(ctx, `+${reward.n}`, x + cardW / 2 + 8, y + 26, 16, INK, 'center');
    } else if (reward.type === 'coins') {
      blit(ctx, 'coin', x + 6, y + 10, 2);
      label(ctx, `+${reward.n}`, x + cardW / 2 + 8, y + 26, 16, INK, 'center');
    } else if (reward.type === 'producer') {
      const producer = producerOf(config, reward.id);
      blit(ctx, producer?.sprite ?? 'chest', x + 6, y + 8, 2);
      label(ctx, producer?.name ?? '建筑', x + cardW / 2 + 6, y + 26, 14, INK, 'center');
    } else {
      blit(ctx, 'vine', x + 6, y + 8, 2);
      label(ctx, '开锁', x + cardW / 2 + 6, y + 26, 14, INK, 'center');
    }
  });
}

function drawGuest(ctx: CanvasRenderingContext2D, config: GameConfig, state: GameState): void {
  const panel = metrics(config).panel;
  woodPanel(ctx, panel.x, panel.y, panel.w, panel.h, '#C9954C');
  label(ctx, '客人订单', panel.x + 28, panel.y + 36, 24, INK, 'left');
  button(ctx, panel.x + 250, panel.y + 16, 100, 40, state.muted ? '静音' : '音效', 'wood', false);
  button(ctx, panel.x + 360, panel.y + 16, 100, 40, '重开', 'wood', false);
  button(ctx, panel.x + 470, panel.y + 16, 150, 40, '编辑器', 'green', true);
  state.orders.slice(0, 3).forEach((order, index) => {
    const r = { x: panel.x + 24, y: panel.y + 72 + index * 100, w: panel.w - 48, h: 92 };
    const ready = orderReady(state, order);
    parchment(ctx, r.x, r.y, r.w, r.h);
    const customer = customerOf(config, order.customer);
    blit(ctx, customer?.sprite ?? 'pip', r.x + 10, r.y + 14, 3);
    label(ctx, customer?.name ?? '客人', r.x + 70, r.y + 28, 18, INK, 'left');
    const want = order.wants[0];
    if (!want) return;
    const have = countItems(state, want.c, want.lv);
    blit(ctx, itemSprite(config, { t: 'i', c: want.c, lv: want.lv }), r.x + 180, r.y + 16, 2);
    label(ctx, `${itemName(config, want.c, want.lv)} ${have}/${want.n}`, r.x + 230, r.y + 36, 16, INK, 'left');
    blit(ctx, 'coin', r.x + 400, r.y + 22, 2);
    label(ctx, String(order.reward), r.x + 438, r.y + 38, 16, INK, 'left');
    button(ctx, r.x + r.w - 120, r.y + 24, 100, 44, ready ? '上菜' : '还差', 'green', ready);
  });
}

function drawShip(ctx: CanvasRenderingContext2D, config: GameConfig, state: GameState, selected: number): void {
  const panel = metrics(config).panel;
  woodPanel(ctx, panel.x, panel.y, panel.w, panel.h, '#C9954C');
  parchment(ctx, panel.x + 24, panel.y + 24, panel.w - 48, panel.h - 48);
  label(ctx, '出货箱', panel.x + panel.w / 2, panel.y + 64, 28, INK, 'center');
  blit(ctx, 'chest', panel.x + 80, panel.y + 40, 3);
  const cell = selected >= 0 ? state.board[selected] : null;
  if (cell?.t === 'i') {
    blit(ctx, itemSprite(config, cell), panel.x + panel.w / 2 - 32, panel.y + 110, 4);
    label(ctx, itemName(config, cell.c, cell.lv), panel.x + panel.w / 2, panel.y + 200, 22, INK, 'center');
    label(ctx, `可卖 ${sellPrice(config, cell)} 金币`, panel.x + panel.w / 2, panel.y + 236, 18, '#6B4224', 'center');
    button(ctx, panel.x + panel.w / 2 - 90, panel.y + 270, 180, 52, '出售', 'green', true);
  } else {
    label(ctx, '点选棋盘上的食材', panel.x + panel.w / 2, panel.y + 180, 22, INK, 'center');
    label(ctx, '建筑和锁格不能出货', panel.x + panel.w / 2, panel.y + 220, 16, '#6B4224', 'center');
    button(ctx, panel.x + panel.w / 2 - 90, panel.y + 270, 180, 52, '出售', 'green', false);
  }
}

function popScale(u: number): number {
  if (u < 0.35) return 0.45 + (u / 0.35) * 0.85;
  return 1.3 - ((u - 0.35) / 0.65) * 0.3;
}

function drawBoard(ctx: CanvasRenderingContext2D, config: GameConfig, state: GameState, selected: number, drag: Drag | null, fx: Fx[], now: number): void {
  const box = metrics(config);
  woodPanel(ctx, box.frame.x, box.frame.y, box.frame.w, box.frame.h, '#8A5A32');
  for (let i = 0; i < config.cols * config.rows; i += 1) {
    const rect = cellRect(config, i);
    const cell = state.board[i];
    const shake = fx.find((item) => item.kind === 'shake' && item.index === i && now - item.t0 < item.dur);
    let ox = 0;
    if (shake && shake.kind === 'shake') {
      const u = (now - shake.t0) / shake.dur;
      ox = Math.sin(u * Math.PI * 6) * 4 * (1 - u);
    }
    ctx.save();
    ctx.translate(ox, 0);
    const alt = ((i % config.cols) + Math.floor(i / config.cols)) % 2 === 0;
    ctx.fillStyle = cell?.t === 'lock' ? (alt ? '#C4A574' : '#B08A5A') : (alt ? '#F0D7B0' : '#E4C496');
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    if (selected === i && cell?.t !== 'lock') {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
    }
    if (cell) {
      const hidden = drag?.kind === 'cell' && drag.index === i && drag.moved;
      ctx.globalAlpha = hidden ? 0.25 : 1;
      const pop = fx.find((item) => item.kind === 'pop' && item.index === i && now - item.t0 < item.dur);
      let scale = cell.t === 'p' || cell.t === 'lock' ? 2 : 3;
      if (pop && pop.kind === 'pop') scale *= popScale((now - pop.t0) / pop.dur);
      const size = 16 * scale;
      blit(ctx, itemSprite(config, cell), rect.x + (rect.w - size) / 2, rect.y + (cell.t === 'i' ? 4 : 8), scale);
      ctx.globalAlpha = 1;
      if (cell.t === 'p') {
        font(ctx, 12);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#3E6B30';
        ctx.fillText(producerOf(config, cell.id)?.name ?? '', rect.x + rect.w / 2, rect.y + rect.h - 10);
      } else if (cell.t === 'i') {
        const total = cell.lv * 6 + (cell.lv - 1) * 2;
        let px = rect.x + (rect.w - Math.min(total, rect.w - 8)) / 2;
        for (let lv = 1; lv <= Math.min(5, cell.lv); lv += 1) {
          ctx.fillStyle = GOLD;
          ctx.fillRect(px, rect.y + rect.h - 10, 6, 6);
          px += 8;
        }
      }
    }
    ctx.restore();
  }
  if (drag?.kind === 'cell' && drag.moved) {
    const cell = state.board[drag.index];
    if (cell && cell.t !== 'lock') blit(ctx, itemSprite(config, cell), drag.x - 24, drag.y - 36, 3);
  }
  font(ctx, 14);
  ctx.textAlign = 'center';
  ctx.fillStyle = CREAM;
  ctx.fillText('拖动或点选，两个相同的就合成', box.frame.x + box.frame.w / 2, box.frame.y + box.frame.h - 16);
}

function drawTabs(ctx: CanvasRenderingContext2D, tab: Tab): void {
  const labels: { id: Tab; text: string }[] = [
    { id: 'bundles', text: '收集包' },
    { id: 'guests', text: '客人' },
    { id: 'ship', text: '出货箱' },
  ];
  labels.forEach((item, index) => {
    const x = 16 + index * 232;
    button(ctx, x, 1190, 220, 72, item.text, 'wood', tab === item.id);
    if (item.id === 'ship') blit(ctx, 'chest', x + 18, 1210, 2);
    if (item.id === 'bundles' && tab === item.id) blit(ctx, 'star', x + 18, 1208, 2);
  });
}

function drawFx(ctx: CanvasRenderingContext2D, fx: Fx[], now: number): void {
  for (const item of fx) {
    const u = (now - item.t0) / item.dur;
    if (u < 0 || u >= 1) continue;
    if (item.kind === 'float') {
      ctx.globalAlpha = 1 - u;
      label(ctx, item.text, item.x, item.y - u * 36, 20, item.color ?? CREAM, 'center');
      ctx.globalAlpha = 1;
    } else if (item.kind === 'spark') {
      ctx.globalAlpha = 1 - u;
      for (const bit of item.bits) {
        ctx.fillStyle = bit.color;
        ctx.fillRect(item.x + bit.dx * u - 2, item.y + bit.dy * u - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
    } else if (item.kind === 'coin') {
      const e = 1 - (1 - u) * (1 - u);
      blit(ctx, 'coin', item.x0 + (item.x1 - item.x0) * e - 12, item.y0 + (item.y1 - item.y0) * e - Math.sin(u * Math.PI) * 30 - 12, 2);
    }
  }
}

function drawReset(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(36, 22, 15, 0.55)';
  ctx.fillRect(0, 0, W, H);
  woodPanel(ctx, 110, 470, 500, 250);
  parchment(ctx, 130, 490, 460, 210);
  label(ctx, '重新开张？', 360, 540, 28, INK, 'center');
  label(ctx, '田地、金币和收集包会回到第一天。', 360, 590, 16, '#6B4224', 'center');
  button(ctx, 160, 640, 160, 52, '留下', 'wood', false);
  button(ctx, 400, 640, 160, 52, '清空', 'red', true);
}

function sparkBits(x: number, y: number): Fx {
  const colors = [GOLD, CREAM, '#FFFFFF', '#E24B4B'];
  const bits = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI * 2 * i) / 8;
    bits.push({ dx: Math.cos(a) * 40, dy: Math.sin(a) * 40, color: colors[i % colors.length] ?? GOLD });
  }
  return { kind: 'spark', x, y, t0: performance.now(), dur: 480, bits };
}

function tabButtons(): Control[] {
  return [
    { id: 'tab-bundles', x: 16, y: 1190, w: 220, h: 72 },
    { id: 'tab-guests', x: 248, y: 1190, w: 220, h: 72 },
    { id: 'tab-ship', x: 480, y: 1190, w: 220, h: 72 },
  ];
}

function controls(config: GameConfig, tab: Tab, resetOpen: boolean, bundleOpen: boolean, orders: number, showSubmit: boolean): Control[] {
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
      const r = { x: panel.x + 24, y: panel.y + 72 + i * 100, w: panel.w - 48, h: 92 };
      list.push({ id: `card-${i}`, x: r.x + r.w - 120, y: r.y + 24, w: 100, h: 44 });
    }
  }
  if (tab === 'ship') {
    list.push({ id: 'sell', x: panel.x + panel.w / 2 - 90, y: panel.y + 270, w: 180, h: 52 });
  }
  return list;
}

function hitControl(list: Control[], x: number, y: number): string | null {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const hit = list[i];
    if (hit && pointIn(hit, x, y)) return hit.id;
  }
  return null;
}

declare global {
  interface Window {
    __GAME?: {
      state: GameState;
      config: GameConfig;
      cellCenter: (index: number) => { x: number; y: number };
      findPair: () => [number, number] | null;
      readyOrder: () => number;
      producerIndex: (id?: string) => number;
      bundleReady: () => boolean;
      tab: Tab;
      W: number;
      H: number;
    };
  }
}

export function createGame(canvas: HTMLCanvasElement, config: GameConfig, options: { fresh?: boolean } = {}): { resize: () => void } {
  const surface = canvas.getContext('2d');
  if (!surface) throw new Error('画布不可用');
  const ctx: CanvasRenderingContext2D = surface;
  let state = freshState(config, Date.now());
  if (!options.fresh) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const parsed = raw ? normalize(config, JSON.parse(raw) as unknown, Date.now()) : null;
      if (parsed) state = parsed;
    } catch {
      state = freshState(config, Date.now());
    }
  }
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));

  let tab: Tab = 'bundles';
  let selected = -1;
  let drag: Drag | null = null;
  let resetOpen = false;
  let bundleOpen = true;
  let tip = '';
  let tipUntil = 0;
  const fx: Fx[] = [];

  function persist(): void {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  }

  function note(text: string, ms = 1600): void {
    tip = text;
    tipUntil = performance.now() + ms;
  }

  function sfx(kind: Sfx): void {
    play(kind, state.muted);
  }

  function pruneFx(now: number): void {
    for (let i = fx.length - 1; i >= 0; i -= 1) {
      const item = fx[i];
      if (item && now - item.t0 >= item.dur) fx.splice(i, 1);
    }
  }

  function apply(result: Action, extra: { shake?: number } = {}): void {
    const now = performance.now();
    if (result.type === 'cancel') return;
    if (result.type === 'reject') {
      note(REASON[result.reason]);
      sfx('reject');
      if (extra.shake != null && extra.shake >= 0) fx.push({ kind: 'shake', index: extra.shake, t0: now, dur: 280 });
      return;
    }
    if (result.type === 'merge') {
      const rect = cellRect(config, result.to);
      const c = centerOf(rect);
      fx.push({ kind: 'pop', index: result.to, t0: now, dur: 320 });
      fx.push({ kind: 'float', x: c.x, y: rect.y - 8, text: itemName(config, result.chain, result.lv), t0: now, dur: 1000, color: '#FFF6D8' });
      fx.push(sparkBits(c.x, c.y));
      if (result.unlocked.length) {
        note('旁边的锁松开了');
        sfx('unlock');
      } else sfx('merge');
    } else if (result.type === 'spawn') {
      fx.push({ kind: 'pop', index: result.at, t0: now, dur: 280 });
      sfx('spawn');
    } else if (result.type === 'move') {
      sfx('ui');
    } else if (result.type === 'deliver') {
      const customer = customerOf(config, result.customer);
      fx.push({ kind: 'coin', x0: 360, y0: 420, x1: 300, y1: 38, t0: now, dur: 680 });
      fx.push({ kind: 'float', x: 360, y: 400, text: `+${result.reward}`, t0: now, dur: 900, color: GOLD });
      note(`${customer?.name ?? '客人'}很满意`);
      sfx('deliver');
    } else if (result.type === 'bundle') {
      note('收集包交上去了');
      fx.push({ kind: 'float', x: 360, y: 360, text: '收集完成', t0: now, dur: 1000, color: CREAM });
      if (result.unlocked.length) sfx('unlock');
      else sfx('deliver');
    } else if (result.type === 'sell') {
      note(`${result.name} 出货 +${result.coins}`);
      sfx('coin');
      selected = -1;
    } else if (result.type === 'buy') {
      note(`体力 +${result.gain}`);
      sfx('coin');
    }
    persist();
  }

  function activate(id: string): void {
    if (id === 'shade' || id === 'reset-stay') {
      resetOpen = false;
      return;
    }
    if (id === 'energy') {
      apply(buyEnergy(config, state, Date.now()));
      return;
    }
    if (id === 'ship-top' || id === 'tab-ship') {
      tab = 'ship';
      sfx('ui');
      return;
    }
    if (id === 'tab-bundles') {
      tab = 'bundles';
      bundleOpen = true;
      sfx('ui');
      return;
    }
    if (id === 'tab-guests') {
      tab = 'guests';
      sfx('ui');
      return;
    }
    if (id === 'bundle-next') {
      state.bundleCursor += 1;
      persist();
      sfx('ui');
      return;
    }
    if (id === 'bundle-submit') {
      const bundle = activeBundle(config, state);
      if (bundle) apply(submitBundle(config, state, bundle.id));
      return;
    }
    if (id === 'mute') {
      state.muted = !state.muted;
      persist();
      if (!state.muted) sfx('ui');
      return;
    }
    if (id === 'reset') {
      resetOpen = true;
      sfx('ui');
      return;
    }
    if (id === 'reset-clear') {
      state = freshState(config, Date.now());
      selected = -1;
      resetOpen = false;
      tab = 'bundles';
      fx.length = 0;
      persist();
      note('农场回到第一天');
      return;
    }
    if (id === 'editor') {
      location.href = '/editor.html';
      return;
    }
    if (id === 'sell') {
      if (selected >= 0) apply(sell(config, state, selected), { shake: selected });
      else note('先点一件食材');
      return;
    }
    if (id.startsWith('card-')) apply(deliver(config, state, Number(id.slice(5))));
  }

  function loc(e: PointerEvent): { x: number; y: number } {
    const b = canvas.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * W, y: ((e.clientY - b.top) / b.height) * H };
  }

  function onDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    unlockAudio();
    const p = loc(e);
    const id = hitControl(controls(config, tab, resetOpen, bundleOpen, state.orders.length, Boolean(activeBundle(config, state))), p.x, p.y);
    if (id) {
      drag = { kind: 'ui', id, pointerId: e.pointerId };
      return;
    }
    if (resetOpen) return;
    const index = hitCell(config, p.x, p.y);
    if (index < 0) {
      selected = -1;
      return;
    }
    const cell: RuntimeCell = state.board[index] ?? null;
    if (!cell) {
      selected = -1;
      return;
    }
    if (cell.t === 'lock') {
      note(`${ruleLabel(cell.rule)}`);
      sfx('reject');
      return;
    }
    drag = { kind: 'cell', index, pointerId: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
  }

  function onMove(e: PointerEvent): void {
    const p = loc(e);
    const id = hitControl(controls(config, tab, resetOpen, bundleOpen, state.orders.length, Boolean(activeBundle(config, state))), p.x, p.y);
    canvas.style.cursor = id || hitCell(config, p.x, p.y) >= 0 ? 'pointer' : 'default';
    if (!drag || drag.pointerId !== e.pointerId || drag.kind !== 'cell') return;
    if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 12) drag.moved = true;
    drag.x = p.x;
    drag.y = p.y;
  }

  function onUp(e: PointerEvent): void {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const p = loc(e);
    const held = drag;
    drag = null;
    if (held.kind === 'ui') {
      const id = hitControl(controls(config, tab, resetOpen, bundleOpen, state.orders.length, Boolean(activeBundle(config, state))), p.x, p.y);
      if (id === held.id) activate(id);
      return;
    }
    if (!held.moved) {
      const cell = state.board[held.index];
      if (cell?.t === 'p') {
        selected = held.index;
        apply(produce(config, state, held.index, Date.now()), { shake: held.index });
        return;
      }
      if (selected >= 0 && selected !== held.index) {
        const from = selected;
        const result = drop(config, state, from, held.index);
        selected = result.type === 'merge' || result.type === 'move' ? -1 : held.index;
        apply(result, { shake: from });
        return;
      }
      selected = selected === held.index ? -1 : held.index;
      return;
    }
    const target = hitCell(config, p.x, p.y);
    if (target < 0) {
      fx.push({ kind: 'shake', index: held.index, t0: performance.now(), dur: 220 });
      return;
    }
    const result = drop(config, state, held.index, target);
    selected = -1;
    apply(result, { shake: held.index });
  }

  function resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function frame(): void {
    const nowMs = Date.now();
    const clock = performance.now();
    if (syncEnergy(config, state, nowMs)) persist();
    pruneFx(clock);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#3A2416';
    ctx.fillRect(0, 0, W, H);
    drawHud(ctx, config, state, nowMs);
    if (tab === 'bundles') drawRoom(ctx, clock);
    else {
      ctx.fillStyle = '#6A432C';
      ctx.fillRect(12, 74, 696, 146);
      drawLogo(ctx, 360, 92, 480);
      label(ctx, config.title, 360, 204, 24, CREAM, 'center');
    }
    if (tab === 'bundles' && bundleOpen) drawBundle(ctx, config, state);
    if (tab === 'guests') drawGuest(ctx, config, state);
    if (tab === 'ship') drawShip(ctx, config, state, selected);
    drawBoard(ctx, config, state, selected, drag, fx, clock);
    drawTabs(ctx, tab);
    drawFx(ctx, fx, clock);
    if (tip && clock < tipUntil) {
      woodPanel(ctx, 160, 588, 400, 40, '#F0D7A4');
      label(ctx, tip, 360, 608, 16, INK, 'center');
    }
    if (resetOpen) drawReset(ctx);
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.__GAME = {
    get state() {
      return state;
    },
    config,
    cellCenter(index: number) {
      return centerOf(cellRect(config, index));
    },
    findPair() {
      return findMergePair(config, state);
    },
    readyOrder() {
      return state.orders.findIndex((order) => orderReady(state, order));
    },
    producerIndex(id?: string) {
      return firstProducer(state, id);
    },
    bundleReady() {
      const bundle = activeBundle(config, state);
      return Boolean(bundle && bundleReady(state, bundle));
    },
    get tab() {
      return tab;
    },
    W,
    H,
  };

  requestAnimationFrame(frame);
  return { resize };
}

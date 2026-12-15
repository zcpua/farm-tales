import { blit } from './art';
import { play, unlockAudio } from './audio';
import {
  activeBundle,
  findMergePair,
  firstProducer,
  freshState,
  normalize,
  orderReady,
  ruleLabel,
  syncEnergy,
  bundleReady,
  type Action,
  type GameState,
  type RuntimeCell,
} from './game-core';
import { feedbackFor } from '../../shared/feedback';
import { pruneFx, type Fx } from '../../shared/fx';
import { centerOf, cellRect, hitCell, hitControl, H, W, type Align, type Tab } from '../../shared/layout';
import { releaseCell, RESET_NOTE, runControl, uiControls } from '../../shared/play';
import { paintFrame, type Painter } from '../../shared/render';
import { SAVE_KEY, type GameConfig } from './schema';
import { readStore, writeStore } from '../../shared/storage';

type Drag =
  | { kind: 'ui'; id: string; pointerId: number }
  | { kind: 'cell'; index: number; pointerId: number; x: number; y: number; sx: number; sy: number; moved: boolean };

function font(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.font = `${size}px "WenQuanYi Micro Hei", "Droid Sans Fallback", sans-serif`;
  ctx.textBaseline = 'middle';
}

const logo = new Image();
logo.src = '/merge-valley-logo.png';

function makePainter(ctx: CanvasRenderingContext2D): Painter {
  return {
    fill(x, y, w, h, color, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    },
    stroke(x, y, w, h, color, width) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    },
    poly(points, color, alpha = 1) {
      const first = points[0];
      if (!first) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i += 1) {
        const point = points[i];
        if (point) ctx.lineTo(point.x, point.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
    blit(name, x, y, scale, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      blit(ctx, name, x, y, scale);
      ctx.restore();
    },
    text(id, value, x, y, size, color, align: Align = 'left', alpha = 1, shadow = true) {
      void id;
      if (!value) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      font(ctx, size);
      ctx.textAlign = align;
      if (shadow) {
        ctx.fillStyle = 'rgba(60,32,16,0.35)';
        ctx.fillText(value, x + 1, y + 1);
      }
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
      ctx.restore();
    },
    image(name, x, y, w) {
      if (name !== 'logo' || !logo.complete || logo.naturalWidth === 0) return false;
      const h = Math.round((w * logo.naturalHeight) / logo.naturalWidth);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(logo, Math.round(x - w / 2), y, w, h);
      ctx.restore();
      return true;
    },
  };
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
  const painter = makePainter(ctx);
  let state = freshState(config, Date.now());
  if (!options.fresh) {
    try {
      const raw = readStore(SAVE_KEY);
      const parsed = raw ? normalize(config, JSON.parse(raw) as unknown, Date.now()) : null;
      if (parsed) state = parsed;
    } catch {
      state = freshState(config, Date.now());
    }
  }
  writeStore(SAVE_KEY, JSON.stringify(state));

  let tab: Tab = 'bundles';
  let selected = -1;
  let drag: Drag | null = null;
  let resetOpen = false;
  let bundleOpen = true;
  let tip = '';
  let tipUntil = 0;
  const fx: Fx[] = [];

  function persist(): void {
    writeStore(SAVE_KEY, JSON.stringify(state));
  }

  function note(text: string, ms = 1600): void {
    tip = text;
    tipUntil = performance.now() + ms;
  }

  function sfx(kind: Parameters<typeof play>[0]): void {
    play(kind, state.muted);
  }

  function apply(result: Action, shake = -1): void {
    const feedback = feedbackFor(config, result, performance.now(), shake);
    if (result.type === 'cancel') return;
    for (const item of feedback.fx) fx.push(item);
    if (feedback.note) note(feedback.note);
    if (feedback.sfx) sfx(feedback.sfx);
    if (feedback.clearSelection) selected = -1;
    if (result.type !== 'reject') persist();
  }

  function activate(id: string): void {
    const effect = runControl(config, state, id, selected, Date.now());
    if (effect.type === 'close-reset') {
      resetOpen = false;
      return;
    }
    if (effect.type === 'tab') {
      tab = effect.tab;
      if (effect.openBundle) bundleOpen = true;
      sfx('ui');
      return;
    }
    if (effect.type === 'cycle-bundle') {
      persist();
      sfx('ui');
      return;
    }
    if (effect.type === 'mute') {
      persist();
      if (!state.muted) sfx('ui');
      return;
    }
    if (effect.type === 'open-reset') {
      resetOpen = true;
      sfx('ui');
      return;
    }
    if (effect.type === 'restart') {
      state = freshState(config, Date.now());
      selected = -1;
      resetOpen = false;
      tab = 'bundles';
      fx.length = 0;
      persist();
      note(RESET_NOTE);
      return;
    }
    if (effect.type === 'editor') {
      location.href = '/editor.html';
      return;
    }
    if (effect.type === 'note') {
      note(effect.text);
      return;
    }
    if (effect.type === 'action') apply(effect.action, effect.shake ?? -1);
  }

  function loc(event: PointerEvent): { x: number; y: number } {
    const bounds = canvas.getBoundingClientRect();
    return { x: ((event.clientX - bounds.left) / bounds.width) * W, y: ((event.clientY - bounds.top) / bounds.height) * H };
  }

  function hits(x: number, y: number): string | null {
    return hitControl(uiControls(config, state, tab, resetOpen, bundleOpen), x, y);
  }

  function onDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    unlockAudio();
    const point = loc(event);
    const id = hits(point.x, point.y);
    if (id) {
      drag = { kind: 'ui', id, pointerId: event.pointerId };
      return;
    }
    if (resetOpen) return;
    const index = hitCell(config, point.x, point.y);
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
      note(ruleLabel(cell.rule));
      sfx('reject');
      return;
    }
    drag = { kind: 'cell', index, pointerId: event.pointerId, x: point.x, y: point.y, sx: point.x, sy: point.y, moved: false };
  }

  function onMove(event: PointerEvent): void {
    const point = loc(event);
    const id = hits(point.x, point.y);
    canvas.style.cursor = id || hitCell(config, point.x, point.y) >= 0 ? 'pointer' : 'default';
    if (!drag || drag.pointerId !== event.pointerId || drag.kind !== 'cell') return;
    if (Math.hypot(point.x - drag.sx, point.y - drag.sy) > 12) drag.moved = true;
    drag.x = point.x;
    drag.y = point.y;
  }

  function onUp(event: PointerEvent): void {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = loc(event);
    const held = drag;
    drag = null;
    if (held.kind === 'ui') {
      if (hits(point.x, point.y) === held.id) activate(held.id);
      return;
    }
    const outcome = releaseCell(config, state, held.index, held.moved, hitCell(config, point.x, point.y), selected, Date.now());
    if (outcome.kind === 'select') {
      selected = outcome.index;
      return;
    }
    if (outcome.kind === 'shake') {
      fx.push({ kind: 'shake', index: outcome.index, t0: performance.now(), dur: 220 });
      return;
    }
    selected = outcome.selected;
    apply(outcome.action, outcome.shake);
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
    const now = performance.now();
    if (syncEnergy(config, state, nowMs)) persist();
    pruneFx(fx, now);
    paintFrame(painter, {
      config,
      state,
      tab,
      selected,
      drag: drag?.kind === 'cell' ? { index: drag.index, x: drag.x, y: drag.y, moved: drag.moved } : null,
      fx,
      now,
      nowMs,
      tip,
      tipUntil,
      resetOpen,
      bundleOpen,
    });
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

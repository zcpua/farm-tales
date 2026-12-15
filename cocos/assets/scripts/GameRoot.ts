/**
 * Code-built portrait scene for Cocos Creator 3.8.
 * Open Main.scene and preview. Rules, layout, and pixels come from shared/,
 * copied into assets/scripts/shared by scripts/sync-cocos.mjs.
 * Touch follows the engine's UI event flow (bottom-left origin, converted into the 720×1280 design space).
 */
import {
  _decorator,
  Color,
  Component,
  EventTouch,
  Graphics,
  ImageAsset,
  Input,
  Label,
  Layers,
  Node,
  ResolutionPolicy,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
  Vec3,
  input,
  resources,
  view,
} from 'cc';
import { play, unlockAudio, type Sfx } from './shared/audio';
import { PAL, SPRITES } from './shared/art-data';
import { feedbackFor } from './shared/feedback';
import { pruneFx, type Fx } from './shared/fx';
import { farmTalesConfig } from './shared/farm-config';
import { freshState, normalize, ruleLabel, syncEnergy, type GameState } from './shared/game-core';
import { hitCell, hitControl, H, W, type Align, type Tab } from './shared/layout';
import { releaseCell, RESET_NOTE, runControl, uiControls } from './shared/play';
import { paintFrame, type Painter } from './shared/render';
import { SAVE_KEY } from './shared/schema';
import { readStore, writeStore } from './shared/storage';

const { ccclass } = _decorator;

type Drag =
  | { kind: 'ui'; id: string }
  | { kind: 'cell'; index: number; x: number; y: number; sx: number; sy: number; moved: boolean };

type Tag = { node: Node; label: Label };

const colors = new Map<string, Color>();

function clock(): number {
  const perf = (globalThis as { performance?: { now(): number } }).performance;
  return perf?.now() ?? Date.now();
}

function colorOf(input: string, alpha = 1): Color {
  const key = `${input}|${alpha}`;
  const cached = colors.get(key);
  if (cached) return cached;
  const color = new Color();
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(input);
  if (rgba) {
    color.r = Number(rgba[1]);
    color.g = Number(rgba[2]);
    color.b = Number(rgba[3]);
    color.a = Math.max(0, Math.min(255, Math.round(Number(rgba[4] ?? '1') * alpha * 255)));
  } else {
    color.fromHEX(input);
    color.a = Math.max(0, Math.min(255, Math.round(alpha * 255)));
  }
  colors.set(key, color);
  return color;
}

@ccclass('GameRoot')
export class GameRoot extends Component {
  private g!: Graphics;
  private readonly config = farmTalesConfig;
  private state!: GameState;
  private tab: Tab = 'bundles';
  private selected = -1;
  private drag: Drag | null = null;
  private resetOpen = false;
  private bundleOpen = true;
  private tip = '';
  private tipUntil = 0;
  private readonly fx: Fx[] = [];
  private readonly tags = new Map<string, Tag>();
  private readonly used = new Set<string>();
  private logoNode: Node | null = null;
  private logoFrame: SpriteFrame | null = null;
  private logoRatio = 1;
  private logoUsed = false;

  onLoad() {
    view.setDesignResolutionSize(W, H, ResolutionPolicy.FIXED_WIDTH);
    this.node.layer = Layers.Enum.UI_2D;
    const ui = this.getComponent(UITransform) ?? this.node.addComponent(UITransform);
    ui.setContentSize(W, H);
    ui.setAnchorPoint(0.5, 0.5);

    const paint = new Node('paint');
    paint.layer = Layers.Enum.UI_2D;
    const paintUi = paint.addComponent(UITransform);
    paintUi.setContentSize(W, H);
    paintUi.setAnchorPoint(0.5, 0.5);
    this.node.addChild(paint);
    this.g = paint.addComponent(Graphics);
    this.loadLogo();

    const now = Date.now();
    let loaded: GameState | null = null;
    try {
      const raw = readStore(SAVE_KEY);
      loaded = raw ? normalize(this.config, JSON.parse(raw) as unknown, now) : null;
    } catch {
      loaded = null;
    }
    this.state = loaded ?? freshState(this.config, now);
    this.persist();

    input.on(Input.EventType.TOUCH_START, this.onStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onMove, this);
    input.on(Input.EventType.TOUCH_END, this.onEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onEnd, this);
  }

  onDestroy() {
    input.off(Input.EventType.TOUCH_START, this.onStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onMove, this);
    input.off(Input.EventType.TOUCH_END, this.onEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onEnd, this);
  }

  update() {
    const nowMs = Date.now();
    if (syncEnergy(this.config, this.state, nowMs)) this.persist();
    const now = clock();
    pruneFx(this.fx, now);
    this.used.clear();
    this.logoUsed = false;
    this.g.clear();
    paintFrame(this.painter(), {
      config: this.config,
      state: this.state,
      tab: this.tab,
      selected: this.selected,
      drag: this.drag?.kind === 'cell'
        ? { index: this.drag.index, x: this.drag.x, y: this.drag.y, moved: this.drag.moved }
        : null,
      fx: this.fx,
      now,
      nowMs,
      tip: this.tip,
      tipUntil: this.tipUntil,
      resetOpen: this.resetOpen,
      bundleOpen: this.bundleOpen,
    });
    for (const [id, tag] of this.tags) {
      if (!this.used.has(id)) tag.node.active = false;
    }
    if (this.logoNode) this.logoNode.active = this.logoUsed;
  }

  /** Merge Valley sign from assets/resources (decoded from shared/art by scripts/decode-art.mjs). */
  private loadLogo() {
    const node = new Node('logo');
    node.layer = Layers.Enum.UI_2D;
    node.addComponent(UITransform);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    node.active = false;
    this.node.addChild(node);
    this.logoNode = node;
    resources.load('merge-valley-logo', ImageAsset, (err: Error | null, image: ImageAsset) => {
      if (err || !image || !this.logoNode) return;
      const texture = new Texture2D();
      texture.image = image;
      texture.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
      const frame = new SpriteFrame();
      frame.texture = texture;
      sprite.spriteFrame = frame;
      this.logoRatio = image.height / Math.max(1, image.width);
      this.logoFrame = frame;
    });
  }

  private paintImage(name: string, x: number, y: number, w: number): boolean {
    if (name !== 'logo' || !this.logoFrame || !this.logoNode) return false;
    const h = Math.round(w * this.logoRatio);
    const transform = this.logoNode.getComponent(UITransform);
    transform?.setAnchorPoint(0.5, 1);
    transform?.setContentSize(w, h);
    this.logoNode.setPosition(x - W / 2, H / 2 - y, 0);
    this.logoUsed = true;
    return true;
  }

  private painter(): Painter {
    return {
      fill: (x, y, w, h, color, alpha) => this.paintRect(x, y, w, h, color, alpha ?? 1),
      stroke: (x, y, w, h, color, width) => this.paintStroke(x, y, w, h, color, width),
      poly: (points, color, alpha) => this.paintPoly(points, color, alpha ?? 1),
      blit: (name, x, y, scale, alpha) => this.paintBlit(name, x, y, scale, alpha ?? 1),
      image: (name, x, y, w) => this.paintImage(name, x, y, w),
      text: (id, value, x, y, size, color, align, alpha, shadow) => {
        void shadow;
        this.paintText(id, value, x, y, size, color, align ?? 'left', alpha ?? 1);
      },
    };
  }

  private paintRect(x: number, y: number, w: number, h: number, color: string, alpha: number) {
    if (w <= 0 || h <= 0) return;
    this.g.fillColor = colorOf(color, alpha);
    this.g.rect(x - W / 2, H / 2 - (y + h), w, h);
    this.g.fill();
  }

  private paintStroke(x: number, y: number, w: number, h: number, color: string, width: number) {
    this.g.strokeColor = colorOf(color, 1);
    this.g.lineWidth = width;
    this.g.rect(x - W / 2, H / 2 - (y + h), w, h);
    this.g.stroke();
  }

  private paintPoly(points: { x: number; y: number }[], color: string, alpha: number) {
    const first = points[0];
    if (!first) return;
    this.g.fillColor = colorOf(color, alpha);
    this.g.moveTo(first.x - W / 2, H / 2 - first.y);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (!point) continue;
      this.g.lineTo(point.x - W / 2, H / 2 - point.y);
    }
    this.g.close();
    this.g.fill();
  }

  private paintBlit(name: string | null, x: number, y: number, scale: number, alpha: number) {
    if (!name) return;
    const rows = SPRITES[name];
    if (!rows) return;
    for (let py = 0; py < rows.length; py += 1) {
      const row = rows[py] ?? '';
      let run = 0;
      let runX = 0;
      let runColor = '';
      const flush = () => {
        if (run > 0 && runColor) this.paintRect(x + runX * scale, y + py * scale, run * scale, scale, runColor, alpha);
      };
      for (let px = 0; px < row.length; px += 1) {
        const color = PAL[row[px] ?? ''] ?? '';
        if (color === runColor) {
          run += 1;
          continue;
        }
        flush();
        runColor = color;
        runX = px;
        run = color ? 1 : 0;
      }
      flush();
    }
  }

  private paintText(id: string, value: string, x: number, y: number, size: number, color: string, align: Align, alpha: number) {
    if (!value) return;
    let tag = this.tags.get(id);
    if (!tag) {
      const node = new Node(id);
      node.layer = Layers.Enum.UI_2D;
      const transform = node.addComponent(UITransform);
      transform.setAnchorPoint(0.5, 0.5);
      const label = node.addComponent(Label);
      label.useSystemFont = true;
      label.enableWrapText = false;
      label.string = '';
      this.node.addChild(node);
      tag = { node, label };
      this.tags.set(id, tag);
    }
    const anchorX = align === 'center' ? 0.5 : align === 'right' ? 1 : 0;
    const transform = tag.node.getComponent(UITransform) ?? tag.node.addComponent(UITransform);
    transform.setAnchorPoint(anchorX, 0.5);
    transform.setContentSize(Math.max(640, value.length * size), size + 8);
    tag.label.fontSize = size;
    tag.label.lineHeight = size + 4;
    // Creator 3.8 has no top-level HorizontalAlign export; the enum lives on Label.
    tag.label.horizontalAlign = align === 'center'
      ? Label.HorizontalAlign.CENTER
      : align === 'right'
        ? Label.HorizontalAlign.RIGHT
        : Label.HorizontalAlign.LEFT;
    tag.label.enableWrapText = false;
    const tint = colorOf(color, alpha);
    tag.label.color = new Color(tint.r, tint.g, tint.b, tint.a);
    tag.label.string = value;
    tag.node.active = true;
    tag.node.setPosition(x - W / 2, H / 2 - y, 0);
    this.used.add(id);
  }

  private persist() {
    writeStore(SAVE_KEY, JSON.stringify(this.state));
  }

  private note(text: string, ms = 1600) {
    this.tip = text;
    this.tipUntil = clock() + ms;
  }

  private sfx(kind: Sfx) {
    play(kind, this.state.muted);
  }

  private apply(result: Parameters<typeof feedbackFor>[1], shake = -1) {
    const feedback = feedbackFor(this.config, result, clock(), shake);
    if (result.type === 'cancel') return;
    for (const item of feedback.fx) this.fx.push(item);
    if (feedback.note) this.note(feedback.note);
    if (feedback.sfx) this.sfx(feedback.sfx);
    if (feedback.clearSelection) this.selected = -1;
    if (result.type !== 'reject') this.persist();
  }

  private activate(id: string) {
    const effect = runControl(this.config, this.state, id, this.selected, Date.now());
    if (effect.type === 'close-reset') {
      this.resetOpen = false;
      return;
    }
    if (effect.type === 'tab') {
      this.tab = effect.tab;
      if (effect.openBundle) this.bundleOpen = true;
      this.sfx('ui');
      return;
    }
    if (effect.type === 'cycle-bundle') {
      this.persist();
      this.sfx('ui');
      return;
    }
    if (effect.type === 'mute') {
      this.persist();
      if (!this.state.muted) this.sfx('ui');
      return;
    }
    if (effect.type === 'open-reset') {
      this.resetOpen = true;
      this.sfx('ui');
      return;
    }
    if (effect.type === 'restart') {
      this.state = freshState(this.config, Date.now());
      this.selected = -1;
      this.resetOpen = false;
      this.tab = 'bundles';
      this.fx.length = 0;
      this.persist();
      this.note(RESET_NOTE);
      return;
    }
    if (effect.type === 'editor') {
      this.note('内容编辑器在网页版');
      this.sfx('ui');
      return;
    }
    if (effect.type === 'note') {
      this.note(effect.text);
      return;
    }
    if (effect.type === 'action') this.apply(effect.action, effect.shake ?? -1);
  }

  private locate(event: EventTouch) {
    const ui = event.getUILocation();
    const transform = this.getComponent(UITransform);
    if (!transform) return { x: 0, y: 0 };
    const local = transform.convertToNodeSpaceAR(new Vec3(ui.x, ui.y, 0));
    return { x: local.x + W / 2, y: H / 2 - local.y };
  }

  private hits(x: number, y: number) {
    return hitControl(uiControls(this.config, this.state, this.tab, this.resetOpen, this.bundleOpen), x, y);
  }

  private onStart(event: EventTouch) {
    unlockAudio();
    const point = this.locate(event);
    const id = this.hits(point.x, point.y);
    if (id) {
      this.drag = { kind: 'ui', id };
      return;
    }
    if (this.resetOpen) return;
    const index = hitCell(this.config, point.x, point.y);
    if (index < 0) {
      this.selected = -1;
      return;
    }
    const cell = this.state.board[index] ?? null;
    if (!cell) {
      this.selected = -1;
      return;
    }
    if (cell.t === 'lock') {
      this.note(ruleLabel(cell.rule));
      this.sfx('reject');
      return;
    }
    this.drag = { kind: 'cell', index, x: point.x, y: point.y, sx: point.x, sy: point.y, moved: false };
  }

  private onMove(event: EventTouch) {
    if (!this.drag || this.drag.kind !== 'cell') return;
    const point = this.locate(event);
    if (Math.hypot(point.x - this.drag.sx, point.y - this.drag.sy) > 12) this.drag.moved = true;
    this.drag.x = point.x;
    this.drag.y = point.y;
  }

  private onEnd(event: EventTouch) {
    if (!this.drag) return;
    const point = this.locate(event);
    const held = this.drag;
    this.drag = null;
    if (held.kind === 'ui') {
      if (this.hits(point.x, point.y) === held.id) this.activate(held.id);
      return;
    }
    const outcome = releaseCell(
      this.config,
      this.state,
      held.index,
      held.moved,
      hitCell(this.config, point.x, point.y),
      this.selected,
      Date.now(),
    );
    if (outcome.kind === 'select') {
      this.selected = outcome.index;
      return;
    }
    if (outcome.kind === 'shake') {
      this.fx.push({ kind: 'shake', index: outcome.index, t0: clock(), dur: 220 });
      return;
    }
    this.selected = outcome.selected;
    this.apply(outcome.action, outcome.shake);
  }
}

/**
 * Code-built portrait scene for Cocos Creator 3.8.
 * Open Main.scene and preview. The same rules as the browser demo live in GameCore.ts.
 * Touch follows the engine's UI event flow (bottom-left origin, converted into the 720×1280 design space).
 */
import {
  _decorator,
  Color,
  Component,
  EventTouch,
  Graphics,
  HorizontalAlign,
  Input,
  Label,
  Layers,
  Node,
  ResolutionPolicy,
  UITransform,
  Vec3,
  input,
  view,
} from 'cc';
import { PAL, SPRITES } from './Art';
import {
  BUY_COST,
  CHAINS,
  CHAIN_IDS,
  COLS,
  CUSTOMERS,
  ENERGY_MAX,
  MAX_LV,
  REASON,
  ROWS,
  SAVE_KEY,
  buyEnergy,
  deliver,
  drop,
  itemName,
  itemSprite,
  normalize,
  orderReady,
  produce,
  regenLeftMs,
  freshState as makeState,
  syncEnergy,
} from './GameCore';

const { ccclass } = _decorator;

const W = 720;
const H = 1280;
const CELL = 90;
const GAP = 5;
const PAD = 12;
const BOARD_W = PAD * 2 + COLS * CELL + (COLS - 1) * GAP;
const BOARD_H = PAD * 2 + ROWS * CELL + (ROWS - 1) * GAP;
const BOARD_X = Math.round((W - BOARD_W) / 2);
const BOARD_Y = 348;
const ORDERS = { x: 16, y: 148, w: 688, h: 184 };
const CARD_W = Math.floor((ORDERS.w - 20) / 3);

const colors = new Map<string, Color>();

function paint(hex: string): Color {
  let color = colors.get(hex);
  if (!color) {
    color = new Color();
    color.fromHEX(hex);
    colors.set(hex, color);
  }
  return color;
}

function fillRect(g: Graphics, x: number, y: number, w: number, h: number, hex: string) {
  g.fillColor = paint(hex);
  g.rect(x - W / 2, H / 2 - (y + h), w, h);
  g.fill();
}

function strokeRect(g: Graphics, x: number, y: number, w: number, h: number, hex: string, width: number) {
  g.strokeColor = paint(hex);
  g.lineWidth = width;
  g.rect(x - W / 2 + width, H / 2 - (y + h) + width, w - width * 2, h - width * 2);
  g.stroke();
}

function blit(g: Graphics, name: string, x: number, y: number, scale: number) {
  const rows = SPRITES[name];
  if (!rows) return;
  for (let py = 0; py < rows.length; py += 1) {
    const row = rows[py];
    let run = 0;
    let runX = 0;
    let runColor = '';
    const flush = () => {
      if (run > 0 && runColor) fillRect(g, x + runX * scale, y + py * scale, run * scale, scale, runColor);
    };
    for (let px = 0; px < row.length; px += 1) {
      const color = PAL[row[px]] || '';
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

type Tag = { node: Node; label: Label };

@ccclass('GameRoot')
export class GameRoot extends Component {
  private g!: Graphics;
  private state: any;
  private selected = -1;
  private drag: { index: number; x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
  private modal: 'book' | 'reset' | null = null;
  private tip: { text: string; until: number } | null = null;
  private tags = new Map<string, Tag>();
  private float: { text: string; x: number; y: number; until: number } | null = null;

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
    this.node.addChild(paint);
    this.g = paint.addComponent(Graphics);

    const now = Date.now();
    let loaded: any = null;
    try {
      const raw = readSave();
      loaded = raw ? normalize(JSON.parse(raw), now) : null;
    } catch {
      loaded = null;
    }
    if (!loaded) {
      this.state = makeState(now);
      this.tip = { text: '点最底下的麦田、果丛、鸡窝', until: performance.now() + 4200 };
      writeSave(JSON.stringify(this.state));
    } else {
      this.state = loaded;
    }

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

  private tag(id: string, size: number, hex: string, align: 'left' | 'center') {
    const node = new Node(id);
    node.layer = Layers.Enum.UI_2D;
    const transform = node.addComponent(UITransform);
    transform.setAnchorPoint(align === 'center' ? 0.5 : 0, 0.5);
    const label = node.addComponent(Label);
    label.useSystemFont = true;
    label.fontSize = size;
    label.lineHeight = size + 4;
    label.color = paint(hex);
    label.horizontalAlign = align === 'center' ? HorizontalAlign.CENTER : HorizontalAlign.LEFT;
    label.string = '';
    this.node.addChild(node);
    const tag = { node, label };
    this.tags.set(id, tag);
    return tag;
  }

  private place(id: string, x: number, y: number, text?: string, active = true) {
    const tag = this.tags.get(id);
    if (!tag) return;
    tag.node.active = active;
    tag.node.setPosition(x - W / 2, H / 2 - y, 0);
    if (text != null) tag.label.string = text;
  }

  private ensureTags() {
    if (this.tags.size) return;
    const ink = '#2A1D14';
    this.tag('coins', 28, ink, 'left');
    this.tag('title', 26, ink, 'center');
    this.tag('energy', 22, ink, 'left');
    this.tag('regen', 14, '#6B4224', 'left');
    this.tag('buy', 16, ink, 'center');
    this.tag('hint', 15, ink, 'center');
    this.tag('bookBtn', 16, ink, 'center');
    this.tag('muteBtn', 16, ink, 'center');
    this.tag('resetBtn', 16, ink, 'center');
    this.tag('float', 22, '#FFF6D8', 'center');
    for (let i = 0; i < 3; i += 1) {
      this.tag(`n${i}`, 18, ink, 'left');
      this.tag(`l${i}`, 13, '#6B4224', 'left');
      this.tag(`in${i}`, 15, ink, 'left');
      this.tag(`ic${i}`, 13, '#3E6B30', 'left');
      this.tag(`rw${i}`, 16, ink, 'left');
      this.tag(`bt${i}`, 16, '#F7F1E4', 'center');
    }
    this.tag('bookTitle', 28, ink, 'left');
    this.tag('bookClose', 16, ink, 'center');
    CHAIN_IDS.forEach((chain, row) => {
      this.tag(`ct${row}`, 20, ink, 'left');
      this.tag(`cb${row}`, 14, '#6B4224', 'left');
      for (let i = 0; i < 5; i += 1) {
        this.tag(`ci${row}${i}`, 14, ink, 'center');
        this.tag(`cs${row}${i}`, 14, '#3E6B30', 'center');
      }
    });
    this.tag('resetTitle', 28, ink, 'center');
    this.tag('resetBody', 16, '#6B4224', 'center');
    this.tag('resetStay', 16, ink, 'center');
    this.tag('resetClear', 16, '#F7F1E4', 'center');
  }

  update() {
    const nowMs = Date.now();
    if (syncEnergy(this.state, nowMs)) writeSave(JSON.stringify(this.state));
    this.draw(performance.now(), nowMs);
  }

  private draw(clock: number, nowMs: number) {
    this.ensureTags();
    const g = this.g;
    g.clear();
    fillRect(g, 0, 0, W, 460, '#8EC8E8');
    fillRect(g, 0, 200, W, 260, '#E7A56A');
    fillRect(g, 0, 280, W, H, '#6E9A42');
    fillRect(g, 214, 78, 292, 18, '#C44B3C');
    fillRect(g, 230, 96, 260, 12, '#A33A30');
    fillRect(g, 246, 118, 230, 78, '#F0D7B0');
    fillRect(g, 330, 150, 40, 46, '#8A4E22');

    for (let i = 0; i < 3; i += 1) this.drawCard(i);
    this.drawBoard(clock);
    fillRect(g, 16, 1228, 688, 44, '#E6C98A');
    fillRect(g, 0, 1218, W, 62, '#C4A15A');
    fillRect(g, 16, 1228, 688, 44, '#E6C98A');

    this.drawBadges();
    if (this.modal === 'book') this.drawBook();
    if (this.modal === 'reset') this.drawReset();
    this.syncText(nowMs);
  }

  private drawBadges() {
    const g = this.g;
    panel(g, 12, 12, 176, 68, '#F7F1E4');
    blit(g, 'coin', 22, 26, 2);
    panel(g, 250, 14, 220, 56, '#E6C98A');
    blit(g, 'house', 262, 22, 2);
    panel(g, 484, 12, 224, 78, '#F7F1E4');
    blit(g, 'bolt', 494, 22, 2);
    const hot = this.state.coins >= BUY_COST && this.state.energy < ENERGY_MAX;
    panel(g, 640, 22, 56, 36, hot ? '#7DB14A' : '#E6C98A');
  }

  private drawCard(index: number) {
    const order = this.state.orders[index];
    const x = ORDERS.x + index * (CARD_W + 10);
    const y = ORDERS.y;
    const ready = orderReady(this.state, order);
    panel(this.g, x, y, CARD_W, ORDERS.h, ready ? '#FFF6D8' : '#F7F1E4');
    blit(this.g, order.customer, x + 10, y + 12, 3);
    const want = order.wants[0];
    blit(this.g, itemSprite({ t: 'i', c: want.c, lv: want.lv }) || 'wheat1', x + 12, y + 78, 2);
    blit(this.g, 'coin', x + CARD_W - 78, y + 82, 2);
    panel(this.g, x + 10, y + ORDERS.h - 42, CARD_W - 20, 30, ready ? '#7DB14A' : '#C4A574');
  }

  private drawBoard(clock: number) {
    const g = this.g;
    fillRect(g, BOARD_X - 10, BOARD_Y - 10, BOARD_W + 20, BOARD_H + 20, '#5C3A28');
    fillRect(g, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, '#6B4224');
    for (let i = 0; i < COLS * ROWS; i += 1) {
      const rect = cellRect(i);
      const cell = this.state.board[i];
      const alt = ((i % COLS) + Math.floor(i / COLS)) % 2 === 0;
      const base = cell && cell.t === 'p' ? (alt ? '#E7F2C9' : '#D5E6B4') : alt ? '#F0D7B0' : '#E4C496';
      fillRect(g, rect.x, rect.y, rect.w, rect.h, base);
      if (this.selected === i) strokeRect(g, rect.x, rect.y, rect.w, rect.h, '#F6C445', 4);
      if (!cell) continue;
      const hidden = this.drag && this.drag.index === i && this.drag.moved;
      if (hidden) continue;
      const sprite = itemSprite(cell);
      if (sprite) blit(g, sprite, rect.x + (rect.w - 64) / 2, rect.y + 6, 4);
      if (cell.t === 'i') {
        const total = 5 * 7 + 4 * 2;
        let px = rect.x + (rect.w - total) / 2;
        const py = rect.y + rect.h - 12;
        for (let lv = 1; lv <= 5; lv += 1) {
          const hex = lv <= cell.lv ? (cell.lv === MAX_LV ? '#C44B3C' : '#F6C445') : '#8A6240';
          fillRect(g, px, py, 7, 7, hex);
          px += 9;
        }
      }
    }
    if (this.drag?.moved) {
      const cell = this.state.board[this.drag.index];
      const sprite = cell ? itemSprite(cell) : null;
      if (sprite) blit(g, sprite, this.drag.x - 32, this.drag.y - 48, 4);
    }
    if (this.float && clock < this.float.until) {
      /* label is placed in syncText */
    }
  }

  private drawBook() {
    const g = this.g;
    fillRect(g, 0, 0, W, H, '#24160F');
    panel(g, 40, 168, 640, 960, '#F7F1E4');
    panel(g, 572, 184, 92, 40, '#E6C98A');
    CHAIN_IDS.forEach((chain, row) => {
      const y = 168 + 88 + row * 280;
      panel(g, 60, y, 600, 264, '#FFF6D8');
      const sprite = itemSprite({ t: 'p', c: chain });
      if (sprite) blit(g, sprite, 68, y + 18, 2);
      CHAINS[chain].items.forEach((_, i) => {
        const x = 80 + i * 116;
        const icon = itemSprite({ t: 'i', c: chain, lv: i + 1 });
        if (icon) blit(g, icon, x + 18, y + 86, 3);
      });
    });
  }

  private drawReset() {
    fillRect(this.g, 0, 0, W, H, '#24160F');
    panel(this.g, 100, 470, 520, 250, '#F7F1E4');
    panel(this.g, 150, 640, 180, 56, '#E6C98A');
    panel(this.g, 390, 640, 180, 56, '#7DB14A');
  }

  private syncText(nowMs: number) {
    const book = this.modal === 'book';
    const reset = this.modal === 'reset';
    const play = !book && !reset;
    this.place('coins', 64, 46, String(this.state.coins), play);
    this.place('title', 360, 42, '田园小馆', play);
    this.place('energy', 534, 36, `${this.state.energy}/${ENERGY_MAX}`, play);
    const left = Math.ceil(regenLeftMs(this.state, nowMs) / 1000);
    this.place('regen', 534, 64, this.state.energy >= ENERGY_MAX ? '体力已满' : `${left}秒 +1`, play);
    this.place('buy', 668, 40, '买', play);
    let hint = '拖动或点选，两个相同的就合成';
    if (this.tip && performance.now() < this.tip.until) hint = this.tip.text;
    else if (this.selected >= 0) {
      const cell = this.state.board[this.selected];
      if (cell?.t === 'p') hint = `点${CHAINS[cell.c].producer}，消耗 1 体力`;
      else if (cell?.t === 'i') hint = `${itemName(cell.c, cell.lv)} · ${cell.lv}级`;
    }
    this.place('hint', 400, 1250, hint, play);
    this.place('bookBtn', 78, 1251, '图鉴', play);
    this.place('muteBtn', 198, 1251, '音效', play);
    this.place('resetBtn', 642, 1251, '重开', play);

    for (let i = 0; i < 3; i += 1) {
      const order = this.state.orders[i];
      const x = ORDERS.x + i * (CARD_W + 10);
      const cust = CUSTOMERS[order.customer];
      const want = order.wants[0];
      const have = this.state.board.filter((cell) => cell && cell.t === 'i' && cell.c === want.c && cell.lv === want.lv).length;
      const ready = have >= want.n;
      this.place(`n${i}`, x + 66, ORDERS.y + 28, cust.name, play);
      this.place(`l${i}`, x + 66, ORDERS.y + 52, cust.line, play);
      this.place(`in${i}`, x + 52, ORDERS.y + 90, `${itemName(want.c, want.lv)}${want.n > 1 ? ` ×${want.n}` : ''}`, play);
      const count = this.tags.get(`ic${i}`);
      if (count) count.label.color = paint(ready ? '#3E6B30' : '#8E2430');
      this.place(`ic${i}`, x + 52, ORDERS.y + 112, `${have}/${want.n}`, play);
      this.place(`rw${i}`, x + CARD_W - 40, ORDERS.y + 98, String(order.reward), play);
      const btn = this.tags.get(`bt${i}`);
      if (btn) btn.label.color = paint(ready ? '#F7F1E4' : '#2A1D14');
      this.place(`bt${i}`, x + CARD_W / 2, ORDERS.y + ORDERS.h - 27, ready ? '上菜' : '还差', play);
    }

    const showFloat = play && this.float && performance.now() < this.float.until;
    this.place('float', this.float?.x ?? 0, this.float?.y ?? 0, this.float?.text ?? '', Boolean(showFloat));

    this.place('bookTitle', 68, 204, '食材图鉴', book);
    this.place('bookClose', 618, 204, '关掉', book);
    CHAIN_IDS.forEach((chain, row) => {
      const y = 168 + 88 + row * 280;
      this.place(`ct${row}`, 112, y + 30, `${CHAINS[chain].title} · ${CHAINS[chain].producer}`, book);
      this.place(`cb${row}`, 112, y + 54, CHAINS[chain].blurb, book);
      CHAINS[chain].items.forEach((name, i) => {
        const x = 80 + i * 116 + 42;
        this.place(`ci${row}${i}`, x, y + 176, name.length > 4 ? name.slice(0, 4) : name, book);
        const made = this.state.progress[chain] >= i + 1;
        const status = this.tags.get(`cs${row}${i}`);
        if (status) status.label.color = paint(made ? '#3E6B30' : '#8A6240');
        this.place(`cs${row}${i}`, x, y + 200, made ? '做过' : '未做', book);
      });
    });

    this.place('resetTitle', 360, 520, '重新开张？', reset);
    this.place('resetBody', 360, 570, '灶台、金币和订单会回到第一天。', reset);
    this.place('resetStay', 240, 668, '留下', reset);
    this.place('resetClear', 480, 668, '清空', reset);
  }

  private say(text: string) {
    this.tip = { text, until: performance.now() + 1700 };
  }

  private persist() {
    writeSave(JSON.stringify(this.state));
  }

  private apply(result: { type: string; reason?: string; to?: number; at?: number; chain?: string; lv?: number; reward?: number; customer?: string; index?: number; gain?: number }, shake = -1) {
    if (!result || result.type === 'cancel') return;
    if (result.type === 'reject') {
      this.say(REASON[result.reason || ''] || '先等等');
      return;
    }
    if (result.type === 'merge' && result.to != null && result.chain && result.lv) {
      const rect = cellRect(result.to);
      this.float = { text: itemName(result.chain, result.lv), x: rect.x + rect.w / 2, y: rect.y - 16, until: performance.now() + 1100 };
    } else if (result.type === 'deliver' && result.customer && result.reward != null && result.index != null) {
      const x = ORDERS.x + result.index * (CARD_W + 10) + CARD_W / 2;
      this.float = { text: `+${result.reward}`, x, y: ORDERS.y + 70, until: performance.now() + 1100 };
      this.say(`${CUSTOMERS[result.customer].name}很满意`);
    } else if (result.type === 'buy') {
      this.say(`体力 +${result.gain}`);
    }
    if (shake >= 0 && result.type === 'reject') {
      /* shake is visual-only in the web build; the hint carries it here */
    }
    this.persist();
  }

  private locate(event: EventTouch) {
    const ui = event.getUILocation();
    const local = this.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(ui.x, ui.y, 0));
    return { x: local.x + W / 2, y: H / 2 - local.y };
  }

  private onStart(event: EventTouch) {
    const p = this.locate(event);
    const id = hitControl(p.x, p.y, this.modal);
    if (id) {
      this.drag = { index: -1, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
      (this.drag as DragUi).ui = id;
      return;
    }
    if (this.modal) return;
    const index = hitCell(p.x, p.y);
    if (index < 0 || !this.state.board[index]) {
      this.selected = -1;
      return;
    }
    this.drag = { index, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
  }

  private onMove(event: EventTouch) {
    if (!this.drag || this.drag.index < 0) return;
    const p = this.locate(event);
    if (Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 12) this.drag.moved = true;
    this.drag.x = p.x;
    this.drag.y = p.y;
  }

  private onEnd(event: EventTouch) {
    if (!this.drag) return;
    const p = this.locate(event);
    const drag = this.drag;
    this.drag = null;
    const ui = (drag as DragUi).ui;
    if (ui) {
      if (hitControl(p.x, p.y, this.modal) === ui) this.activate(ui);
      return;
    }
    if (!drag.moved) {
      const cell = this.state.board[drag.index];
      if (cell?.t === 'p') {
        this.selected = drag.index;
        this.apply(produce(this.state, drag.index, Date.now()));
        return;
      }
      if (this.selected >= 0 && this.selected !== drag.index) {
        const from = this.selected;
        const result = drop(this.state, from, drag.index);
        this.selected = result.type === 'merge' || result.type === 'move' ? -1 : drag.index;
        this.apply(result);
        return;
      }
      this.selected = this.selected === drag.index ? -1 : drag.index;
      return;
    }
    const target = hitCell(p.x, p.y);
    if (target < 0) return;
    const result = drop(this.state, drag.index, target);
    this.selected = -1;
    this.apply(result);
  }

  private activate(id: string) {
    if (id === 'shade') {
      if (this.modal === 'book') this.modal = null;
      return;
    }
    if (id === 'book') {
      this.modal = 'book';
      return;
    }
    if (id === 'mute') {
      this.say('音效在网页试玩里');
      return;
    }
    if (id === 'book-close') {
      this.modal = null;
      return;
    }
    if (id === 'reset') {
      this.modal = 'reset';
      return;
    }
    if (id === 'reset-stay') {
      this.modal = null;
      return;
    }
    if (id === 'reset-clear') {
      this.state = makeState(Date.now());
      this.selected = -1;
      this.modal = null;
      this.persist();
      this.say('灶台收拾好了');
      return;
    }
    if (id === 'buy') {
      this.apply(buyEnergy(this.state, Date.now()));
      return;
    }
    if (id.startsWith('card-')) this.apply(deliver(this.state, Number(id.slice(5))));
  }
}

type DragUi = { index: number; x: number; y: number; sx: number; sy: number; moved: boolean; ui?: string };

function cellRect(index: number) {
  const c = index % COLS;
  const r = Math.floor(index / COLS);
  return {
    x: BOARD_X + PAD + c * (CELL + GAP),
    y: BOARD_Y + PAD + r * (CELL + GAP),
    w: CELL,
    h: CELL,
  };
}

function hitCell(x: number, y: number) {
  for (let i = 0; i < COLS * ROWS; i += 1) {
    const r = cellRect(i);
    if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return i;
  }
  return -1;
}

function inside(x: number, y: number, r: { x: number; y: number; w: number; h: number }) {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}

function hitControl(x: number, y: number, modal: 'book' | 'reset' | null) {
  if (modal === 'book') {
    if (inside(x, y, { x: 572, y: 184, w: 92, h: 40 })) return 'book-close';
    if (inside(x, y, { x: 40, y: 168, w: 640, h: 960 })) return 'book-panel';
    return 'shade';
  }
  if (modal === 'reset') {
    if (inside(x, y, { x: 150, y: 640, w: 180, h: 56 })) return 'reset-stay';
    if (inside(x, y, { x: 390, y: 640, w: 180, h: 56 })) return 'reset-clear';
    return 'shade';
  }
  if (inside(x, y, { x: 640, y: 22, w: 56, h: 36 })) return 'buy';
  if (inside(x, y, { x: 24, y: 1234, w: 108, h: 34 })) return 'book';
  if (inside(x, y, { x: 144, y: 1234, w: 108, h: 34 })) return 'mute';
  if (inside(x, y, { x: 588, y: 1234, w: 108, h: 34 })) return 'reset';
  for (let i = 0; i < 3; i += 1) {
    const r = { x: ORDERS.x + i * (CARD_W + 10), y: ORDERS.y, w: CARD_W, h: ORDERS.h };
    if (inside(x, y, r)) return `card-${i}`;
  }
  return null;
}

function panel(g: Graphics, x: number, y: number, w: number, h: number, fill: string) {
  fillRect(g, x, y, w, h, '#5C3A28');
  fillRect(g, x + 4, y + 4, w - 8, h - 8, fill);
}

function storage() {
  const wx = (globalThis as { wx?: { getStorageSync?: (k: string) => unknown; setStorageSync?: (k: string, v: string) => void } }).wx;
  if (wx?.getStorageSync && wx.setStorageSync) {
    return {
      get: (key: string) => {
        try {
          const value = wx.getStorageSync!(key);
          return typeof value === 'string' ? value : '';
        } catch {
          return '';
        }
      },
      set: (key: string, value: string) => {
        try {
          wx.setStorageSync!(key, value);
        } catch {
          /* the mini game may reject oversized writes */
        }
      },
    };
  }
  return {
    get: (key: string) => {
      try {
        return localStorage.getItem(key) || '';
      } catch {
        return '';
      }
    },
    set: (key: string, value: string) => {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* private mode */
      }
    },
  };
}

function readSave() {
  return storage().get(SAVE_KEY);
}

function writeSave(value: string) {
  storage().set(SAVE_KEY, value);
}

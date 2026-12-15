/** Pure merge-2 rules. No rendering, no engine types. */

export const COLS = 7;
export const ROWS = 9;
export const MAX_LV = 5;
export const ENERGY_MAX = 60;
export const REGEN_MS = 15000;
export const BUY_COST = 15;
export const BUY_GAIN = 8;
export const SAVE_KEY = 'tianyuan-xiaoguan-v1';

export const CHAIN_IDS = ['wheat', 'berry', 'egg'] as const;
export type ChainId = (typeof CHAIN_IDS)[number];

export const CHAINS: Record<ChainId, { title: string; producer: string; blurb: string; items: string[] }> = {
  wheat: {
    title: '麦香',
    producer: '麦田',
    blurb: '麦田会吐出小麦',
    items: ['小麦', '面粉', '面团', '乡村面包', '面包篮'],
  },
  berry: {
    title: '果饮',
    producer: '果丛',
    blurb: '果丛会结出红浆果',
    items: ['红浆果', '鲜榨果汁', '果酱', '花果茶', '庆典果酒'],
  },
  egg: {
    title: '灶火',
    producer: '鸡窝',
    blurb: '鸡窝会下出鲜鸡蛋',
    items: ['鲜鸡蛋', '煎蛋', '厚蛋饼', '田园披萨', '丰收拼盘'],
  },
};

export const CUSTOMERS = {
  cuiyi: { name: '翠姨', line: '来点刚出炉的' },
  laozhou: { name: '老周', line: '带一份路上吃' },
  xiaoman: { name: '小满', line: '今天想吃热的' },
  shijiang: { name: '石匠', line: '干完活来垫垫' },
  youchai: { name: '邮差', line: '送信前先垫一口' },
  ahua: { name: '阿花', line: '闻着味就来了' },
} as const;

export type CustomerId = keyof typeof CUSTOMERS;
export const CUSTOMER_IDS = Object.keys(CUSTOMERS) as CustomerId[];

export type ItemCell = { t: 'i'; c: ChainId; lv: number };
export type ProducerCell = { t: 'p'; c: ChainId };
export type Cell = ItemCell | ProducerCell;
export type Want = { c: ChainId; lv: number; n: number };
export type Order = { id: number; customer: CustomerId; wants: Want[]; reward: number };
export type Progress = Record<ChainId, number>;

export type GameState = {
  v: 1;
  coins: number;
  energy: number;
  energyAt: number;
  muted: boolean;
  board: (Cell | null)[];
  progress: Progress;
  seq: number;
  orders: Order[];
};

export type Reason =
  | 'max'
  | 'mismatch'
  | 'energy'
  | 'full'
  | 'coins'
  | 'energyFull'
  | 'order'
  | 'not-producer';

export type Action =
  | { type: 'reject'; reason: Reason }
  | { type: 'cancel' }
  | { type: 'spawn'; at: number; from: number; chain: ChainId; lv: number }
  | { type: 'move'; from: number; to: number }
  | { type: 'merge'; from: number; to: number; chain: ChainId; lv: number }
  | { type: 'deliver'; index: number; reward: number; customer: CustomerId; taken: number[] }
  | { type: 'buy'; gain: number };

const SPRITE_OF: Record<ChainId, string[]> = {
  wheat: ['wheat1', 'wheat2', 'wheat3', 'wheat4', 'wheat5'],
  berry: ['berry1', 'berry2', 'berry3', 'berry4', 'berry5'],
  egg: ['egg1', 'egg2', 'egg3', 'egg4', 'egg5'],
};

const PRODUCER_SPRITE: Record<ChainId, string> = {
  wheat: 'prodWheat',
  berry: 'prodBerry',
  egg: 'prodEgg',
};

export function isChainId(value: string): value is ChainId {
  return (CHAIN_IDS as readonly string[]).includes(value);
}

export function isCustomerId(value: string): value is CustomerId {
  return (CUSTOMER_IDS as readonly string[]).includes(value);
}

export function itemName(chain: ChainId, level: number): string {
  return CHAINS[chain].items[level - 1] ?? '';
}

export function itemSprite(cell: Cell | null): string | null {
  if (!cell) return null;
  if (cell.t === 'p') return PRODUCER_SPRITE[cell.c];
  return SPRITE_OF[cell.c][cell.lv - 1] ?? null;
}

export function customerSprite(id: CustomerId): string {
  return id;
}

function item(chain: ChainId, level: number): ItemCell {
  return { t: 'i', c: chain, lv: level };
}

function producer(chain: ChainId): ProducerCell {
  return { t: 'p', c: chain };
}

function put(board: (Cell | null)[], col: number, row: number, cell: Cell): void {
  board[row * COLS + col] = cell;
}

export function emptyBoard(): (Cell | null)[] {
  return Array.from({ length: COLS * ROWS }, () => null);
}

export function freshState(now: number): GameState {
  const board = emptyBoard();
  put(board, 0, 8, producer('wheat'));
  put(board, 2, 8, producer('berry'));
  put(board, 4, 8, producer('egg'));

  put(board, 0, 1, item('wheat', 1));
  put(board, 1, 1, item('wheat', 1));
  put(board, 3, 1, item('berry', 1));
  put(board, 4, 1, item('berry', 1));
  put(board, 5, 1, item('egg', 1));
  put(board, 6, 1, item('egg', 1));

  put(board, 0, 2, item('wheat', 1));
  put(board, 1, 2, item('wheat', 1));
  put(board, 6, 2, item('berry', 1));
  put(board, 4, 3, item('berry', 1));
  put(board, 5, 3, item('berry', 1));
  put(board, 2, 4, item('egg', 1));
  put(board, 3, 4, item('egg', 1));
  put(board, 5, 5, item('wheat', 1));
  put(board, 1, 6, item('egg', 1));

  put(board, 2, 5, item('wheat', 2));
  put(board, 5, 6, item('berry', 2));
  put(board, 3, 6, item('egg', 2));

  return {
    v: 1,
    coins: 36,
    energy: 40,
    energyAt: now,
    muted: false,
    board,
    progress: { wheat: 2, berry: 2, egg: 2 },
    seq: 4,
    orders: [
      { id: 1, customer: 'cuiyi', wants: [{ c: 'wheat', lv: 2, n: 1 }], reward: 18 },
      { id: 2, customer: 'laozhou', wants: [{ c: 'berry', lv: 2, n: 1 }], reward: 18 },
      { id: 3, customer: 'xiaoman', wants: [{ c: 'wheat', lv: 3, n: 1 }], reward: 32 },
    ],
  };
}

function validCell(cell: unknown): cell is Cell | null {
  if (cell == null) return true;
  if (typeof cell !== 'object') return false;
  const value = cell as { t?: string; c?: string; lv?: number };
  if (value.t === 'p') return typeof value.c === 'string' && isChainId(value.c);
  if (value.t === 'i') {
    return typeof value.c === 'string' && isChainId(value.c) && (value.lv ?? 0) >= 1 && (value.lv ?? 0) <= MAX_LV;
  }
  return false;
}

type RawWant = { c?: string; lv?: number; n?: number };
type RawOrder = { id?: number; customer?: string; wants?: RawWant[]; reward?: number };
type RawState = {
  v?: number;
  coins?: number;
  energy?: number;
  energyAt?: number;
  muted?: boolean;
  board?: unknown[];
  progress?: Partial<Record<ChainId, number>>;
  seq?: number;
  orders?: RawOrder[];
};

export function normalize(raw: unknown, now: number): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as RawState;
  if (data.v !== 1) return null;
  if (!Array.isArray(data.board) || data.board.length !== COLS * ROWS) return null;
  if (!data.board.every(validCell)) return null;
  if (!Array.isArray(data.orders) || data.orders.length < 1) return null;
  const progress: Progress = { wheat: 1, berry: 1, egg: 1, ...(data.progress ?? {}) };
  for (const id of CHAIN_IDS) {
    progress[id] = Math.max(1, Math.min(MAX_LV, progress[id] | 0));
  }
  const state: GameState = {
    v: 1,
    coins: Math.max(0, data.coins ?? 0),
    energy: Math.max(0, Math.min(ENERGY_MAX, data.energy ?? 0)),
    energyAt: Number.isFinite(data.energyAt) ? (data.energyAt as number) : now,
    muted: Boolean(data.muted),
    board: data.board.map((cell) => (cell ? { ...(cell as Cell) } : null)),
    progress,
    seq: Math.max(1, data.seq ?? 1),
    orders: data.orders.slice(0, 3).map((order) => ({
      id: order.id ?? 0,
      customer: order.customer && isCustomerId(order.customer) ? order.customer : 'cuiyi',
      wants: (order.wants ?? []).slice(0, 2).map((w) => ({
        c: w.c && isChainId(w.c) ? w.c : 'wheat',
        lv: Math.max(1, Math.min(4, w.lv ?? 1)),
        n: Math.max(1, Math.min(3, w.n ?? 1)),
      })),
      reward: Math.max(1, order.reward ?? 1),
    })),
  };
  while (state.orders.length < 3) state.orders.push(rollOrder(state));
  syncEnergy(state, now);
  return state;
}

export function syncEnergy(state: GameState, now: number): number {
  if (state.energy >= ENERGY_MAX) {
    state.energyAt = now;
    return 0;
  }
  const elapsed = Math.max(0, now - state.energyAt);
  const gained = Math.floor(elapsed / REGEN_MS);
  if (gained <= 0) return 0;
  const add = Math.min(ENERGY_MAX - state.energy, gained);
  state.energy += add;
  state.energyAt += add * REGEN_MS;
  if (state.energy >= ENERGY_MAX) state.energyAt = now;
  return add;
}

export function regenLeftMs(state: GameState, now: number): number {
  if (state.energy >= ENERGY_MAX) return 0;
  const gone = Math.max(0, now - state.energyAt);
  return Math.max(0, REGEN_MS - (gone % REGEN_MS));
}

export function nearestEmpty(board: (Cell | null)[], from: number): number {
  const fc = from % COLS;
  const fr = Math.floor(from / COLS);
  let best = -1;
  let bestD = 1e9;
  for (let i = 0; i < board.length; i += 1) {
    if (board[i]) continue;
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    const d = Math.abs(c - fc) + Math.abs(r - fr);
    if (d < bestD || (d === bestD && (r < Math.floor(best / COLS) || (r === Math.floor(best / COLS) && c < best % COLS)))) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

export function countItems(state: GameState, chain: ChainId, level: number): number {
  let n = 0;
  for (const cell of state.board) {
    if (cell && cell.t === 'i' && cell.c === chain && cell.lv === level) n += 1;
  }
  return n;
}

export function orderReady(state: GameState, order: Order): boolean {
  const need = new Map<string, number>();
  for (const w of order.wants) {
    const key = `${w.c}:${w.lv}`;
    need.set(key, (need.get(key) ?? 0) + w.n);
  }
  for (const [key, n] of need) {
    const [chain, lv] = key.split(':');
    if (!chain || !isChainId(chain) || countItems(state, chain, Number(lv)) < n) return false;
  }
  return true;
}

export function produce(state: GameState, index: number, now: number): Action {
  syncEnergy(state, now);
  const cell = state.board[index];
  if (!cell || cell.t !== 'p') return { type: 'reject', reason: 'not-producer' };
  if (state.energy < 1) return { type: 'reject', reason: 'energy' };
  const spot = nearestEmpty(state.board, index);
  if (spot < 0) return { type: 'reject', reason: 'full' };
  const wasFull = state.energy >= ENERGY_MAX;
  state.energy -= 1;
  if (wasFull) state.energyAt = now;
  state.board[spot] = item(cell.c, 1);
  return { type: 'spawn', at: spot, from: index, chain: cell.c, lv: 1 };
}

export function drop(state: GameState, from: number, to: number): Action {
  if (from === to || from < 0 || to < 0) return { type: 'cancel' };
  const a = state.board[from];
  const b = state.board[to];
  if (!a) return { type: 'cancel' };
  if (!b) {
    state.board[to] = a;
    state.board[from] = null;
    return { type: 'move', from, to };
  }
  if (a.t === 'i' && b.t === 'i' && a.c === b.c && a.lv === b.lv) {
    if (a.lv >= MAX_LV) return { type: 'reject', reason: 'max' };
    const lv = a.lv + 1;
    state.board[to] = item(a.c, lv);
    state.board[from] = null;
    state.progress[a.c] = Math.max(state.progress[a.c], lv);
    return { type: 'merge', from, to, chain: a.c, lv };
  }
  return { type: 'reject', reason: 'mismatch' };
}

function takeItems(state: GameState, chain: ChainId, level: number, count: number): number[] | null {
  const found: number[] = [];
  for (let i = 0; i < state.board.length && found.length < count; i += 1) {
    const cell = state.board[i];
    if (cell && cell.t === 'i' && cell.c === chain && cell.lv === level) found.push(i);
  }
  if (found.length < count) return null;
  for (const i of found) state.board[i] = null;
  return found;
}

export function deliver(state: GameState, orderIndex: number): Action {
  const order = state.orders[orderIndex];
  if (!order) return { type: 'reject', reason: 'order' };
  if (!orderReady(state, order)) return { type: 'reject', reason: 'order' };
  const taken: number[] = [];
  for (const w of order.wants) {
    const cells = takeItems(state, w.c, w.lv, w.n);
    if (!cells) return { type: 'reject', reason: 'order' };
    taken.push(...cells);
  }
  state.coins += order.reward;
  const reward = order.reward;
  const customer = order.customer;
  state.orders.splice(orderIndex, 1);
  const next = rollOrder(state, customer);
  state.orders.splice(orderIndex, 0, next);
  return { type: 'deliver', index: orderIndex, reward, customer, taken };
}

export function buyEnergy(state: GameState, now: number): Action {
  syncEnergy(state, now);
  if (state.energy >= ENERGY_MAX) return { type: 'reject', reason: 'energyFull' };
  if (state.coins < BUY_COST) return { type: 'reject', reason: 'coins' };
  state.coins -= BUY_COST;
  state.energy = Math.min(ENERGY_MAX, state.energy + BUY_GAIN);
  if (state.energy >= ENERGY_MAX) state.energyAt = now;
  return { type: 'buy', gain: BUY_GAIN };
}

export function rollOrder(state: GameState, avoid?: CustomerId): Order {
  const chain = CHAIN_IDS[Math.floor(Math.random() * CHAIN_IDS.length)] ?? 'wheat';
  const cap = Math.min(4, Math.max(1, state.progress[chain] || 1));
  let lv = 1 + Math.floor(Math.random() * cap);
  if (Math.random() < 0.35) lv = Math.max(1, cap);
  const n = lv <= 2 && Math.random() < 0.28 ? 2 : 1;
  const reward = Math.round((8 + lv * 10) * n);
  const used = new Set(state.orders.map((order) => order.customer));
  let pool = CUSTOMER_IDS.filter((id) => !used.has(id) && id !== avoid);
  if (!pool.length) pool = CUSTOMER_IDS.filter((id) => id !== avoid);
  if (!pool.length) pool = CUSTOMER_IDS.slice();
  const customer = pool[Math.floor(Math.random() * pool.length)] ?? 'cuiyi';
  const id = state.seq;
  state.seq += 1;
  return { id, customer, wants: [{ c: chain, lv, n }], reward };
}

export function findMergePair(state: GameState): [number, number] | null {
  for (let i = 0; i < state.board.length; i += 1) {
    const a = state.board[i];
    if (!a || a.t !== 'i' || a.lv >= MAX_LV) continue;
    for (let j = i + 1; j < state.board.length; j += 1) {
      const b = state.board[j];
      if (b && b.t === 'i' && b.c === a.c && b.lv === a.lv) return [i, j];
    }
  }
  return null;
}

export function firstProducer(state: GameState, chain?: ChainId): number {
  return state.board.findIndex((cell) => cell && cell.t === 'p' && (!chain || cell.c === chain));
}

export const REASON: Record<Reason, string> = {
  max: '这已经是招牌了',
  mismatch: '只能把相同的食材合在一起',
  energy: '体力不够了，歇一会儿或买一点',
  full: '灶台满了，先合成或上菜吧',
  coins: '金币不够',
  energyFull: '体力已经满了',
  order: '还差一些食材',
  'not-producer': '这不是生产格',
};

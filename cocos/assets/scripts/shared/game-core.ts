/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** Pure merge rules shared by the web game and the Cocos mini game. Content comes from a GameConfig. */

import { SAVE_KEY, hashConfig, type BoardCell, type GameConfig, type ItemCell, type LockCell, type ProducerCell, type Reward, type UnlockRule, type Want } from './schema';

export { SAVE_KEY };

export type RuntimeCell = ItemCell | ProducerCell | (LockCell & { hits: number }) | null;
export type Order = { id: number; customer: string; wants: Want[]; reward: number };
export type GameState = {
  v: 1;
  cfg: string;
  coins: number;
  energy: number;
  energyAt: number;
  muted: boolean;
  board: RuntimeCell[];
  progress: Record<string, number>;
  seq: number;
  orders: Order[];
  bundlesDone: string[];
  bundleCursor: number;
  pending: string[];
};

export type Reason =
  | 'max'
  | 'mismatch'
  | 'energy'
  | 'full'
  | 'coins'
  | 'energyFull'
  | 'order'
  | 'bundle'
  | 'locked'
  | 'sell'
  | 'not-producer';

export type Action =
  | { type: 'reject'; reason: Reason }
  | { type: 'cancel' }
  | { type: 'spawn'; at: number; from: number; chain: string; lv: number }
  | { type: 'move'; from: number; to: number }
  | { type: 'merge'; from: number; to: number; chain: string; lv: number; unlocked: number[] }
  | { type: 'deliver'; index: number; reward: number; customer: string; taken: number[] }
  | { type: 'bundle'; id: string; taken: number[]; unlocked: number[]; rewards: Reward[] }
  | { type: 'sell'; index: number; coins: number; name: string }
  | { type: 'buy'; gain: number };

export const REASON: Record<Reason, string> = {
  max: '这已经是招牌了',
  mismatch: '只能把相同的食材合在一起',
  energy: '体力不够了，歇一会儿或买一点',
  full: '田地满了，先合成、提交或出货',
  coins: '金币不够',
  energyFull: '体力已经满了',
  order: '还差一些食材',
  bundle: '收集包还没凑齐',
  locked: '这里还锁着',
  sell: '这个不能拿去出货',
  'not-producer': '这不是生产建筑',
};

function cloneCell(cell: BoardCell): RuntimeCell {
  if (!cell) return null;
  if (cell.t === 'lock') return { ...cell, rule: { ...cell.rule }, hits: 0 };
  return { ...cell };
}

export function chainOf(config: GameConfig, id: string) {
  return config.chains.find((chain) => chain.id === id) ?? null;
}

export function producerOf(config: GameConfig, id: string) {
  return config.producers.find((producer) => producer.id === id) ?? null;
}

export function customerOf(config: GameConfig, id: string) {
  return config.customers.find((customer) => customer.id === id) ?? config.customers[0] ?? null;
}

export function itemName(config: GameConfig, chain: string, level: number): string {
  return chainOf(config, chain)?.items[level - 1]?.name ?? '食材';
}

export function itemSprite(config: GameConfig, cell: RuntimeCell): string | null {
  if (!cell) return null;
  if (cell.t === 'p') return producerOf(config, cell.id)?.sprite ?? 'chest';
  if (cell.t === 'lock') return config.obstacles.find((obstacle) => obstacle.id === cell.obstacle)?.sprite ?? 'vine';
  return chainOf(config, cell.c)?.items[cell.lv - 1]?.sprite ?? null;
}

export function sellPrice(config: GameConfig, cell: RuntimeCell): number {
  if (!cell || cell.t !== 'i') return 0;
  return chainOf(config, cell.c)?.items[cell.lv - 1]?.sell ?? 0;
}

export function levelCap(config: GameConfig, chain: string): number {
  const items = chainOf(config, chain)?.items.length ?? 1;
  return Math.min(config.maxLevel, items);
}

export function freshState(config: GameConfig, now: number): GameState {
  const progress: Record<string, number> = {};
  for (const chain of config.chains) progress[chain.id] = 1;
  for (const cell of config.board) {
    if (cell?.t === 'i') progress[cell.c] = Math.max(progress[cell.c] ?? 1, cell.lv);
  }
  const state: GameState = {
    v: 1,
    cfg: hashConfig(config),
    coins: config.startCoins,
    energy: Math.min(config.energyMax, config.startEnergy),
    energyAt: now,
    muted: false,
    board: config.board.map(cloneCell),
    progress,
    seq: config.orders.length + 1,
    orders: [],
    bundlesDone: [],
    bundleCursor: 0,
    pending: [],
  };
  state.orders = config.orders.slice(0, 3).map((order, index) => ({
    id: index + 1,
    customer: order.customer,
    wants: order.wants.map((want) => ({ ...want })),
    reward: order.reward,
  }));
  while (state.orders.length < 3) state.orders.push(rollOrder(config, state));
  return state;
}

function validRuntime(config: GameConfig, cell: unknown): cell is RuntimeCell {
  if (cell == null) return true;
  if (!cell || typeof cell !== 'object') return false;
  const value = cell as RuntimeCell;
  if (!value) return false;
  if (value.t === 'i') return Boolean(chainOf(config, value.c)) && value.lv >= 1 && value.lv <= levelCap(config, value.c);
  if (value.t === 'p') return Boolean(producerOf(config, value.id));
  if (value.t === 'lock') {
    return typeof value.obstacle === 'string' && (value.rule?.type === 'adjacent' || value.rule?.type === 'bundle');
  }
  return false;
}

export function normalize(config: GameConfig, raw: unknown, now: number): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<GameState>;
  if (data.v !== 1 || data.cfg !== hashConfig(config)) return null;
  if (!Array.isArray(data.board) || data.board.length !== config.cols * config.rows) return null;
  if (!data.board.every((cell) => validRuntime(config, cell))) return null;
  const progress: Record<string, number> = {};
  for (const chain of config.chains) progress[chain.id] = 1;
  if (data.progress && typeof data.progress === 'object') {
    for (const chain of config.chains) {
      const value = data.progress[chain.id];
      if (typeof value === 'number') progress[chain.id] = Math.max(1, Math.min(levelCap(config, chain.id), value));
    }
  }
  const state: GameState = {
    v: 1,
    cfg: hashConfig(config),
    coins: Math.max(0, data.coins ?? 0),
    energy: Math.max(0, Math.min(config.energyMax, data.energy ?? 0)),
    energyAt: Number.isFinite(data.energyAt) ? (data.energyAt as number) : now,
    muted: Boolean(data.muted),
    board: data.board.map((cell) => (cell ? { ...cell } : null)) as RuntimeCell[],
    progress,
    seq: Math.max(1, data.seq ?? 1),
    orders: Array.isArray(data.orders) ? data.orders.slice(0, 3).map((order) => ({
      id: order.id ?? 0,
      customer: customerOf(config, order.customer)?.id ?? config.customers[0]?.id ?? 'cuiyi',
      wants: (order.wants ?? []).slice(0, 2).map((want) => ({
        c: chainOf(config, want.c) ? want.c : config.chains[0]?.id ?? 'wheat',
        lv: Math.max(1, Math.min(levelCap(config, want.c), want.lv || 1)),
        n: Math.max(1, Math.min(3, want.n || 1)),
      })),
      reward: Math.max(1, order.reward || 1),
    })) : [],
    bundlesDone: Array.isArray(data.bundlesDone) ? data.bundlesDone.filter((id) => config.bundles.some((bundle) => bundle.id === id)) : [],
    bundleCursor: Math.max(0, data.bundleCursor ?? 0),
    pending: Array.isArray(data.pending) ? data.pending.filter((id) => producerOf(config, id)) : [],
  };
  while (state.orders.length < 3) state.orders.push(rollOrder(config, state));
  syncEnergy(config, state, now);
  placePending(config, state);
  return state;
}

export function syncEnergy(config: GameConfig, state: GameState, now: number): number {
  if (state.energy >= config.energyMax) {
    state.energyAt = now;
    return 0;
  }
  const gained = Math.floor(Math.max(0, now - state.energyAt) / config.regenMs);
  if (gained <= 0) return 0;
  const add = Math.min(config.energyMax - state.energy, gained);
  state.energy += add;
  state.energyAt += add * config.regenMs;
  if (state.energy >= config.energyMax) state.energyAt = now;
  return add;
}

export function regenLeftMs(config: GameConfig, state: GameState, now: number): number {
  if (state.energy >= config.energyMax) return 0;
  const gone = Math.max(0, now - state.energyAt);
  return Math.max(0, config.regenMs - (gone % config.regenMs));
}

export function nearestEmpty(config: GameConfig, board: RuntimeCell[], from: number): number {
  const cols = config.cols;
  const fc = from % cols;
  const fr = Math.floor(from / cols);
  let best = -1;
  let bestD = 1e9;
  for (let i = 0; i < board.length; i += 1) {
    if (board[i]) continue;
    const c = i % cols;
    const r = Math.floor(i / cols);
    const d = Math.abs(c - fc) + Math.abs(r - fr);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

function placePending(config: GameConfig, state: GameState): string[] {
  const placed: string[] = [];
  while (state.pending.length) {
    const spot = nearestEmpty(config, state.board, state.board.length - 1);
    const id = state.pending[0];
    if (spot < 0 || !id) break;
    state.pending.shift();
    state.board[spot] = { t: 'p', id };
    placed.push(id);
  }
  return placed;
}

export function countItems(state: GameState, chain: string, level: number): number {
  let n = 0;
  for (const cell of state.board) {
    if (cell && cell.t === 'i' && cell.c === chain && cell.lv === level) n += 1;
  }
  return n;
}

function needsMet(state: GameState, wants: Want[]): boolean {
  const need = new Map<string, number>();
  for (const want of wants) need.set(`${want.c}:${want.lv}`, (need.get(`${want.c}:${want.lv}`) ?? 0) + want.n);
  for (const [key, n] of need) {
    const [chain, lv] = key.split(':');
    if (!chain || countItems(state, chain, Number(lv)) < n) return false;
  }
  return true;
}

export function orderReady(state: GameState, order: Order): boolean {
  return needsMet(state, order.wants);
}

export function bundleReady(state: GameState, bundle: GameConfig['bundles'][number]): boolean {
  return needsMet(state, bundle.wants);
}

function neighbors(config: GameConfig, index: number): number[] {
  const cols = config.cols;
  const rows = config.rows;
  const c = index % cols;
  const r = Math.floor(index / cols);
  const found: number[] = [];
  if (c > 0) found.push(index - 1);
  if (c < cols - 1) found.push(index + 1);
  if (r > 0) found.push(index - cols);
  if (r < rows - 1) found.push(index + cols);
  return found;
}

function unlockAround(config: GameConfig, state: GameState, indexes: number[]): number[] {
  const opened: number[] = [];
  const seen = new Set<number>();
  for (const index of indexes) {
    for (const next of neighbors(config, index)) {
      if (seen.has(next)) continue;
      seen.add(next);
      const cell = state.board[next];
      if (!cell || cell.t !== 'lock' || cell.rule.type !== 'adjacent') continue;
      cell.hits += 1;
      if (cell.hits >= cell.rule.need) {
        state.board[next] = null;
        opened.push(next);
      }
    }
  }
  return opened;
}

function unlockBundle(state: GameState, bundleId: string): number[] {
  const opened: number[] = [];
  state.board.forEach((cell, index) => {
    if (cell && cell.t === 'lock' && cell.rule.type === 'bundle' && cell.rule.bundleId === bundleId) {
      state.board[index] = null;
      opened.push(index);
    }
  });
  return opened;
}

export function produce(config: GameConfig, state: GameState, index: number, now: number): Action {
  syncEnergy(config, state, now);
  const cell = state.board[index];
  if (!cell || cell.t !== 'p') return { type: 'reject', reason: 'not-producer' };
  const producer = producerOf(config, cell.id);
  if (!producer) return { type: 'reject', reason: 'not-producer' };
  if (state.energy < producer.cost) return { type: 'reject', reason: 'energy' };
  const spot = nearestEmpty(config, state.board, index);
  if (spot < 0) return { type: 'reject', reason: 'full' };
  const wasFull = state.energy >= config.energyMax;
  state.energy -= producer.cost;
  if (wasFull) state.energyAt = now;
  state.board[spot] = { t: 'i', c: producer.chain, lv: 1 };
  return { type: 'spawn', at: spot, from: index, chain: producer.chain, lv: 1 };
}

export function drop(config: GameConfig, state: GameState, from: number, to: number): Action {
  if (from === to || from < 0 || to < 0) return { type: 'cancel' };
  const a = state.board[from];
  const b = state.board[to];
  if (!a || a.t === 'lock') return { type: 'cancel' };
  if (b?.t === 'lock') return { type: 'reject', reason: 'locked' };
  if (!b) {
    state.board[to] = a;
    state.board[from] = null;
    placePending(config, state);
    return { type: 'move', from, to };
  }
  if (a.t === 'i' && b.t === 'i' && a.c === b.c && a.lv === b.lv) {
    if (a.lv >= levelCap(config, a.c)) return { type: 'reject', reason: 'max' };
    const lv = a.lv + 1;
    state.board[to] = { t: 'i', c: a.c, lv };
    state.board[from] = null;
    state.progress[a.c] = Math.max(state.progress[a.c] ?? 1, lv);
    const unlocked = unlockAround(config, state, [from, to]);
    placePending(config, state);
    return { type: 'merge', from, to, chain: a.c, lv, unlocked };
  }
  return { type: 'reject', reason: 'mismatch' };
}

function takeItems(state: GameState, chain: string, level: number, count: number): number[] | null {
  const found: number[] = [];
  for (let i = 0; i < state.board.length && found.length < count; i += 1) {
    const cell = state.board[i];
    if (cell && cell.t === 'i' && cell.c === chain && cell.lv === level) found.push(i);
  }
  if (found.length < count) return null;
  for (const i of found) state.board[i] = null;
  return found;
}

function takeWants(state: GameState, wants: Want[]): number[] | null {
  const taken: number[] = [];
  for (const want of wants) {
    const cells = takeItems(state, want.c, want.lv, want.n);
    if (!cells) return null;
    taken.push(...cells);
  }
  return taken;
}

export function deliver(config: GameConfig, state: GameState, orderIndex: number): Action {
  const order = state.orders[orderIndex];
  if (!order || !orderReady(state, order)) return { type: 'reject', reason: 'order' };
  const taken = takeWants(state, order.wants);
  if (!taken) return { type: 'reject', reason: 'order' };
  state.coins += order.reward;
  const reward = order.reward;
  const customer = order.customer;
  state.orders.splice(orderIndex, 1);
  const next = rollOrder(config, state, customer);
  state.orders.splice(orderIndex, 0, next);
  placePending(config, state);
  return { type: 'deliver', index: orderIndex, reward, customer, taken };
}

export function submitBundle(config: GameConfig, state: GameState, bundleId: string): Action {
  const bundle = config.bundles.find((entry) => entry.id === bundleId);
  if (!bundle || state.bundlesDone.includes(bundle.id) || !bundleReady(state, bundle)) {
    return { type: 'reject', reason: 'bundle' };
  }
  const taken = takeWants(state, bundle.wants);
  if (!taken) return { type: 'reject', reason: 'bundle' };
  for (const reward of bundle.rewards) {
    if (reward.type === 'energy') state.energy = Math.min(config.energyMax, state.energy + reward.n);
    if (reward.type === 'coins') state.coins += reward.n;
    if (reward.type === 'producer') state.pending.push(reward.id);
  }
  state.bundlesDone.push(bundle.id);
  const unlocked = unlockBundle(state, bundle.id);
  placePending(config, state);
  const next = config.bundles.findIndex((entry) => !state.bundlesDone.includes(entry.id));
  if (next >= 0) state.bundleCursor = next;
  return { type: 'bundle', id: bundle.id, taken, unlocked, rewards: bundle.rewards };
}

export function sell(config: GameConfig, state: GameState, index: number): Action {
  const cell = state.board[index];
  if (!cell || cell.t !== 'i') return { type: 'reject', reason: 'sell' };
  const coins = sellPrice(config, cell);
  const name = itemName(config, cell.c, cell.lv);
  state.board[index] = null;
  state.coins += coins;
  placePending(config, state);
  return { type: 'sell', index, coins, name };
}

export function buyEnergy(config: GameConfig, state: GameState, now: number): Action {
  syncEnergy(config, state, now);
  if (state.energy >= config.energyMax) return { type: 'reject', reason: 'energyFull' };
  if (state.coins < config.buyCost) return { type: 'reject', reason: 'coins' };
  state.coins -= config.buyCost;
  state.energy = Math.min(config.energyMax, state.energy + config.buyGain);
  if (state.energy >= config.energyMax) state.energyAt = now;
  return { type: 'buy', gain: config.buyGain };
}

export function rollOrder(config: GameConfig, state: GameState, avoid?: string): Order {
  const chain = config.chains[Math.floor(Math.random() * config.chains.length)] ?? config.chains[0];
  const chainId = chain?.id ?? 'wheat';
  const cap = Math.min(4, Math.max(1, state.progress[chainId] || 1), levelCap(config, chainId));
  let lv = 1 + Math.floor(Math.random() * cap);
  if (Math.random() < 0.35) lv = Math.max(1, cap);
  const n = lv <= 2 && Math.random() < 0.28 ? 2 : 1;
  const reward = Math.round((8 + lv * 10) * n);
  const used = new Set(state.orders.map((order) => order.customer));
  let pool = config.customers.filter((customer) => !used.has(customer.id) && customer.id !== avoid);
  if (!pool.length) pool = config.customers.filter((customer) => customer.id !== avoid);
  if (!pool.length) pool = config.customers.slice();
  const customer = pool[Math.floor(Math.random() * pool.length)]?.id ?? config.customers[0]?.id ?? 'cuiyi';
  const id = state.seq;
  state.seq += 1;
  return { id, customer, wants: [{ c: chainId, lv, n }], reward };
}

export function findMergePair(config: GameConfig, state: GameState): [number, number] | null {
  for (let i = 0; i < state.board.length; i += 1) {
    const a = state.board[i];
    if (!a || a.t !== 'i' || a.lv >= levelCap(config, a.c)) continue;
    for (let j = i + 1; j < state.board.length; j += 1) {
      const b = state.board[j];
      if (b && b.t === 'i' && b.c === a.c && b.lv === a.lv) return [i, j];
    }
  }
  return null;
}

export function firstProducer(state: GameState, id?: string): number {
  return state.board.findIndex((cell) => cell && cell.t === 'p' && (!id || cell.id === id));
}

export function activeBundle(config: GameConfig, state: GameState) {
  const open = config.bundles.filter((bundle) => !state.bundlesDone.includes(bundle.id));
  if (!open.length) return null;
  const cursor = ((state.bundleCursor % config.bundles.length) + config.bundles.length) % config.bundles.length;
  const current = config.bundles[cursor];
  if (current && !state.bundlesDone.includes(current.id)) return current;
  return open[0] ?? null;
}

export function ruleLabel(rule: UnlockRule): string {
  return rule.type === 'bundle' ? '收集包解开' : '旁边合成解开';
}

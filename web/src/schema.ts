/** Shared content schema for the web game, the editor, and later the mini-game port. */

export const CONFIG_KEY = 'farm-tales-config';
export const SAVE_KEY = 'farm-tales-v1';

export type ItemDef = { name: string; sprite: string; sell: number };
export type ChainDef = { id: string; title: string; blurb: string; items: ItemDef[] };
export type ProducerDef = { id: string; name: string; chain: string; sprite: string; cost: number; blurb: string };
export type ObstacleDef = { id: string; name: string; sprite: string };
export type CustomerDef = { id: string; name: string; line: string; sprite: string };
export type Want = { c: string; lv: number; n: number };
export type UnlockRule = { type: 'adjacent'; need: number } | { type: 'bundle'; bundleId: string };
export type Reward =
  | { type: 'energy'; n: number }
  | { type: 'coins'; n: number }
  | { type: 'producer'; id: string }
  | { type: 'unlock' };
export type BundleDef = { id: string; name: string; room: string; wants: Want[]; rewards: Reward[] };
export type OrderTemplate = { customer: string; wants: Want[]; reward: number };
export type ItemCell = { t: 'i'; c: string; lv: number };
export type ProducerCell = { t: 'p'; id: string };
export type LockCell = { t: 'lock'; obstacle: string; rule: UnlockRule };
export type BoardCell = ItemCell | ProducerCell | LockCell | null;

export type GameConfig = {
  v: 1;
  id: string;
  title: string;
  titleEn: string;
  cols: number;
  rows: number;
  maxLevel: number;
  energyMax: number;
  regenMs: number;
  buyCost: number;
  buyGain: number;
  startCoins: number;
  startEnergy: number;
  chains: ChainDef[];
  producers: ProducerDef[];
  obstacles: ObstacleDef[];
  customers: CustomerDef[];
  bundles: BundleDef[];
  orders: OrderTemplate[];
  board: BoardCell[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function int(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function want(value: unknown): Want | null {
  if (!isRecord(value)) return null;
  const c = str(value.c);
  if (!c) return null;
  return { c, lv: int(value.lv, 1, 1, 8), n: int(value.n, 1, 1, 8) };
}

function rule(value: unknown): UnlockRule | null {
  if (!isRecord(value)) return null;
  if (value.type === 'adjacent') return { type: 'adjacent', need: int(value.need, 1, 1, 9) };
  if (value.type === 'bundle' && str(value.bundleId)) return { type: 'bundle', bundleId: str(value.bundleId) };
  return null;
}

function cell(value: unknown): BoardCell | undefined {
  if (value == null) return null;
  if (!isRecord(value)) return undefined;
  if (value.t === 'i' && str(value.c)) return { t: 'i', c: str(value.c), lv: int(value.lv, 1, 1, 8) };
  if (value.t === 'p' && str(value.id)) return { t: 'p', id: str(value.id) };
  if (value.t === 'lock') {
    const unlock = rule(value.rule);
    if (!unlock || !str(value.obstacle)) return undefined;
    return { t: 'lock', obstacle: str(value.obstacle), rule: unlock };
  }
  return undefined;
}

function reward(value: unknown): Reward | null {
  if (!isRecord(value)) return null;
  if (value.type === 'energy') return { type: 'energy', n: int(value.n, 1, 1, 999) };
  if (value.type === 'coins') return { type: 'coins', n: int(value.n, 1, 1, 9999) };
  if (value.type === 'producer' && str(value.id)) return { type: 'producer', id: str(value.id) };
  if (value.type === 'unlock') return { type: 'unlock' };
  return null;
}

export function parseConfig(raw: unknown): GameConfig | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const cols = int(raw.cols, 7, 4, 9);
  const rows = int(raw.rows, 7, 4, 9);
  if (!Array.isArray(raw.chains) || raw.chains.length < 1) return null;
  if (!Array.isArray(raw.board) || raw.board.length !== cols * rows) return null;
  const chains: ChainDef[] = [];
  for (const entry of raw.chains) {
    if (!isRecord(entry) || !str(entry.id) || !Array.isArray(entry.items) || entry.items.length < 1) return null;
    const items: ItemDef[] = [];
    for (const item of entry.items) {
      if (!isRecord(item) || !str(item.name) || !str(item.sprite)) return null;
      items.push({ name: str(item.name), sprite: str(item.sprite), sell: int(item.sell, 2, 0, 9999) });
    }
    chains.push({ id: str(entry.id), title: str(entry.title, str(entry.id)), blurb: str(entry.blurb), items });
  }
  const chainIds = new Set(chains.map((chain) => chain.id));
  if (chainIds.size !== chains.length) return null;
  const producers: ProducerDef[] = [];
  if (!Array.isArray(raw.producers)) return null;
  for (const entry of raw.producers) {
    if (!isRecord(entry) || !str(entry.id) || !chainIds.has(str(entry.chain))) return null;
    producers.push({
      id: str(entry.id),
      name: str(entry.name, str(entry.id)),
      chain: str(entry.chain),
      sprite: str(entry.sprite, 'chest'),
      cost: int(entry.cost, 1, 0, 20),
      blurb: str(entry.blurb),
    });
  }
  const producerIds = new Set(producers.map((producer) => producer.id));
  if (producerIds.size !== producers.length) return null;
  const obstacles: ObstacleDef[] = [];
  if (Array.isArray(raw.obstacles)) {
    for (const entry of raw.obstacles) {
      if (!isRecord(entry) || !str(entry.id)) return null;
      obstacles.push({ id: str(entry.id), name: str(entry.name, str(entry.id)), sprite: str(entry.sprite, 'vine') });
    }
  }
  const customers: CustomerDef[] = [];
  if (!Array.isArray(raw.customers) || raw.customers.length < 1) return null;
  for (const entry of raw.customers) {
    if (!isRecord(entry) || !str(entry.id)) return null;
    customers.push({
      id: str(entry.id),
      name: str(entry.name, str(entry.id)),
      line: str(entry.line),
      sprite: str(entry.sprite, str(entry.id)),
    });
  }
  const bundles: BundleDef[] = [];
  if (!Array.isArray(raw.bundles)) return null;
  for (const entry of raw.bundles) {
    if (!isRecord(entry) || !str(entry.id) || !Array.isArray(entry.wants)) return null;
    const wants = entry.wants.map(want).filter((item): item is Want => Boolean(item));
    const rewards = Array.isArray(entry.rewards) ? entry.rewards.map(reward).filter((item): item is Reward => Boolean(item)) : [];
    if (!wants.length) return null;
    bundles.push({ id: str(entry.id), name: str(entry.name, str(entry.id)), room: str(entry.room, '社区小屋'), wants, rewards });
  }
  const orders: OrderTemplate[] = [];
  if (Array.isArray(raw.orders)) {
    for (const entry of raw.orders) {
      if (!isRecord(entry) || !Array.isArray(entry.wants)) continue;
      const wants = entry.wants.map(want).filter((item): item is Want => Boolean(item));
      if (!wants.length) continue;
      orders.push({ customer: str(entry.customer, customers[0]?.id ?? 'cuiyi'), wants, reward: int(entry.reward, 10, 1, 9999) });
    }
  }
  const board: BoardCell[] = [];
  for (const entry of raw.board) {
    const parsed = cell(entry);
    if (parsed === undefined) return null;
    if (parsed?.t === 'i' && !chainIds.has(parsed.c)) return null;
    if (parsed?.t === 'p' && !producerIds.has(parsed.id)) return null;
    board.push(parsed);
  }
  return {
    v: 1,
    id: str(raw.id, 'farm-tales'),
    title: str(raw.title, '物语农场'),
    titleEn: str(raw.titleEn, 'Merge Valley'),
    cols,
    rows,
    maxLevel: int(raw.maxLevel, 5, 2, 8),
    energyMax: int(raw.energyMax, 100, 10, 999),
    regenMs: int(raw.regenMs, 15000, 1000, 120000),
    buyCost: int(raw.buyCost, 15, 0, 9999),
    buyGain: int(raw.buyGain, 8, 1, 999),
    startCoins: int(raw.startCoins, 36, 0, 99999),
    startEnergy: int(raw.startEnergy, 85, 0, 999),
    chains,
    producers,
    obstacles,
    customers,
    bundles,
    orders,
    board,
  };
}

export function hashConfig(config: GameConfig): string {
  const text = JSON.stringify(config);
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 33) ^ text.charCodeAt(i);
  return (hash >>> 0).toString(16);
}

export function loadActiveConfig(fallback: GameConfig): GameConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return fallback;
    return parseConfig(JSON.parse(raw) as unknown) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveActiveConfig(config: GameConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

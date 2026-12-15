import type { BoardCell, GameConfig } from './schema';

const COLS = 7;
const ROWS = 7;

function board(): BoardCell[] {
  const cells: BoardCell[] = Array.from({ length: COLS * ROWS }, () => null);
  const at = (col: number, row: number, cell: BoardCell) => {
    cells[row * COLS + col] = cell;
  };
  const edge = ['vine', 'web', 'chain', 'root'] as const;
  for (let col = 0; col < COLS; col += 1) {
    at(col, 0, { t: 'lock', obstacle: edge[col % edge.length] ?? 'vine', rule: { type: 'adjacent', need: 1 } });
    at(col, ROWS - 1, { t: 'lock', obstacle: edge[(col + 1) % edge.length] ?? 'chain', rule: { type: 'adjacent', need: 1 } });
  }
  for (let row = 1; row < ROWS - 1; row += 1) {
    at(0, row, { t: 'lock', obstacle: edge[row % edge.length] ?? 'vine', rule: { type: 'adjacent', need: 1 } });
    at(COLS - 1, row, { t: 'lock', obstacle: edge[(row + 2) % edge.length] ?? 'web', rule: { type: 'adjacent', need: 1 } });
  }
  at(0, 0, { t: 'lock', obstacle: 'vine', rule: { type: 'bundle', bundleId: 'boiler' } });
  at(COLS - 1, 0, { t: 'lock', obstacle: 'root', rule: { type: 'bundle', bundleId: 'boiler' } });
  at(0, ROWS - 1, { t: 'lock', obstacle: 'chain', rule: { type: 'bundle', bundleId: 'barn' } });
  at(COLS - 1, ROWS - 1, { t: 'lock', obstacle: 'web', rule: { type: 'bundle', bundleId: 'workshop' } });
  at(1, ROWS - 1, { t: 'p', id: 'field' });
  at(3, ROWS - 1, { t: 'p', id: 'bush' });
  at(5, ROWS - 1, { t: 'p', id: 'coop' });
  at(2, ROWS - 1, null);
  at(4, ROWS - 1, null);

  at(1, 1, { t: 'i', c: 'wheat', lv: 1 });
  at(2, 1, { t: 'i', c: 'wheat', lv: 1 });
  at(3, 1, { t: 'i', c: 'berry', lv: 1 });
  at(4, 1, { t: 'i', c: 'berry', lv: 1 });
  at(5, 1, { t: 'i', c: 'egg', lv: 1 });
  at(1, 2, { t: 'i', c: 'wheat', lv: 1 });
  at(2, 2, { t: 'i', c: 'wheat', lv: 1 });
  at(4, 2, { t: 'i', c: 'egg', lv: 1 });
  at(2, 3, { t: 'i', c: 'berry', lv: 1 });
  at(3, 3, { t: 'i', c: 'berry', lv: 1 });
  at(4, 3, { t: 'i', c: 'egg', lv: 1 });
  at(1, 4, { t: 'i', c: 'wheat', lv: 2 });
  at(3, 4, { t: 'i', c: 'berry', lv: 2 });
  at(5, 4, { t: 'i', c: 'egg', lv: 2 });
  at(2, 5, { t: 'i', c: 'egg', lv: 1 });
  at(4, 5, { t: 'i', c: 'wheat', lv: 1 });
  return cells;
}

export const defaultConfig: GameConfig = {
  v: 1,
  id: 'farm-tales',
  title: '物语农场',
  titleEn: 'Merge Valley',
  cols: COLS,
  rows: ROWS,
  maxLevel: 5,
  energyMax: 100,
  regenMs: 15000,
  buyCost: 15,
  buyGain: 8,
  startCoins: 120,
  startEnergy: 85,
  chains: [
    {
      id: 'wheat',
      title: '麦香',
      blurb: '麦田吐出小麦，一路合成到面包篮',
      items: [
        { name: '小麦', sprite: 'wheat1', sell: 2 },
        { name: '面粉', sprite: 'wheat2', sell: 6 },
        { name: '面团', sprite: 'wheat3', sell: 14 },
        { name: '乡村面包', sprite: 'wheat4', sell: 28 },
        { name: '面包篮', sprite: 'wheat5', sell: 56 },
      ],
    },
    {
      id: 'berry',
      title: '果饮',
      blurb: '果丛结出红浆果，一路酿到庆典果酒',
      items: [
        { name: '红浆果', sprite: 'berry1', sell: 2 },
        { name: '鲜榨果汁', sprite: 'berry2', sell: 6 },
        { name: '果酱', sprite: 'berry3', sell: 14 },
        { name: '花果茶', sprite: 'berry4', sell: 28 },
        { name: '庆典果酒', sprite: 'berry5', sell: 56 },
      ],
    },
    {
      id: 'egg',
      title: '灶火',
      blurb: '鸡舍下出鲜鸡蛋，一路做到丰收拼盘',
      items: [
        { name: '鲜鸡蛋', sprite: 'egg1', sell: 2 },
        { name: '煎蛋', sprite: 'egg2', sell: 6 },
        { name: '厚蛋饼', sprite: 'egg3', sell: 14 },
        { name: '田园披萨', sprite: 'egg4', sell: 28 },
        { name: '丰收拼盘', sprite: 'egg5', sell: 56 },
      ],
    },
  ],
  producers: [
    { id: 'field', name: '麦田', chain: 'wheat', sprite: 'prodWheat', cost: 1, blurb: '消耗体力，吐出小麦' },
    { id: 'bush', name: '果丛', chain: 'berry', sprite: 'prodBerry', cost: 1, blurb: '消耗体力，结出红浆果' },
    { id: 'coop', name: '鸡舍', chain: 'egg', sprite: 'prodEgg', cost: 1, blurb: '消耗体力，下出鲜鸡蛋' },
    { id: 'keg', name: '木桶', chain: 'berry', sprite: 'keg', cost: 1, blurb: '收集包送来的酿桶' },
    { id: 'stove', name: '灶台', chain: 'egg', sprite: 'stove', cost: 1, blurb: '收集包送来的灶台' },
    { id: 'bench', name: '工台', chain: 'wheat', sprite: 'bench', cost: 2, blurb: '图纸工台，消耗 2 体力' },
  ],
  obstacles: [
    { id: 'vine', name: '藤蔓', sprite: 'vine' },
    { id: 'web', name: '蛛网', sprite: 'web' },
    { id: 'chain', name: '锁链', sprite: 'chain' },
    { id: 'root', name: '荆根', sprite: 'root' },
  ],
  customers: [
    { id: 'cuiyi', name: '翠姨', line: '来点刚收的', sprite: 'cuiyi' },
    { id: 'laozhou', name: '老周', line: '带一份路上吃', sprite: 'laozhou' },
    { id: 'xiaoman', name: '小满', line: '今天想吃热的', sprite: 'xiaoman' },
    { id: 'shijiang', name: '石匠', line: '干完活来垫垫', sprite: 'shijiang' },
    { id: 'youchai', name: '邮差', line: '送信前先垫一口', sprite: 'youchai' },
    { id: 'ahua', name: '阿花', line: '闻着味就来了', sprite: 'ahua' },
  ],
  bundles: [
    {
      id: 'boiler',
      name: '灶房收集包',
      room: '社区小屋',
      wants: [
        { c: 'wheat', lv: 2, n: 1 },
        { c: 'berry', lv: 2, n: 1 },
        { c: 'egg', lv: 2, n: 1 },
      ],
      rewards: [
        { type: 'energy', n: 40 },
        { type: 'producer', id: 'stove' },
        { type: 'unlock' },
      ],
    },
    {
      id: 'barn',
      name: '谷仓收集包',
      room: '社区小屋',
      wants: [
        { c: 'wheat', lv: 1, n: 2 },
        { c: 'berry', lv: 1, n: 1 },
      ],
      rewards: [
        { type: 'coins', n: 36 },
        { type: 'producer', id: 'keg' },
        { type: 'unlock' },
      ],
    },
    {
      id: 'workshop',
      name: '工坊收集包',
      room: '社区小屋',
      wants: [{ c: 'wheat', lv: 3, n: 1 }],
      rewards: [
        { type: 'coins', n: 24 },
        { type: 'energy', n: 20 },
        { type: 'producer', id: 'bench' },
        { type: 'unlock' },
      ],
    },
  ],
  orders: [
    { customer: 'cuiyi', wants: [{ c: 'wheat', lv: 1, n: 2 }], reward: 12 },
    { customer: 'laozhou', wants: [{ c: 'berry', lv: 1, n: 1 }], reward: 10 },
    { customer: 'xiaoman', wants: [{ c: 'wheat', lv: 3, n: 1 }], reward: 32 },
  ],
  board: board(),
};

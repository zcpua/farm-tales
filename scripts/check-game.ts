/** Runtime check for the shared Merge Valley rules. Run via esbuild, not the web bundle. */
import raw from '../shared/farm-tales.json';
import { SPRITES } from '../shared/art-data';
import {
  activeBundle,
  bundleReady,
  buyEnergy,
  drop,
  freshState,
  normalize,
  produce,
  sell,
  submitBundle,
} from '../shared/game-core';
import { hashConfig, parseConfig } from '../shared/schema';
import { readStore, removeStore, writeStore } from '../shared/storage';

function fail(message: string): never {
  throw new Error(message);
}

const config = parseConfig(raw);
if (!config) fail('farm-tales.json 无法解析');
if (config.title !== '物语农场' || config.cols !== 7 || config.rows !== 7) fail('配置尺寸或标题不对');
if (hashConfig(config) !== hashConfig(parseConfig(JSON.parse(JSON.stringify(raw))) ?? config)) fail('配置哈希不稳定');

const needed = ['coin', 'bolt', 'chest', 'star', 'check', 'pip', 'bench', 'vine', 'web', 'chain', 'root'];
for (const name of needed) if (!SPRITES[name]) fail(`缺少贴图 ${name}`);
for (const chain of config.chains) {
  for (const item of chain.items) if (!SPRITES[item.sprite]) fail(`缺少食材贴图 ${item.sprite}`);
}
for (const producer of config.producers) if (!SPRITES[producer.sprite]) fail(`缺少建筑贴图 ${producer.sprite}`);
for (const obstacle of config.obstacles) if (!SPRITES[obstacle.sprite]) fail(`缺少障碍贴图 ${obstacle.sprite}`);
for (const customer of config.customers) if (!SPRITES[customer.sprite]) fail(`缺少客人贴图 ${customer.sprite}`);

const now = 1_700_000_000_000;
const state = freshState(config, now);
if (state.board.length !== 49) fail('棋盘不是 7×7');
if (state.orders.length !== 3) fail('开局订单不是 3 个');

const field = state.board.findIndex((cell) => cell?.t === 'p' && cell.id === 'field');
if (field < 0) fail('棋盘上没有麦田');
const spawned = produce(config, state, field, now);
if (spawned.type !== 'spawn') fail(`麦田没有吐出小麦：${spawned.type}`);
if (state.energy !== config.startEnergy - 1) fail('生产没有扣体力');
const bought = buyEnergy(config, state, now);
if (bought.type !== 'buy') fail(`买体力失败：${bought.type}`);

const wheat = state.board.flatMap((cell, index) => (cell?.t === 'i' && cell.c === 'wheat' && cell.lv === 1 ? [index] : []));
if (wheat.length < 2) fail('没有两份小麦可合成');
const first = wheat[0];
const second = wheat[1];
if (first == null || second == null) fail('小麦下标丢失');
const merged = drop(config, state, first, second);
if (merged.type !== 'merge' || merged.lv !== 2) fail('相同小麦没有合成');

const locked = state.board.findIndex((cell) => cell?.t === 'lock');
if (locked >= 0) {
  const rejected = drop(config, state, second, locked);
  if (rejected.type !== 'reject') fail('锁格应当拒绝放入');
}

const bundle = activeBundle(config, state);
if (!bundle) fail('没有进行中的收集包');
const sample = bundle.wants[0];
if (!sample) fail('收集包没有需求');
if (bundleReady(state, bundle)) {
  const held = state.board.flatMap((cell, index) => (cell?.t === 'i' && cell.c === sample.c && cell.lv === sample.lv ? [index] : []));
  if (!held.length) fail('凑齐的收集包却找不到材料');
  const saved = held.map((index) => state.board[index] ?? null);
  for (const index of held) state.board[index] = null;
  const early = submitBundle(config, state, bundle.id);
  if (early.type !== 'reject') fail('没凑齐时不该能提交');
  held.forEach((index, offset) => {
    state.board[index] = saved[offset] ?? null;
  });
} else {
  let cursor = 0;
  for (const want of bundle.wants) {
    for (let n = 0; n < want.n; n += 1) {
      while (cursor < state.board.length && state.board[cursor]) cursor += 1;
      if (cursor >= state.board.length) fail('没有空格放收集包材料');
      state.board[cursor] = { t: 'i', c: want.c, lv: want.lv };
      cursor += 1;
    }
  }
}
if (!bundleReady(state, bundle)) fail('放好材料后收集包仍未凑齐');
const locks = state.board.filter((cell) => cell?.t === 'lock' && cell.rule.type === 'bundle' && cell.rule.bundleId === bundle.id).length;
const done = submitBundle(config, state, bundle.id);
if (done.type !== 'bundle') fail('收集包提交失败');
if (done.unlocked.length !== locks) fail('收集包没有打开对应的锁');
if (!state.bundlesDone.includes(bundle.id)) fail('收集包没有记入完成');

const food = state.board.findIndex((cell) => cell?.t === 'i');
if (food < 0) fail('没有可出售的食材');
const sold = sell(config, state, food);
if (sold.type !== 'sell' || sold.coins <= 0) fail('出货没有换成金币');

const saved = normalize(config, JSON.parse(JSON.stringify(state)) as unknown, now);
if (!saved || saved.coins !== state.coins) fail('存档读不回来');

const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
  },
});
writeStore('farm-tales-v1', '{"web":true}');
if (readStore('farm-tales-v1') !== '{"web":true}') fail('localStorage 没有写入');
removeStore('farm-tales-v1');
if (readStore('farm-tales-v1')) fail('localStorage 没有删掉');

const wxMemory = new Map<string, string>();
Object.defineProperty(globalThis, 'wx', {
  configurable: true,
  value: {
    getStorageSync: (key: string) => wxMemory.get(key) ?? '',
    setStorageSync: (key: string, value: string) => {
      wxMemory.set(key, value);
    },
    removeStorageSync: (key: string) => {
      wxMemory.delete(key);
    },
  },
});
writeStore('farm-tales-v1', '{"wx":true}');
if (wxMemory.get('farm-tales-v1') !== '{"wx":true}') fail('没有走 wx.setStorageSync');
if (readStore('farm-tales-v1') !== '{"wx":true}') fail('没有走 wx.getStorageSync');
removeStore('farm-tales-v1');
if (readStore('farm-tales-v1')) fail('wx 存档没有删掉');

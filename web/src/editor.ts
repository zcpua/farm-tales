import './editor.css';
import { blit, SPRITE_IDS } from './art';
import { defaultConfig } from './default-config';
import { SAVE_KEY, loadActiveConfig, parseConfig, saveActiveConfig, type BoardCell, type GameConfig, type Reward, type Want } from './schema';

type Tab = 'numbers' | 'chains' | 'producers' | 'board' | 'bundles' | 'orders' | 'json';
type Brush =
  | { kind: 'empty' }
  | { kind: 'item'; c: string; lv: number }
  | { kind: 'producer'; id: string }
  | { kind: 'lock'; obstacle: string; mode: 'adjacent' | 'bundle'; bundleId: string };

let config: GameConfig = structuredClone(loadActiveConfig(defaultConfig));
let tab: Tab = 'board';
let status = '改完点保存。游戏会读取这份配置。';
let brush: Brush = { kind: 'item', c: config.chains[0]?.id ?? 'wheat', lv: 1 };
let jsonText = JSON.stringify(config, null, 2);

const app = document.getElementById('app');
if (!app) throw new Error('找不到编辑器');

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch));
}

function commit(next: GameConfig, message: string): void {
  const parsed = parseConfig(JSON.parse(JSON.stringify(next)) as unknown);
  if (!parsed) {
    status = '这份配置对不上规则，没有写入。';
    render();
    return;
  }
  config = parsed;
  jsonText = JSON.stringify(config, null, 2);
  saveActiveConfig(config);
  status = message;
  render();
}

function paintPreview(canvas: HTMLCanvasElement): void {
  const scale = 3;
  const cell = 16 * scale + 4;
  canvas.width = config.cols * cell + 8;
  canvas.height = config.rows * cell + 8;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#5C3A22';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  config.board.forEach((entry, index) => {
    const col = index % config.cols;
    const row = Math.floor(index / config.cols);
    const x = 4 + col * cell;
    const y = 4 + row * cell;
    ctx.fillStyle = ((col + row) % 2 === 0) ? '#F0D7B0' : '#E4C496';
    if (entry?.t === 'lock') ctx.fillStyle = '#C4A574';
    ctx.fillRect(x, y, cell - 4, cell - 4);
    const sprite = entry?.t === 'i'
      ? config.chains.find((chain) => chain.id === entry.c)?.items[entry.lv - 1]?.sprite
      : entry?.t === 'p'
        ? config.producers.find((producer) => producer.id === entry.id)?.sprite
        : entry?.t === 'lock'
          ? config.obstacles.find((obstacle) => obstacle.id === entry.obstacle)?.sprite
          : null;
    if (sprite) blit(ctx, sprite, x + 2, y + 2, scale - 1);
  });
}

function boardCell(): BoardCell {
  if (brush.kind === 'empty') return null;
  if (brush.kind === 'item') return { t: 'i', c: brush.c, lv: brush.lv };
  if (brush.kind === 'producer') return { t: 'p', id: brush.id };
  return {
    t: 'lock',
    obstacle: brush.obstacle,
    rule: brush.mode === 'bundle'
      ? { type: 'bundle', bundleId: brush.bundleId }
      : { type: 'adjacent', need: 1 },
  };
}

function render(): void {
  const tabs: { id: Tab; label: string }[] = [
    { id: 'numbers', label: '数值' },
    { id: 'chains', label: '合成链' },
    { id: 'producers', label: '生产建筑' },
    { id: 'board', label: '棋盘' },
    { id: 'bundles', label: '收集包' },
    { id: 'orders', label: '客人' },
    { id: 'json', label: 'JSON' },
  ];
  app!.innerHTML = `
    <header>
      <img class="logo" src="/merge-valley-logo.png" alt="Merge Valley">
      <h1>物语农场 · 编辑器</h1>
      <p>Merge Valley</p>
      <nav>
        ${tabs.map((item) => `<button data-tab="${item.id}" class="${tab === item.id ? 'on' : ''}">${item.label}</button>`).join('')}
      </nav>
      <button id="save" class="primary">保存</button>
      <button id="play">用这份配置开玩</button>
      <button id="export">导出 JSON</button>
      <button id="import-btn" type="button">导入 JSON</button>
      <input id="import" type="file" accept="application/json" hidden>
      <button id="reset">恢复默认</button>
      <a href="/"><button type="button">返回游戏</button></a>
    </header>
    <p id="status">${esc(status)}</p>
    <main>
      <aside>
        <canvas id="preview"></canvas>
        <p>左边是棋盘预览。保存后，游戏下次打开会用这份配置。开玩会清掉当前存档。</p>
      </aside>
      <section id="panel"></section>
    </main>`;
  const panel = document.getElementById('panel');
  if (!panel) return;
  if (tab === 'numbers') panel.innerHTML = numbersHtml();
  if (tab === 'chains') panel.innerHTML = chainsHtml();
  if (tab === 'producers') panel.innerHTML = producersHtml();
  if (tab === 'board') panel.innerHTML = boardHtml();
  if (tab === 'bundles') panel.innerHTML = bundlesHtml();
  if (tab === 'orders') panel.innerHTML = ordersHtml();
  if (tab === 'json') panel.innerHTML = `<textarea id="json">${esc(jsonText)}</textarea><button id="apply-json">用这段 JSON</button>`;
  const preview = document.getElementById('preview');
  if (preview instanceof HTMLCanvasElement) paintPreview(preview);
  bind();
}

function numbersHtml(): string {
  const fields: [string, number][] = [
    ['energyMax', config.energyMax],
    ['regenMs', config.regenMs],
    ['buyCost', config.buyCost],
    ['buyGain', config.buyGain],
    ['startCoins', config.startCoins],
    ['startEnergy', config.startEnergy],
    ['maxLevel', config.maxLevel],
  ];
  const names: Record<string, string> = {
    energyMax: '体力上限',
    regenMs: '恢复间隔（毫秒）',
    buyCost: '买体力花费',
    buyGain: '买到的体力',
    startCoins: '初始金币',
    startEnergy: '初始体力',
    maxLevel: '最高等级',
  };
  return `<h2>数值</h2>${fields.map(([key, value]) => `<label>${names[key] ?? key}<input data-num="${key}" type="number" value="${value}"></label>`).join('')}`;
}

function chainsHtml(): string {
  return `<h2>合成链</h2>${config.chains.map((chain, index) => `
    <div class="card">
      <label>编号<input data-chain="${index}" data-field="id" value="${esc(chain.id)}"></label>
      <label>名字<input data-chain="${index}" data-field="title" value="${esc(chain.title)}"></label>
      <label>说明<input data-chain="${index}" data-field="blurb" value="${esc(chain.blurb)}"></label>
      ${chain.items.map((item, level) => `
        <div class="row">
          <label>${level + 1} 级名字<input data-item="${index}:${level}" data-field="name" value="${esc(item.name)}"></label>
          <label>售价<input data-item="${index}:${level}" data-field="sell" type="number" value="${item.sell}"></label>
          <label>图标<select data-item="${index}:${level}" data-field="sprite">${SPRITE_IDS.map((id) => `<option ${id === item.sprite ? 'selected' : ''}>${id}</option>`).join('')}</select></label>
        </div>`).join('')}
    </div>`).join('')}`;
}

function producersHtml(): string {
  return `<h2>生产建筑</h2>${config.producers.map((producer, index) => `
    <div class="card">
      <label>编号<input data-producer="${index}" data-field="id" value="${esc(producer.id)}"></label>
      <label>名字<input data-producer="${index}" data-field="name" value="${esc(producer.name)}"></label>
      <label>产出链<select data-producer="${index}" data-field="chain">${config.chains.map((chain) => `<option value="${esc(chain.id)}" ${chain.id === producer.chain ? 'selected' : ''}>${esc(chain.title)}</option>`).join('')}</select></label>
      <label>体力<input data-producer="${index}" data-field="cost" type="number" value="${producer.cost}"></label>
      <label>图标<select data-producer="${index}" data-field="sprite">${SPRITE_IDS.map((id) => `<option ${id === producer.sprite ? 'selected' : ''}>${id}</option>`).join('')}</select></label>
      <label>说明<input data-producer="${index}" data-field="blurb" value="${esc(producer.blurb)}"></label>
    </div>`).join('')}`;
}

function boardHtml(): string {
  const itemBrush = brush.kind === 'item' ? brush : null;
  const producerBrush = brush.kind === 'producer' ? brush : null;
  const lockBrush = brush.kind === 'lock' ? brush : null;
  const chain = config.chains.find((entry) => entry.id === (itemBrush?.c ?? config.chains[0]?.id)) ?? config.chains[0];
  return `<h2>初始棋盘</h2>
    <div class="row">
      <button data-brush="empty" class="${brush.kind === 'empty' ? 'on' : ''}">空地</button>
      <button data-brush="item" class="${brush.kind === 'item' ? 'on' : ''}">食材</button>
      <button data-brush="producer" class="${brush.kind === 'producer' ? 'on' : ''}">建筑</button>
      <button data-brush="lock" class="${brush.kind === 'lock' ? 'on' : ''}">障碍</button>
    </div>
    ${itemBrush ? `<div class="row">
      <label>链<select id="brush-chain">${config.chains.map((entry) => `<option value="${esc(entry.id)}" ${entry.id === itemBrush.c ? 'selected' : ''}>${esc(entry.title)}</option>`).join('')}</select></label>
      <label>等级<select id="brush-lv">${(chain?.items ?? []).map((_, level) => `<option value="${level + 1}" ${itemBrush.lv === level + 1 ? 'selected' : ''}>${level + 1}</option>`).join('')}</select></label>
    </div>` : ''}
    ${producerBrush ? `<label>建筑<select id="brush-producer">${config.producers.map((producer) => `<option value="${esc(producer.id)}" ${producer.id === producerBrush.id ? 'selected' : ''}>${esc(producer.name)}</option>`).join('')}</select></label>` : ''}
    ${lockBrush ? `<div class="row">
      <label>障碍<select id="brush-obstacle">${config.obstacles.map((obstacle) => `<option value="${esc(obstacle.id)}" ${obstacle.id === lockBrush.obstacle ? 'selected' : ''}>${esc(obstacle.name)}</option>`).join('')}</select></label>
      <label>解开<select id="brush-mode">
        <option value="adjacent" ${lockBrush.mode === 'adjacent' ? 'selected' : ''}>旁边合成</option>
        <option value="bundle" ${lockBrush.mode === 'bundle' ? 'selected' : ''}>收集包</option>
      </select></label>
      <label>收集包<select id="brush-bundle">${config.bundles.map((bundle) => `<option value="${esc(bundle.id)}" ${bundle.id === lockBrush.bundleId ? 'selected' : ''}>${esc(bundle.name)}</option>`).join('')}</select></label>
    </div>` : ''}
    <p>点下面的格子，用当前笔刷铺上去。</p>
    <div id="grid" style="display:grid;grid-template-columns:repeat(${config.cols}, 52px);gap:4px;"></div>`;
}

function bundlesHtml(): string {
  return `<h2>收集包</h2>${config.bundles.map((bundle, index) => `
    <div class="card">
      <label>编号<input data-bundle="${index}" data-field="id" value="${esc(bundle.id)}"></label>
      <label>名字<input data-bundle="${index}" data-field="name" value="${esc(bundle.name)}"></label>
      <label>房间<input data-bundle="${index}" data-field="room" value="${esc(bundle.room)}"></label>
      <p>需要的食材</p>
      ${bundle.wants.map((want, wantIndex) => wantFields(index, wantIndex, want)).join('')}
      <p>奖励</p>
      ${bundle.rewards.map((reward, rewardIndex) => `<div class="row"><span>${esc(rewardText(reward))}</span><button data-del-reward="${index}:${rewardIndex}">删除</button></div>`).join('')}
      <div class="row">
        <button data-add-reward="${index}:energy">+体力</button>
        <button data-add-reward="${index}:coins">+金币</button>
        <button data-add-reward="${index}:producer">+建筑</button>
        <button data-add-reward="${index}:unlock">+开锁</button>
      </div>
    </div>`).join('')}`;
}

function wantFields(bundleIndex: number, wantIndex: number, want: Want): string {
  return `<div class="row">
    <label>链<select data-want="${bundleIndex}:${wantIndex}" data-field="c">${config.chains.map((chain) => `<option value="${esc(chain.id)}" ${chain.id === want.c ? 'selected' : ''}>${esc(chain.title)}</option>`).join('')}</select></label>
    <label>等级<input data-want="${bundleIndex}:${wantIndex}" data-field="lv" type="number" value="${want.lv}"></label>
    <label>数量<input data-want="${bundleIndex}:${wantIndex}" data-field="n" type="number" value="${want.n}"></label>
  </div>`;
}

function rewardText(reward: Reward): string {
  if (reward.type === 'energy') return `体力 +${reward.n}`;
  if (reward.type === 'coins') return `金币 +${reward.n}`;
  if (reward.type === 'producer') return `建筑 ${reward.id}`;
  return '解开本包的锁';
}

function ordersHtml(): string {
  return `<h2>开局客人</h2>${config.orders.map((order, index) => `
    <div class="card">
      <label>客人<select data-order="${index}" data-field="customer">${config.customers.map((customer) => `<option value="${esc(customer.id)}" ${customer.id === order.customer ? 'selected' : ''}>${esc(customer.name)}</option>`).join('')}</select></label>
      <label>金币<input data-order="${index}" data-field="reward" type="number" value="${order.reward}"></label>
      ${(order.wants[0] ? wantFields(100 + index, 0, order.wants[0]) : '')}
    </div>`).join('')}`;
}

function readNumber(input: HTMLInputElement): number {
  const value = Number(input.value);
  return Number.isFinite(value) ? value : 0;
}

function bind(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((button) => {
    button.onclick = () => {
      tab = (button.dataset.tab as Tab) ?? 'board';
      render();
    };
  });
  document.getElementById('save')!.onclick = () => commit(config, '已保存。回到游戏会用这份配置。');
  document.getElementById('play')!.onclick = () => {
    const parsed = parseConfig(JSON.parse(JSON.stringify(config)) as unknown);
    if (!parsed) {
      status = '配置还不完整，不能开玩。';
      render();
      return;
    }
    saveActiveConfig(parsed);
    localStorage.removeItem(SAVE_KEY);
    location.href = '/?fresh=1';
  };
  document.getElementById('export')!.onclick = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'farm-tales.json';
    link.click();
    URL.revokeObjectURL(url);
  };
  document.getElementById('reset')!.onclick = () => {
    config = structuredClone(defaultConfig);
    jsonText = JSON.stringify(config, null, 2);
    saveActiveConfig(config);
    status = '已恢复默认配置，并保存。';
    render();
  };
  document.getElementById('import-btn')!.onclick = () => importer?.click();
  const importer = document.getElementById('import');
  if (importer instanceof HTMLInputElement) {
    importer.onchange = () => {
      const file = importer.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseConfig(JSON.parse(String(reader.result)) as unknown);
          if (!parsed) {
            status = '这个 JSON 不是物语农场的配置。';
            render();
            return;
          }
          config = parsed;
          jsonText = JSON.stringify(config, null, 2);
          saveActiveConfig(config);
          status = '已导入并保存。';
          render();
        } catch {
          status = 'JSON 读不出来。';
          render();
        }
      };
      reader.readAsText(file);
    };
  }
  document.querySelectorAll<HTMLInputElement>('[data-num]').forEach((input) => {
    input.onchange = () => {
      const key = input.dataset.num as keyof GameConfig;
      const next = { ...config, [key]: readNumber(input) };
      commit(next, '数值已保存。');
    };
  });
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-chain]').forEach((input) => {
    input.onchange = () => {
      const index = Number(input.dataset.chain);
      const field = input.dataset.field;
      const chain = config.chains[index];
      if (!chain || !field) return;
      const chains = config.chains.slice();
      chains[index] = { ...chain, [field]: input.value };
      commit({ ...config, chains }, '合成链已保存。');
    };
  });
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-item]').forEach((input) => {
    input.onchange = () => {
      const [chainIndex, level] = (input.dataset.item ?? '').split(':').map(Number);
      const field = input.dataset.field;
      const chain = config.chains[chainIndex ?? -1];
      const item = chain?.items[level ?? -1];
      if (!chain || !item || !field) return;
      const items = chain.items.slice();
      items[level ?? 0] = { ...item, [field]: field === 'sell' ? readNumber(input as HTMLInputElement) : input.value };
      const chains = config.chains.slice();
      chains[chainIndex ?? 0] = { ...chain, items };
      commit({ ...config, chains }, '食材已保存。');
    };
  });
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-producer]').forEach((input) => {
    input.onchange = () => {
      const index = Number(input.dataset.producer);
      const field = input.dataset.field;
      const producer = config.producers[index];
      if (!producer || !field) return;
      const producers = config.producers.slice();
      producers[index] = { ...producer, [field]: field === 'cost' ? readNumber(input as HTMLInputElement) : input.value };
      commit({ ...config, producers }, '建筑已保存。');
    };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-brush]').forEach((button) => {
    button.onclick = () => {
      const kind = button.dataset.brush;
      if (kind === 'empty') brush = { kind: 'empty' };
      if (kind === 'item') brush = { kind: 'item', c: config.chains[0]?.id ?? 'wheat', lv: 1 };
      if (kind === 'producer') brush = { kind: 'producer', id: config.producers[0]?.id ?? 'field' };
      if (kind === 'lock') brush = { kind: 'lock', obstacle: config.obstacles[0]?.id ?? 'vine', mode: 'adjacent', bundleId: config.bundles[0]?.id ?? '' };
      render();
    };
  });
  const chainSelect = document.getElementById('brush-chain');
  if (chainSelect instanceof HTMLSelectElement && brush.kind === 'item') {
    chainSelect.onchange = () => {
      if (brush.kind === 'item') brush = { ...brush, c: chainSelect.value, lv: 1 };
      render();
    };
  }
  const levelSelect = document.getElementById('brush-lv');
  if (levelSelect instanceof HTMLSelectElement && brush.kind === 'item') {
    levelSelect.onchange = () => {
      if (brush.kind === 'item') brush = { ...brush, lv: Number(levelSelect.value) };
      render();
    };
  }
  const producerSelect = document.getElementById('brush-producer');
  if (producerSelect instanceof HTMLSelectElement && brush.kind === 'producer') {
    producerSelect.onchange = () => {
      if (brush.kind === 'producer') brush = { ...brush, id: producerSelect.value };
      render();
    };
  }
  const obstacleSelect = document.getElementById('brush-obstacle');
  if (obstacleSelect instanceof HTMLSelectElement && brush.kind === 'lock') {
    obstacleSelect.onchange = () => {
      if (brush.kind === 'lock') brush = { ...brush, obstacle: obstacleSelect.value };
    };
  }
  const modeSelect = document.getElementById('brush-mode');
  if (modeSelect instanceof HTMLSelectElement && brush.kind === 'lock') {
    modeSelect.onchange = () => {
      if (brush.kind === 'lock') brush = { ...brush, mode: modeSelect.value === 'bundle' ? 'bundle' : 'adjacent' };
    };
  }
  const bundleSelect = document.getElementById('brush-bundle');
  if (bundleSelect instanceof HTMLSelectElement && brush.kind === 'lock') {
    bundleSelect.onchange = () => {
      if (brush.kind === 'lock') brush = { ...brush, bundleId: bundleSelect.value };
    };
  }
  const grid = document.getElementById('grid');
  if (grid) {
    config.board.forEach((entry, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.width = '52px';
      button.style.height = '52px';
      button.style.padding = '0';
      button.title = entry ? entry.t : '空';
      const mini = document.createElement('canvas');
      mini.width = 32;
      mini.height = 32;
      const ctx = mini.getContext('2d');
      const sprite = entry?.t === 'i'
        ? config.chains.find((chain) => chain.id === entry.c)?.items[entry.lv - 1]?.sprite
        : entry?.t === 'p'
          ? config.producers.find((producer) => producer.id === entry.id)?.sprite
          : entry?.t === 'lock'
            ? config.obstacles.find((obstacle) => obstacle.id === entry.obstacle)?.sprite
            : null;
      if (ctx && sprite) blit(ctx, sprite, 0, 0, 2);
      button.appendChild(mini);
      button.onclick = () => {
        const board = config.board.slice();
        board[index] = boardCell();
        commit({ ...config, board }, '棋盘已保存。');
      };
      grid.appendChild(button);
    });
  }
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-bundle]').forEach((input) => {
    input.onchange = () => {
      const index = Number(input.dataset.bundle);
      const field = input.dataset.field;
      const bundle = config.bundles[index];
      if (!bundle || !field) return;
      const bundles = config.bundles.slice();
      bundles[index] = { ...bundle, [field]: input.value };
      commit({ ...config, bundles }, '收集包已保存。');
    };
  });
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-want]').forEach((input) => {
    input.onchange = () => {
      const [bundleIndex, wantIndex] = (input.dataset.want ?? '').split(':').map(Number);
      const field = input.dataset.field;
      if (field !== 'c' && field !== 'lv' && field !== 'n') return;
      if ((bundleIndex ?? 0) >= 100) {
        const order = config.orders[(bundleIndex ?? 100) - 100];
        const want = order?.wants[0];
        if (!order || !want) return;
        const wants = [{ ...want, [field]: field === 'c' ? input.value : readNumber(input as HTMLInputElement) }];
        const orders = config.orders.slice();
        orders[(bundleIndex ?? 100) - 100] = { ...order, wants };
        commit({ ...config, orders }, '订单已保存。');
        return;
      }
      const bundle = config.bundles[bundleIndex ?? -1];
      const want = bundle?.wants[wantIndex ?? -1];
      if (!bundle || !want) return;
      const wants = bundle.wants.slice();
      wants[wantIndex ?? 0] = { ...want, [field]: field === 'c' ? input.value : readNumber(input as HTMLInputElement) };
      const bundles = config.bundles.slice();
      bundles[bundleIndex ?? 0] = { ...bundle, wants };
      commit({ ...config, bundles }, '收集包已保存。');
    };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-del-reward]').forEach((button) => {
    button.onclick = () => {
      const [bundleIndex, rewardIndex] = (button.dataset.delReward ?? '').split(':').map(Number);
      const bundle = config.bundles[bundleIndex ?? -1];
      if (!bundle) return;
      const rewards = bundle.rewards.filter((_, index) => index !== rewardIndex);
      const bundles = config.bundles.slice();
      bundles[bundleIndex ?? 0] = { ...bundle, rewards };
      commit({ ...config, bundles }, '奖励已删除。');
    };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-add-reward]').forEach((button) => {
    button.onclick = () => {
      const [indexText, kind] = (button.dataset.addReward ?? '').split(':');
      const bundle = config.bundles[Number(indexText)];
      if (!bundle) return;
      const reward: Reward = kind === 'coins'
        ? { type: 'coins', n: 10 }
        : kind === 'producer'
          ? { type: 'producer', id: config.producers[0]?.id ?? 'field' }
          : kind === 'unlock'
            ? { type: 'unlock' }
            : { type: 'energy', n: 10 };
      const bundles = config.bundles.slice();
      bundles[Number(indexText)] = { ...bundle, rewards: [...bundle.rewards, reward] };
      commit({ ...config, bundles }, '奖励已加上。');
    };
  });
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-order]').forEach((input) => {
    input.onchange = () => {
      const index = Number(input.dataset.order);
      const field = input.dataset.field;
      const order = config.orders[index];
      if (!order || (field !== 'customer' && field !== 'reward')) return;
      const orders = config.orders.slice();
      orders[index] = field === 'reward' ? { ...order, reward: readNumber(input as HTMLInputElement) } : { ...order, customer: input.value };
      commit({ ...config, orders }, '订单已保存。');
    };
  });
  const apply = document.getElementById('apply-json');
  const json = document.getElementById('json');
  if (apply && json instanceof HTMLTextAreaElement) {
    apply.onclick = () => {
      try {
        const parsed = parseConfig(JSON.parse(json.value) as unknown);
        if (!parsed) {
          status = 'JSON 结构不对。';
          render();
          return;
        }
        config = parsed;
        jsonText = JSON.stringify(config, null, 2);
        saveActiveConfig(config);
        status = 'JSON 已套用并保存。';
        render();
      } catch {
        status = 'JSON 语法不对。';
        render();
      }
    };
  }
}

render();

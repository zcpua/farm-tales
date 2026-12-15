# 物语农场 · Merge Valley

Merge Valley（中文名物语农场，仓库名仍是 farm-tales）。竖屏二合农场 demo：生产建筑消耗体力吐出食材，两个相同的合成下一级，客人点单换金币，社区小屋的收集包交材料换建筑和体力，棋盘边缘的藤蔓、蛛网、锁链和荆根会锁住格子。

网页版是 TypeScript + Vite。内容放在一份类型化配置里，编辑器和游戏共用，以后微信小游戏 / Cocos 也可以读同一份 JSON。

## 浏览器里玩

```bash
cd web
npm install
npm run dev
```

打开 <http://127.0.0.1:5173/> 。编辑器在 <http://127.0.0.1:5173/editor.html> 。

打包：

```bash
npm run build
npm run preview
```

产物在 `web/dist/`。部署到 Vercel 时，项目根目录选 `web`，构建命令 `npm run build`，输出目录 `dist`。

操作：

- 点 **麦田 / 果丛 / 鸡舍**，消耗体力，吐出 1 级食材。体力上限 100，每 15 秒恢复 1 点。点左上角体力可以花 15 金币买 8 点。
- 拖动或点选，把两个相同食材合成下一级。合成格旁边的障碍会松开。
- **收集包** 凑齐食材后点 **提交**，得到体力、金币或新建筑，并打开标了这个包的锁。
- **客人** 里订单齐了点 **上菜**。
- **出货箱** 点选食材再点 **出售**，换成金币。
- **编辑器** 可以改合成链、建筑、初始棋盘、收集包和订单，保存到浏览器，或导出 JSON。**用这份配置开玩** 会清掉当前存档再进入游戏。
- 进度键名 `farm-tales-v1`，配置键名 `farm-tales-config`。

默认三条链：麦香（小麦→面包篮）、果饮（红浆果→庆典果酒）、灶火（鲜鸡蛋→丰收拼盘）。

默认配置也放在 `shared/farm-tales.json`。

## Cocos Creator（以后打微信小游戏）

`cocos/` 仍是早先「田园小馆」的 Creator 3.8.8 工程，设计分辨率 720×1280。这台 Linux 环境没有 Creator 编辑器，不能在这里导出微信包。新的玩法和配置以 `web/` 和 `shared/farm-tales.json` 为准，等 Windows 或 macOS 上打开 Creator 时再把这份配置接进场景。

## 美术

标题木牌 logo（Merge Valley）以 base64 文本存放：`shared/art/merge-valley-logo.png.b64`，Cocos 用之前运行 `node scripts/decode-art.mjs` 还原成 png。网页用的是 `web/art/merge-valley-logo.png.b64` 的同一份副本，`npm run build / dev` 会自动还原到 `web/public/`。改图时两处一起换。

像素图和界面都是这个项目里画的，没有使用星露谷或其他游戏的贴图。界面的木框、卷轴、收集包和锁格是按参考构图重画的。

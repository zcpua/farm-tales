# 物语农场 · Merge Valley

Merge Valley（中文名物语农场，仓库名仍是 farm-tales）。竖屏二合农场 demo：生产建筑消耗体力吐出食材，两个相同的合成下一级，客人点单换金币，社区小屋的收集包交材料换建筑和体力，棋盘边缘的藤蔓、蛛网、锁链和荆根会锁住格子。

网页版是 TypeScript + Vite。内容放在一份类型化配置里，编辑器、网页和 Cocos 工程共用。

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

默认配置在 `shared/farm-tales.json`。网页启动时直接读这份 JSON。合成规则、界面坐标、音效和像素数据也在 `shared/`，网页和 Cocos 用的是同一套。

改了 `shared/` 之后，在仓库根目录同步进 Cocos 工程：

```bash
node scripts/sync-cocos.mjs
```

`node scripts/sync-cocos.mjs --check` 会在拷贝和 `shared/` 不一致时失败。`cd web && npm run build` 会先跑这个检查。

## Cocos Creator（微信小游戏）

`cocos/` 是 Cocos Creator **3.8.8** 工程，设计分辨率 720×1280，竖屏，适配宽度。场景 `assets/scenes/Main.scene` 的 Canvas 上挂着 `GameRoot`，画面和点击都由脚本画出来，不需要再摆界面节点。

玩法和网页版同一套：顶栏体力 / 金币 / 出货，社区小屋和收集包，7×7 棋盘，边缘的藤蔓、蛛网、锁链、荆根，生产建筑，客人，出货箱，底部三个页签。内容来自同步进来的 `shared/farm-tales.json`（运行时读 `assets/scripts/shared/farm-config.ts`，`assets/resources/farm-tales.json` 是同一份拷贝，方便在资源管理器里查看）。

存档键名 `farm-tales-v1`。微信小游戏里走 `wx.getStorageSync` / `wx.setStorageSync`；Creator 的浏览器预览和网页版走 `localStorage`。音效优先用浏览器的 `AudioContext`，小游戏里如果有 `wx.createWebAudioContext` 也会响。客人页的「编辑器」在小游戏里只会提示去网页版，因为工程里没有 Vite 编辑器。

这台 Linux 环境没有 Creator，下面的预览和微信构建需要在 Windows 或 macOS 上做。

### 打开并预览

1. 安装与 `cocos/package.json` 里 `creator.version` 一致的 Cocos Creator 3.8.8。
2. 若刚改过 `shared/`，先在仓库根目录执行 `node scripts/sync-cocos.mjs`。
3. 在 Creator 的项目列表里选「打开其他项目」，选中仓库里的 `cocos` 目录（不要选仓库根目录）。
4. 在资源管理器里双击 `assets/scenes/Main.scene`。
5. 点编辑器正上方的预览（播放）按钮。第一次打开会编译脚本。设计分辨率是 720×1280。
6. 浏览器预览里用鼠标点击即可，Creator 会把桌面点击当成触摸。

### 构建微信小游戏

1. 安装[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。
2. `cocos/build-config/wechatgame.json` 里的 AppID 已经是 `wx1e6267bc029c9b75`。换到别的小游戏账号时，改这一处，并在开发者工具里填同一个号。
3. 在 Creator 菜单选「项目 → 构建发布」。发布平台选「微信小游戏」，参与构建的场景勾上 `Main`，初始场景也是 `Main`，方向选竖屏。AppID 填同一个。然后点「构建」。
4. 也可以用 Creator 自带的命令行（可执行文件的路径按本机安装位置改）：

   ```bash
   CocosCreator --project <仓库绝对路径>/cocos --build "configPath=build-config/wechatgame.json"
   ```

   macOS 上可执行文件一般在 `CocosCreator.app/Contents/MacOS/CocosCreator`。配置里的 `configPath` 相对 `cocos/` 目录。
5. 构建产物在 `cocos/build/wechatgame`。用微信开发者工具「导入项目」，目录选这个文件夹，AppID 与上面一致。
6. 模拟器里点一遍：生产、合成、收集包提交、客人上菜、出货。清缓存后再进，进度应还在（`wx` 存储）。

只想在浏览器里看打包结果时，用 `cocos/build-config/web-mobile.json`，平台选 Web Mobile。那份构建仍然用 `localStorage`，因为页面里没有 `wx`。

没有装 Creator 时，可以只做脚本类型检查。`cocos/tsconfig.check.json` 配了一份精简的 `cc` 声明，只覆盖 `GameRoot` 用到的接口，不能代替编辑器编译：

```bash
cd web
npm install
npm run build
npx tsc --noEmit -p ../cocos/tsconfig.check.json
```

## 美术

标题木牌 logo（Merge Valley）以 base64 文本存放：`shared/art/merge-valley-logo.png.b64`，Cocos 用之前运行 `node scripts/decode-art.mjs` 还原成 png。网页用的是 `web/art/merge-valley-logo.png.b64` 的同一份副本，`npm run build / dev` 会自动还原到 `web/public/`。改图时两处一起换。

像素图和界面都是这个项目里画的，没有使用星露谷或其他游戏的贴图。界面的木框、卷轴、收集包和锁格是按参考构图重画的。

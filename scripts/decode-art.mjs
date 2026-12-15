// 把 shared/art 里的 *.png.b64 还原成 png（Cocos 导入贴图前运行一次）。
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../shared/art');
for (const name of readdirSync(dir).filter((n) => n.endsWith('.png.b64'))) {
  const text = readFileSync(resolve(dir, name), 'utf8').replace(/\s+/g, '');
  writeFileSync(resolve(dir, name.replace(/\.b64$/, '')), Buffer.from(text, 'base64'));
  console.log(name.replace(/\.b64$/, ''), 'ok');
}

// Cocos loads the sign from assets/resources (Creator writes the .meta on first import).
const cocosResources = resolve(dir, '../../cocos/assets/resources');
const logo = resolve(dir, 'merge-valley-logo.png');
if (existsSync(cocosResources) && existsSync(logo)) {
  copyFileSync(logo, resolve(cocosResources, 'merge-valley-logo.png'));
  console.log('cocos/assets/resources/merge-valley-logo.png ok');
}

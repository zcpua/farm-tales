// 标题木牌 logo 以 base64 文本存放（web/art），构建前还原成 public/merge-valley-logo.png。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const text = readFileSync(resolve(root, 'art/merge-valley-logo.png.b64'), 'utf8').replace(/\s+/g, '');
mkdirSync(resolve(root, 'public'), { recursive: true });
writeFileSync(resolve(root, 'public/merge-valley-logo.png'), Buffer.from(text, 'base64'));
console.log('merge-valley-logo.png ok');

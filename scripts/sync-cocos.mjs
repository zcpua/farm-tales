/**
 * Copy the shared Merge Valley rules, pixels, and config into the Cocos project.
 *
 *   node scripts/sync-cocos.mjs
 *   node scripts/sync-cocos.mjs --check
 *
 * Edit files in shared/, then run this before opening Cocos Creator.
 * The copies under cocos/assets are what Creator compiles. Do not edit them.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sharedDir = join(root, 'shared');
const scriptDir = join(root, 'cocos/assets/scripts/shared');
const resourceDir = join(root, 'cocos/assets/resources');
const banner = '/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */\n';
const sources = ['schema.ts', 'game-core.ts', 'storage.ts', 'art-data.ts', 'audio.ts', 'fx.ts', 'layout.ts', 'feedback.ts', 'play.ts', 'render.ts'];

function read(path) {
  return readFileSync(path, 'utf8');
}

function configModule(json) {
  const body = json.trim();
  return `${banner}import { parseConfig, type GameConfig } from './schema';\n\nconst raw: unknown = ${body};\n\nconst parsed = parseConfig(raw);\nif (!parsed) throw new Error('shared/farm-tales.json 无法解析');\nexport const farmTalesConfig: GameConfig = parsed;\n`;
}

function outputs() {
  const json = read(join(sharedDir, 'farm-tales.json'));
  const files = new Map();
  for (const name of sources) files.set(join(scriptDir, name), banner + read(join(sharedDir, name)));
  files.set(join(scriptDir, 'farm-config.ts'), configModule(json));
  files.set(join(resourceDir, 'farm-tales.json'), json.endsWith('\n') ? json : `${json}\n`);
  return files;
}

const check = process.argv.includes('--check');
const files = outputs();
if (check) {
  const mismatches = [];
  for (const [path, expected] of files) {
    let actual = '';
    try {
      actual = read(path);
    } catch {
      mismatches.push(path);
      continue;
    }
    if (actual !== expected) mismatches.push(path);
  }
  if (mismatches.length) {
    console.error('Cocos copies are out of date. Run: node scripts/sync-cocos.mjs');
    for (const path of mismatches) console.error(`  ${path}`);
    process.exit(1);
  }
  console.log('Cocos copies match shared/.');
} else {
  mkdirSync(scriptDir, { recursive: true });
  mkdirSync(resourceDir, { recursive: true });
  for (const [path, contents] of files) writeFileSync(path, contents);
  console.log(`Synced ${files.size} files into cocos/assets.`);
}

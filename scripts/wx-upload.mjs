// Upload (and optionally preview) the Cocos wechatgame build with the official miniprogram-ci.
// Env: WX_UPLOAD_KEY (private key text), WX_APPID, WX_PROJECT_PATH, WX_VERSION, WX_DESC,
//      WX_DO_UPLOAD, WX_DO_PREVIEW, WX_QRCODE_PATH, WXCI_DIR (where miniprogram-ci is installed).
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const env = process.env;
const require = createRequire(join(env.WXCI_DIR || process.cwd(), 'package.json'));
const ci = require('miniprogram-ci');

if (!env.WX_UPLOAD_KEY) {
  console.log('WX_UPLOAD_KEY not set, nothing to do');
  process.exit(0);
}
const keyDir = mkdtempSync(join(tmpdir(), 'wxkey-'));
const privateKeyPath = join(keyDir, 'private.key');
writeFileSync(privateKeyPath, env.WX_UPLOAD_KEY.replace(/\\n/g, '\n'), { mode: 0o600 });

const project = new ci.Project({
  appid: env.WX_APPID,
  type: 'miniGame',
  projectPath: env.WX_PROJECT_PATH,
  privateKeyPath,
  ignores: ['node_modules/**/*'],
});
const setting = { es6: true, minify: false };
const version = env.WX_VERSION || '1.0.0';
const desc = (env.WX_DESC || 'CI build').split('\n')[0].slice(0, 100);
const onProgressUpdate = (t) => { if (t && t._status === 'done') console.log(t._msg || t.message || ''); };

try {
  if (env.WX_DO_UPLOAD !== 'false') {
    const res = await ci.upload({ project, version, desc, robot: 1, setting, onProgressUpdate });
    console.log('upload ok', version, JSON.stringify(res.subPackageInfo || res));
  }
  if (env.WX_DO_PREVIEW === 'true') {
    await ci.preview({
      project, desc, robot: 1, setting,
      qrcodeFormat: 'image',
      qrcodeOutputDest: env.WX_QRCODE_PATH || 'preview-qrcode.jpg',
      onProgressUpdate,
    });
    console.log('preview QR code written');
  }
} finally {
  rmSync(keyDir, { recursive: true, force: true });
}

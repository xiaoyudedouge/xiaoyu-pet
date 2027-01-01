// 版本号单一来源：windows/package.json 的 version
// 每次打包前自动把版本写进 shared/www/js/version.js 与 index.html 的「关于」页，并核对安卓清单。
// 2.9.0 起因审计意见新增：gongyi.js 不再手写 APP_VERSION（忘改会让 min_version 拿旧号比）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'windows/package.json'), 'utf8'));
const ver = String(pkg.version || '').trim();
if (!/^\d+\.\d+\.\d+$/.test(ver)) { console.error('版本号不合法：' + ver); process.exit(1); }

// 1) version.js
const vjs = path.join(ROOT, 'shared/www/js/version.js');
fs.writeFileSync(vjs, '/* 由 scripts/stamp-version.mjs 自动生成，别手改；来源 windows/package.json */\nwindow.XY_APP_VERSION = \'' + ver + '\';\n');

// 2) index.html 关于页版本文字
const idx = path.join(ROOT, 'shared/www/index.html');
let html = fs.readFileSync(idx, 'utf8');
const before = html;
html = html.replace(/(<span id="aboutVer">v)\d+\.\d+\.\d+/g, '$1' + ver);
if (html === before && before.indexOf('v' + ver) < 0) {
  console.warn('index.html 没找到 aboutVer 的「vX.Y.Z」版本文字，跳过替换');
}
fs.writeFileSync(idx, html);

// 3) 安卓清单核对（打包前就报，别等 apk 自检）
const manPath = path.join(ROOT, 'android/app/AndroidManifest.xml');
if (fs.existsSync(manPath)) {
  const man = fs.readFileSync(manPath, 'utf8');
  const m = man.match(/android:versionName="([^"]+)"/);
  if (m && m[1] !== ver) {
    console.error(`安卓清单 versionName=${m[1]} 与 package.json=${ver} 不一致，先改 AndroidManifest.xml`);
    process.exit(1);
  }
}
console.log('[stamp-version] ' + ver);

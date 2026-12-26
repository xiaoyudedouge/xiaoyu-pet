const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 800, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.__depth = [];
    window.AndroidBridge = { hasAccess: () => true, getOrientation: () => 'portrait', httpAsync: () => {},
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      setUiDepth: (n) => { window.__depth.push(n); } };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  await new Promise(r => setTimeout(r, 600));
  const d0 = await p.evaluate(() => window.__depth.slice(-1)[0]);
  await p.evaluate(() => document.getElementById('btnSet').click());
  await new Promise(r => setTimeout(r, 300));
  const d1 = await p.evaluate(() => window.__depth.slice(-1)[0]);
  await p.evaluate(() => window.__onBack());
  await new Promise(r => setTimeout(r, 300));
  const d2 = await p.evaluate(() => window.__depth.slice(-1)[0]);
  const cls = await p.evaluate(() => document.getElementById('panel').className);
  await p.screenshot({ path: 'shot_depth.png' });
  console.log(JSON.stringify({ d0, d1, d2, cls, errs }));
  await b.close();
})();

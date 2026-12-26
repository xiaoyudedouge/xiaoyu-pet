const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 400, height: 820, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => false, getOrientation: () => 'portrait', httpAsync: () => {}, tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {} };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 600));
  const cls = await p.evaluate(() => document.body.className);
  const blur = await p.evaluate(() => getComputedStyle(document.getElementById('bar')).backdropFilter);
  await p.screenshot({ path: 'shot_lite.png' });
  await p.setViewport({ width: 820, height: 400, deviceScaleFactor: 2 });
  await new Promise(r => setTimeout(r, 500));
  const cls2 = await p.evaluate(() => document.body.className);
  await p.screenshot({ path: 'shot_land.png' });
  console.log(JSON.stringify({ cls, blur, cls2, errs }));
  await b.close();
})();

const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 780, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => true, getOrientation: () => 'portrait', httpAsync: () => {},
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {}, openQQGroup: () => {} };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  const t0 = Date.now();
  await new Promise(r => setTimeout(r, 9500));
  const froze = await p.evaluate(() => document.body.classList.contains('still'));
  await p.mouse.click(200, 400);
  await new Promise(r => setTimeout(r, 300));
  const woke = await p.evaluate(() => !document.body.classList.contains('still'));
  await p.evaluate(() => { document.getElementById('btnSet').click(); document.querySelector('.tabs button[data-tab="about"]').click(); });
  await new Promise(r => setTimeout(r, 500));
  await p.evaluate(() => document.querySelector('.pbody').scrollTop = 620);
  await new Promise(r => setTimeout(r, 200));
  await p.screenshot({ path: 'shot_still.png' });
  console.log(JSON.stringify({ froze, woke, errs, ms: Date.now() - t0 }));
  await b.close();
})();

const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 800, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  let called = null;
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => true, getOrientation: () => 'portrait', httpAsync: () => {},
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      setOnlyDesktop: (v) => { window.__od = v; } };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  await p.evaluate(() => { document.getElementById('btnSet').click(); document.querySelector('.tabs button[data-tab="act"]').click(); });
  await new Promise(r => setTimeout(r, 500));
  await p.evaluate(() => document.querySelector('.pbody').scrollTop = 520);
  await new Promise(r => setTimeout(r, 200));
  await p.screenshot({ path: 'shot_od.png' });
  const before = await p.evaluate(() => document.getElementById('swOnlyDesktop').classList.contains('on'));
  await p.evaluate(() => document.getElementById('swOnlyDesktop').click());
  await new Promise(r => setTimeout(r, 300));
  const after = await p.evaluate(() => document.getElementById('swOnlyDesktop').classList.contains('on'));
  console.log(JSON.stringify({ before, after, od: await p.evaluate(() => window.__od), errs }));
  await b.close();
})();

const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 800, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => true, getOrientation: () => 'portrait', httpAsync: () => {},
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {} };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  await new Promise(r => setTimeout(r, 1800));
  const noPanel = await p.evaluate(() => window.__onBack());
  await p.evaluate(() => document.getElementById('btnSet').click());
  await new Promise(r => setTimeout(r, 300));
  const withPanel = await p.evaluate(() => window.__onBack());
  const closed = await p.evaluate(() => document.getElementById('panel').classList.contains('hidden'));
  await p.evaluate(() => { document.getElementById('btnSet').click(); document.querySelector('.tabs button[data-tab="about"]').click(); });
  await new Promise(r => setTimeout(r, 1400));
  const fpsTxt = await p.evaluate(() => document.getElementById('fpsLine').textContent);
  await p.evaluate(() => document.querySelector('.pbody').scrollTop = 900);
  await new Promise(r => setTimeout(r, 200));
  await p.screenshot({ path: 'shot_back.png' });
  console.log(JSON.stringify({ noPanel, withPanel, closed, fpsTxt, errs }));
  await b.close();
})();

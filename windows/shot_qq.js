const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 780, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => false, getOrientation: () => 'portrait', httpAsync: () => {},
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      openQQGroup: (c) => { window.__qq = c; }, copyText: (t) => { window.__cp = t; } };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => { document.getElementById('btnSet').click(); document.querySelector('.tabs button[data-tab="about"]').click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => { document.getElementById('qqJoin').click(); });
  await new Promise(r => setTimeout(r, 300));
  const qq = await p.evaluate(() => window.__qq);
  await p.evaluate(() => { document.querySelector('.pbody').scrollTop = 400; });
  await new Promise(r => setTimeout(r, 200));
  await p.screenshot({ path: 'shot_qq.png' });
  console.log(JSON.stringify({ qq, errs }));
  await b.close();
})();

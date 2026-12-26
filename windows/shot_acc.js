const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 400, height: 820, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  // 假装是安卓：没有无障碍权限
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = {
      platform: () => 'android',
      hasAccess: () => false,
      openAccessSettings: () => { window.__opened = true; },
      httpAsync: () => {}, tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      vibe: 0
    };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 700));
  await p.screenshot({ path: 'shot_acc_tip.png' });
  const tip = await p.evaluate(() => document.getElementById('accTip').className);
  await p.evaluate(() => { document.getElementById('btnSet')?.click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => { document.getElementById('accOpen').click(); });
  await new Promise(r => setTimeout(r, 300));
  const opened = await p.evaluate(() => !!window.__opened);
  const state = await p.evaluate(() => ({ box: getComputedStyle(document.getElementById('accBox')).display, s: document.getElementById('accState').textContent }));
  await p.screenshot({ path: 'shot_acc_panel.png' });
  console.log(JSON.stringify({ tip, opened, state, errs: errs.slice(0, 5) }));
  await b.close();
})();

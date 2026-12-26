const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 620, height: 720, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => {
    document.getElementById('welcomeStart')?.click();
    document.getElementById('openPanel')?.click();
  });
  await new Promise(r => setTimeout(r, 400));
  // 切到动作页，把大小拖到 380
  await p.evaluate(() => {
    document.querySelectorAll('.tabs button').forEach(b => { if (b.dataset.tab === 'act') b.click(); });
    const sr = document.getElementById('sizeRange');
    sr.value = 380; sr.dispatchEvent(new Event('input'));
  });
  await new Promise(r => setTimeout(r, 700));
  const r1 = await p.evaluate(() => ({ size: document.getElementById('sizeVal').textContent, h: document.getElementById('pet').style.height }));
  await p.screenshot({ path: 'shot_size.png' });
  // 切到大脑页，点刷新（必然失败，看降级文案）
  await p.evaluate(() => {
    document.querySelectorAll('.tabs button').forEach(b => { if (b.dataset.tab === 'brain') b.click(); });
    document.getElementById('convRefresh').click();
  });
  await new Promise(r => setTimeout(r, 1500));
  const r2 = await p.evaluate(() => document.getElementById('convHint').textContent);
  await p.screenshot({ path: 'shot_conv.png' });
  console.log(JSON.stringify({ r1, r2, errs }));
  await b.close();
})();

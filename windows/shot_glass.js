const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 760, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html') + '?app=1', { waitUntil: 'load' });
  await p.evaluate(() => { document.body.classList.add('app'); document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: 'shot_glass_pet.png' });
  await p.evaluate(() => { document.getElementById('btnSet')?.click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: 'shot_glass_panel.png' });
  // 自动找本机 DSH（本机 8000 起的是插件）
  await p.evaluate(() => { document.getElementById('aiFind').click(); });
  for (let i = 0; i < 12; i++) await new Promise(r => setTimeout(r, 500));
  const out = await p.evaluate(() => document.getElementById('aiTestOut').textContent);
  const vals = await p.evaluate(() => ({ base: document.getElementById('apiBase').value, model: document.getElementById('apiModel').value }));
  await p.screenshot({ path: 'shot_glass_find.png' });
  console.log(JSON.stringify({ out, vals, errs }));
  await b.close();
})();

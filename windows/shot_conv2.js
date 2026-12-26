const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 700, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 500));
  await p.evaluate(() => {
    document.getElementById('btnSet')?.click();
    document.querySelectorAll('.tabs button').forEach(b => { if (b.dataset.tab === 'brain') b.click(); });
  });
  await new Promise(r => setTimeout(r, 300));
  await p.evaluate(() => { document.getElementById('convBtn').click(); });
  await new Promise(r => setTimeout(r, 300));
  await p.screenshot({ path: 'shot_combo.png' });
  await p.evaluate(() => { document.getElementById('convBtn').click(); document.getElementById('aiTest').click(); });
  await new Promise(r => setTimeout(r, 4000));
  const out = await p.evaluate(() => document.getElementById('aiTestOut').textContent);
  console.log(JSON.stringify({ out, errs }));
  await b.close();
})();

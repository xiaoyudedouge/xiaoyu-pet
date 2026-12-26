const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 540, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 600));
  await p.screenshot({ path: 'shot_video.png' });
  await p.evaluate(() => { Pet.setSkin('model'); Pet.say('这是本鱼的建模版，立体吧。'); });
  await new Promise(r => setTimeout(r, 1500));
  await p.screenshot({ path: 'shot_model.png' });
  // 模拟拖动：调用 dragStart / dragEnd 兜底路径（浏览器没有原生桥，应不影响）
  await p.evaluate(async () => { Bridge.dragStart(); await new Promise(r=>setTimeout(r,120)); const r2 = await Bridge.dragEnd(); });
  console.log(JSON.stringify(errs));
  await b.close();
})();

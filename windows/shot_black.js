const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 800, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  // 模拟 JS 崩掉：不注入 AndroidBridge，且让 app.js 抛错
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1200));
  const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await p.screenshot({ path: 'shot_black.png' });
  console.log(JSON.stringify({ bg, errs }));
  await b.close();
})();

const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 760, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => false, openBrowser: (u) => { window.__u = u; }, httpAsync: () => {} };
  });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => { document.getElementById('btnChat').click(); });
  await new Promise(r => setTimeout(r, 300));
  await p.evaluate(() => { document.getElementById('webQ').value = '三角洲行动 大肥鱼'; document.getElementById('webGo').click(); });
  await new Promise(r => setTimeout(r, 400));
  const u = await p.evaluate(() => window.__u);
  await p.screenshot({ path: 'shot_web.png' });
  // 浏览器页面的工具栏（webview 在 Chrome 里不渲染，只看布局）
  const p2 = await b.newPage();
  await p2.setViewport({ width: 1020, height: 740 });
  const errs2 = [];
  p2.on('pageerror', e => errs2.push(String(e)));
  await p2.goto('file://' + path.join(__dirname, 'www', 'browser.html') + '?url=' + encodeURIComponent('https://www.google.com/'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 800));
  await p2.screenshot({ path: 'shot_webbar.png' });
  console.log(JSON.stringify({ u, errs, errs2 }));
  await b.close();
})();

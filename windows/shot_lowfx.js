const puppeteer = require('puppeteer'); const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 400, height: 830, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.AndroidBridge = { hasAccess: () => false, getClickThrough: () => true, setClickThrough: () => {}, httpAsync: () => {}, setPetPx: () => {} };
  });
  await p.goto('file://' + path.join(__dirname,'www','index.html'), { waitUntil: 'load' });
  await p.evaluate(() => { document.getElementById('welcomeOk')?.click(); });
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: 'shot_lowfx_pet.png' });
  await p.evaluate(() => { document.getElementById('btnAct').click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: 'shot_lowfx_act.png' });
  const cls = await p.evaluate(() => document.body.className);
  console.log(JSON.stringify({ cls, errs }));
  await b.close();
})();

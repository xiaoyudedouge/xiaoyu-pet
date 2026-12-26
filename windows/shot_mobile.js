const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => {
    const w = document.getElementById('welcome'); if (w) w.classList.add('hidden');
    const btn = document.getElementById('welcomeStart'); if (btn) btn.click();
    document.body.classList.add('app');
    try { localStorage.setItem('xy_pet_name', '小鱼'); } catch (e) {}
    if (window.Pet && Pet.say) Pet.say('本鱼下桌面了，去别的App也能看见我。');
  });
  await new Promise(r => setTimeout(r, 1200));
  await p.screenshot({ path: 'shot_mobile.png' });
  console.log('ERRORS:', JSON.stringify(errs));
  await b.close();
})();

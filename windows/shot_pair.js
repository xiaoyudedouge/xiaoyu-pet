const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 540, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.evaluateOnNewDocument(() => {
    window.NativeBridge = {
      platform: 'windows', getConfig: () => ({}), saveConfig: () => {},
      http: () => Promise.resolve({ ok:false, status:0, text:'' }), httpAsync: () => {},
      moveWindow: () => {}, dragStart: () => Promise.resolve({}), dragEnd: () => Promise.resolve({}),
      setIgnoreMouse: () => {}, setWindowSize: () => {}, getWindowBounds: () => ({x:0,y:0,width:420,height:540}),
      speak: () => {}, stopSpeak: () => {}, startASR: () => {}, stopASR: () => {},
      on: () => {}, openUrl: () => {}, quit: () => {}, openQQGroup: () => {}
    };
  });
  await p.goto('file://' + path.join('/home/user/Doubao/chats/38413266680638501/小鱼陪你打游戏/windows', 'www', 'index.html'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 800));
  await p.evaluate(() => { document.getElementById('welcome').classList.add('hidden'); document.getElementById('panel').classList.remove('hidden'); const t=document.querySelector('.tabs button[data-tab="ai"]'); if(t) t.click(); });
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => { const pill=document.querySelector('#connPills .pill[data-conn="pair"]'); if(pill) pill.click(); });
  await new Promise(r => setTimeout(r, 400));
  const state = await p.evaluate(() => ({
    pairPill: !!document.querySelector('#connPills .pill[data-conn="pair"]'),
    boxVisible: !document.getElementById('pairBox').classList.contains('hidden'),
    placeholder: document.getElementById('pairCode')?.placeholder,
    out: document.getElementById('pairOut')?.textContent?.slice(0,40)
  }));
  await p.screenshot({ path: 'shot_pair.png' });
  console.log(JSON.stringify({ state, errs: errs.slice(0,4) }));
  await b.close();
})();

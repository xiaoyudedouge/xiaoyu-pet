/* 回归验证：透明底（黑边）+ 拖动链路 */
const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 540, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));

  await p.evaluateOnNewDocument(() => {
    window.__log = [];
    window.NativeBridge = {
      platform: 'windows',
      getConfig: () => ({}),
      saveConfig: () => {},
      http: () => Promise.resolve({ ok: false, status: 0, text: '' }),
      httpAsync: () => {},
      moveWindow: (dx, dy) => { window.__log.push(['moveWindow', dx, dy]); },
      dragStart: () => { window.__log.push(['dragStart']); return Promise.resolve({ ok: true, moved: 0 }); },
      dragEnd: () => { window.__log.push(['dragEnd']); return Promise.resolve({ moved: 12 }); },
      setIgnoreMouse: f => { window.__log.push(['ignore', !!f]); },
      setWindowSize: () => {},
      getWindowBounds: () => ({ x: 0, y: 0, width: 420, height: 540 }),
      speak: () => {}, stopSpeak: () => {},
      startASR: () => {}, stopASR: () => {},
      on: () => {}, openUrl: () => {}, quit: () => {}, openQQGroup: () => {}
    };
  });

  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 900));

  const w0 = await p.evaluate(() => { const w=document.getElementById('welcome'); return { cls:w.className, disp:getComputedStyle(w).display, isDesktop: window.Bridge.isDesktop, hasSetIgnore: typeof window.Bridge.setIgnoreMouse }; });
  await p.evaluate(() => { document.getElementById('welcome').classList.add('hidden'); });
  const bg = await p.evaluate(() => ({
    html: getComputedStyle(document.documentElement).backgroundColor,
    body: getComputedStyle(document.body).backgroundColor,
    desk: document.body.classList.contains('desk'),
    bar: document.getElementById('bar') ? getComputedStyle(document.getElementById('bar')).display : 'none'
  }));

  // 模拟「鼠标在窗口外 → 一步跳到鱼身 → 立刻按下拖动」
  const box = await p.evaluate(() => {
    const r = document.getElementById('pet').getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  await p.mouse.move(3, 3);
  await new Promise(r => setTimeout(r, 420));      // 让穿透先开启
  await p.mouse.move(box.x, box.y);                // 一步到鱼身
  await p.mouse.down();                            // 立刻按下
  await new Promise(r => setTimeout(r, 120));
  await p.mouse.move(box.x + 45, box.y + 12);
  await p.mouse.up();
  await new Promise(r => setTimeout(r, 250));

  const log = await p.evaluate(() => window.__log);
  await p.screenshot({ path: 'shot_fix_alpha.png', omitBackground: true });

  console.log(JSON.stringify({
    bg, w0,
    dragStartCalled: log.some(l => l[0] === 'dragStart'),
    dragEndCalled: log.some(l => l[0] === 'dragEnd'),
    ignoreSeq: log.filter(l => l[0] === 'ignore').map(l => l[1]),
    errs: errs.slice(0, 5)
  }));
  await b.close();
})();

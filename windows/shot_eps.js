const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 900, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));

  await p.evaluateOnNewDocument(() => {
    const CONV = {
      '8000': [{ id: 'convA1', title: '三角洲攻略' }, { id: 'convA2', title: '写代码' }],
      '8080': [{ id: 'convB1', title: '手机上的闲聊' }]
    };
    window.AndroidBridge = {
      platform: 'android',
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      hasAccess: () => true, getOrientation: () => 'portrait',
      localIps: () => JSON.stringify(['127.0.0.1']),
      httpAsync: (url, method, headersJson, body, timeout, id) => {
        setTimeout(() => {
          const port = (/:(8000|8080)\b/.exec(url) || [])[1];
          if (!port) return window.__nativeHttpResult(id, JSON.stringify({ status: 0, text: '', error: 'no' }));
          if (/\/pet\/info$/.test(url)) {
            return window.__nativeHttpResult(id, JSON.stringify({ status: 200, text: JSON.stringify({
              ok: true, name: port === '8000' ? '小鱼 DSH 插件' : '手机 DSHA', base: `http://127.0.0.1:${port}/v1`, model: 'deepseek-chat' }) }));
          }
          if (/\/conversations$/.test(url)) {
            return window.__nativeHttpResult(id, JSON.stringify({ status: 200, text: JSON.stringify({ data: CONV[port] }) }));
          }
          if (/\/v1\/models$/.test(url)) {
            return window.__nativeHttpResult(id, JSON.stringify({ status: 200, text: JSON.stringify({ object: 'list', data: [{ id: 'deepseek-chat' }] }) }));
          }
          if (/chat\/completions$/.test(url)) {
            return window.__nativeHttpResult(id, JSON.stringify({ status: 200, text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: '在。' } }] }) }));
          }
          window.__nativeHttpResult(id, JSON.stringify({ status: 404, text: '{}' }));
        }, 20);
      }
    };
  });

  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  await new Promise(r => setTimeout(r, 900));
  await p.evaluate(() => document.getElementById('btnSet').click());
  await new Promise(r => setTimeout(r, 200));
  await p.evaluate(() => document.querySelector('.tabs button[data-tab="ai"]').click());
  await new Promise(r => setTimeout(r, 250));

  // 识别手机 DSHA（命中 8000）
  await p.evaluate(() => document.querySelector('#connPills .pill[data-conn="phone"]').click());
  await new Promise(r => setTimeout(r, 2200));

  // 手动加第二个端点 8080，并切过去
  await p.evaluate(() => { document.getElementById('epAddInput').value = 'http://127.0.0.1:8080/v1'; document.getElementById('epAdd').click(); });
  await new Promise(r => setTimeout(r, 300));
  const rows1 = await p.evaluate(() => [...document.querySelectorAll('#epList .ep')].map(e => ({
    label: e.querySelector('.epName').textContent,
    base: e.querySelector('.epBase').textContent,
    conv: e.querySelector('.epConvBtn').textContent
  })));

  // 给 8000 绑 convA1
  await p.evaluate(() => {
    const row = [...document.querySelectorAll('#epList .ep')].find(e => /8000/.test(e.textContent));
    row.querySelector('.epConvBtn').click();
  });
  await new Promise(r => setTimeout(r, 600));
  await p.evaluate(() => {
    const it = [...document.querySelectorAll('#epPop .item[data-id]')].find(x => x.dataset.id === 'convA1');
    it.click();
  });
  await new Promise(r => setTimeout(r, 300));

  // 切到 8080，绑 convB1
  await p.evaluate(() => {
    const row = [...document.querySelectorAll('#epList .ep')].find(e => /8080/.test(e.textContent));
    row.querySelector('[data-act="use"]').click();
  });
  await new Promise(r => setTimeout(r, 1500));
  await p.evaluate(() => {
    const row = [...document.querySelectorAll('#epList .ep')].find(e => /8080/.test(e.textContent));
    row.querySelector('.epConvBtn').click();
  });
  await new Promise(r => setTimeout(r, 600));
  await p.evaluate(() => {
    const it = [...document.querySelectorAll('#epPop .item[data-id]')].find(x => x.dataset.id === 'convB1');
    it.click();
  });
  await new Promise(r => setTimeout(r, 300));

  const afterB = await p.evaluate(() => ({ base: CFG.apiBase, dshConv: CFG.dshConv, map: CFG.convMap }));

  // 切回 8000，检查会话自动换回 convA1（不串台）
  await p.evaluate(() => {
    const row = [...document.querySelectorAll('#epList .ep')].find(e => /8000/.test(e.textContent));
    row.querySelector('[data-act="use"]').click();
  });
  await new Promise(r => setTimeout(r, 1500));
  const afterA = await p.evaluate(() => ({ base: CFG.apiBase, dshConv: CFG.dshConv }));

  const rows2 = await p.evaluate(() => [...document.querySelectorAll('#epList .ep')].map(e => ({
    label: e.querySelector('.epName').textContent,
    conv: e.querySelector('.epConvBtn').textContent,
    cur: e.classList.contains('cur')
  })));

  await p.evaluate(() => document.querySelector('.pbody').scrollTop = 420);
  await new Promise(r => setTimeout(r, 250));
  await p.screenshot({ path: 'shot_eps.png' });

  console.log(JSON.stringify({ rows1, afterB, afterA, rows2, errs }, null, 2));
  await b.close();
})();

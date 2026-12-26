const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 820, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push('console:' + m.text()); });

  // 模拟安卓桥：httpAsync 走真实 fetch（能打到 127.0.0.1:8000 上的假 DSH），
  // 另外把 api.deepseek.com 的余额接口伪造掉，方便测“登录成功”。
  await p.evaluateOnNewDocument(() => {
    let seq = 0;
    window.AndroidBridge = {
      platform: 'android',
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      hasAccess: () => true, getOrientation: () => 'portrait',
      localIps: () => JSON.stringify(['127.0.0.1']),
      lanScanAsync: (ports, to, id) => {
        // 假装扫到本机 8000
        setTimeout(() => window.__nativeScanResult(id, JSON.stringify({ hosts: ['127.0.0.1:8000'], localIps: ['127.0.0.1'] })), 30);
      },
      httpAsync: (url, method, headersJson, body, timeout, id) => {
        (async () => {
          if (url.indexOf('api.deepseek.com/user/balance') >= 0) {
            const h = JSON.parse(headersJson || '{}');
            const ok = (h.Authorization || '') === 'Bearer sk-testkey1234567890abcdef';
            const out = ok
              ? { status: 200, text: JSON.stringify({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '42.50', granted_balance: '0', topped_up_balance: '42.50' }] }) }
              : { status: 401, text: JSON.stringify({ error: { message: 'Authentication Fails' } }) };
            return window.__nativeHttpResult(id, JSON.stringify(out));
          }
          try {
            const r = await fetch(url, {
              method: method || 'GET',
              headers: JSON.parse(headersJson || '{}'),
              body: (method && method !== 'GET' && body) ? body : undefined
            });
            const text = await r.text();
            window.__nativeHttpResult(id, JSON.stringify({ status: r.status, text }));
          } catch (e) {
            window.__nativeHttpResult(id, JSON.stringify({ status: 0, text: '', error: String(e) }));
          }
        })();
      }
    };
  });

  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  await new Promise(r => setTimeout(r, 1200));

  // 打开设置 → 大脑
  await p.evaluate(() => document.getElementById('btnSet').click());
  await new Promise(r => setTimeout(r, 200));
  await p.evaluate(() => document.querySelector('.tabs button[data-tab="ai"]').click());
  await new Promise(r => setTimeout(r, 300));

  const ui = await p.evaluate(() => ({
    hasConnPills: !!document.getElementById('connPills'),
    hasDsBox: !!document.getElementById('dsBox'),
    acct: document.getElementById('acctLine').textContent
  }));

  // 1) 识别手机 DSHA
  await p.evaluate(() => document.querySelector('#connPills .pill[data-conn="phone"]').click());
  await new Promise(r => setTimeout(r, 2500));
  const phone = await p.evaluate(() => ({
    out: document.getElementById('scanOut').textContent,
    base: document.getElementById('apiBase').value,
    model: document.getElementById('apiModel').value,
    acct: document.getElementById('acctLine').textContent
  }));

  // 2) DeepSeek 登录（错误 Key）
  await p.evaluate(() => document.querySelector('#connPills .pill[data-conn="deepseek"]').click());
  await new Promise(r => setTimeout(r, 200));
  await p.evaluate(() => { document.getElementById('dsKey').value = 'sk-wrongkey000000000000'; document.getElementById('dsLoginBtn').click(); });
  await new Promise(r => setTimeout(r, 1500));
  const bad = await p.evaluate(() => document.getElementById('scanOut').textContent);

  // 3) DeepSeek 登录（正确 Key）
  await p.evaluate(() => { document.getElementById('dsKey').value = 'sk-testkey1234567890abcdef'; document.getElementById('dsLoginBtn').click(); });
  await new Promise(r => setTimeout(r, 1500));
  const good = await p.evaluate(() => ({
    out: document.getElementById('scanOut').textContent,
    base: document.getElementById('apiBase').value,
    acct: document.getElementById('acctLine').textContent,
    model: document.getElementById('apiModel').value
  }));
  await p.screenshot({ path: 'shot_conn.png', fullPage: false });
  await p.evaluate(() => document.querySelector('.pbody').scrollTop = 0);
  await p.screenshot({ path: 'shot_conn_top.png' });

  // 4) 识别电脑 DSH（局域网）—— 走 lanScanAsync mock
  await p.evaluate(() => document.querySelector('#connPills .pill[data-conn="pc"]').click());
  await new Promise(r => setTimeout(r, 3000));
  const pc = await p.evaluate(() => ({ out: document.getElementById('scanOut').textContent, acct: document.getElementById('acctLine').textContent }));

  console.log(JSON.stringify({ ui, phone, bad, good, pc, errs }, null, 2));
  await b.close();
})();

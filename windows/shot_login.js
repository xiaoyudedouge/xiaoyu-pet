const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 820, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));

  await p.evaluateOnNewDocument(() => {
    let taken = 0;
    window.AndroidBridge = {
      platform: 'android',
      tts: () => {}, ttsStop: () => {}, startASR: () => {}, stopASR: () => {},
      hasAccess: () => true, getOrientation: () => 'portrait',
      localIps: () => JSON.stringify(['127.0.0.1']),
      lanScanAsync: (a, b2, id) => setTimeout(() => window.__nativeScanResult(id, JSON.stringify({ hosts: [], localIps: ['127.0.0.1'] })), 20),
      openDsLogin: () => { window.__openedLogin = (window.__openedLogin || 0) + 1; },
      takeDsKey: () => { taken++; return taken >= 2 ? 'sk-testkey1234567890abcdef' : ''; },
      hasDsLogin: () => false,
      httpAsync: (url, method, headersJson, body, timeout, id) => {
        (async () => {
          if (url.indexOf('user/balance') >= 0) {
            const ok = /sk-testkey1234567890abcdef/.test(headersJson || '');
            return window.__nativeHttpResult(id, JSON.stringify(ok
              ? { status: 200, text: JSON.stringify({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '18.20' }] }) }
              : { status: 401, text: '{}' }));
          }
          try {
            const r = await fetch(url, { method: method || 'GET', headers: JSON.parse(headersJson || '{}') });
            window.__nativeHttpResult(id, JSON.stringify({ status: r.status, text: await r.text() }));
          } catch (e) { window.__nativeHttpResult(id, JSON.stringify({ status: 0, text: '', error: String(e) })); }
        })();
      }
    };
  });

  await p.goto('file://' + path.join(__dirname, 'www', 'index.html'), { waitUntil: 'load' });
  await p.evaluate(() => document.getElementById('welcomeOk')?.click());
  await new Promise(r => setTimeout(r, 1000));
  await p.evaluate(() => document.getElementById('btnSet').click());
  await new Promise(r => setTimeout(r, 200));
  await p.evaluate(() => document.querySelector('.tabs button[data-tab="ai"]').click());
  await new Promise(r => setTimeout(r, 250));

  const layout = await p.evaluate(() => ({
    acctBtn: !!document.getElementById('dsAccountLogin'),
    keyBtn: !!document.getElementById('dsLoginBtn'),
    keyInput: !!document.getElementById('dsKey'),
    dsBoxHidden: document.getElementById('dsBox').classList.contains('hidden')
  }));

  await p.evaluate(() => document.querySelector('#connPills .pill[data-conn="deepseek"]').click());
  await new Promise(r => setTimeout(r, 250));
  await p.evaluate(() => document.getElementById('dsAccountLogin').click());
  await new Promise(r => setTimeout(r, 3000));

  const res = await p.evaluate(() => ({
    opened: window.__openedLogin || 0,
    out: document.getElementById('scanOut').textContent,
    base: document.getElementById('apiBase').value,
    key: document.getElementById('dsKey').value.slice(0, 10) + '…',
    acct: document.getElementById('acctLine').textContent
  }));

  await p.screenshot({ path: 'shot_login.png' });
  console.log(JSON.stringify({ layout, res, errs }, null, 2));
  await b.close();
})();

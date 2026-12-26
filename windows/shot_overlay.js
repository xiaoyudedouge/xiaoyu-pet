const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const run = async (q) => {
    const p = await b.newPage();
    await p.setViewport({ width: 412, height: 800, deviceScaleFactor: 1 });
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.evaluateOnNewDocument(() => {
      window.__asr = 0; window.__tts = 0; window.__clip = 0;
      window.AndroidBridge = { hasAccess: () => true, getOrientation: () => 'portrait', httpAsync: () => {},
        tts: () => { window.__tts++; }, ttsStop: () => {}, startASR: () => { window.__asr++; }, stopASR: () => {},
        startClipboardWatch: () => { window.__clip++; }, danmuBridge: () => {}, setUiDepth: () => {} };
    });
    await p.goto('file://' + path.join(__dirname, 'www', 'index.html' + q), { waitUntil: 'load' });
    await new Promise(r => setTimeout(r, 1500));
    const st = await p.evaluate(() => ({ asr: window.__asr, tts: window.__tts, clip: window.__clip }));
    await p.close();
    return { q, ...st, errs };
  };
  console.log(JSON.stringify([await run(''), await run('?overlay=1')]));
  await b.close();
})();

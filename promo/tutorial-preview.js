// 抽几帧做排版自检
const puppeteer = require('../windows/node_modules/puppeteer');
const path = require('path');
const fs = require('fs');

const TIMES = [12.0, 13.4, 17.0];
const OUT = path.join(__dirname, 'preview');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'tutorial.html'), { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.READY === true', { timeout: 20000 });
  await page.evaluate(async () => { await Promise.all(Array.from(document.images).map(i => i.decode().catch(() => {}))); });
  for (const t of TIMES) {
    await page.evaluate(tt => window.renderFrame(tt), t);
    await page.screenshot({ path: path.join(OUT, 'p' + String(t).replace('.', '_') + '.jpg'), type: 'jpeg', quality: 90 });
  }
  await browser.close();
  console.log('preview done');
})();

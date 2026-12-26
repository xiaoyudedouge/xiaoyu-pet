// 教程视频逐帧渲染，输出到 tutorial-frames/
const puppeteer = require('../windows/node_modules/puppeteer');
const fs = require('fs');
const path = require('path');

const FPS = 24;
const DUR = 40.0;
const OUT = path.join(__dirname, 'tutorial-frames');

(async () => {
  if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'tutorial.html'), { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.READY === true', { timeout: 20000 });
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.images).map(i => i.decode().catch(() => {})));
  });

  const total = Math.round(FPS * DUR);
  for (let i = 0; i < total; i++) {
    const t = i / FPS;
    await page.evaluate(tt => window.renderFrame(tt), t);
    await page.screenshot({ path: path.join(OUT, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    if (i % 96 === 0) process.stdout.write(`帧 ${i}/${total}\n`);
  }
  await browser.close();
  console.log('完成，共 ' + total + ' 帧');
})();

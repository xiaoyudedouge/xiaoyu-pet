const { app, BrowserWindow, ipcMain, Tray, Menu, screen, shell, clipboard, nativeImage, Notification, session } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { spawn, spawnSync } = require('child_process');
const os = require('os');
const net = require('net');

const isWin = process.platform === 'win32';
const isMac = process.platform === 'darwin';
let loginWin = null;
let win = null, tray = null, sapi = null, danmuServer = null, clipTimer = null, lastClip = '';

const dataDir = () => app.getPath('userData');
const cfgPath = () => path.join(dataDir(), 'window.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch (e) { return {}; } }
function writeCfg(o) { try { fs.mkdirSync(dataDir(), { recursive: true }); fs.writeFileSync(cfgPath(), JSON.stringify(o, null, 2)); } catch (e) {} }

const W = 420, H = 540;

/* ---------- 原生层文案（托盘 / 右键菜单 / 通知 / 浏览器窗口标题） ----------
 * 跟随系统语言；界面里切了语言会通过 IPC 覆盖（xy-lang）。
 */
const L10N = {
  zh: {
    app: '小鱼陪你打游戏',
    showHide: '显示 / 隐藏', panel: '打开面板', mic: '说话（麦克风）', sleep: '让它睡觉',
    autostart: '开机自启', quit: '退出', tip: '小鱼陪你打游戏（右键可退出）',
    cut: '剪切', copy: '复制', paste: '粘贴', selectAll: '全选',
    hide: '隐藏小鱼', quitPet: '退出小鱼',
    hiddenTip: '小鱼已收到屏幕右下角的托盘。右键托盘图标 → 退出小鱼，才能完全关闭。',
    browser: '内置浏览器 · 小鱼',
  },
  hk: {
    app: '小魚陪你打遊戲',
    showHide: '顯示 / 隱藏', panel: '開啟面板', mic: '說話（麥克風）', sleep: '讓牠睡覺',
    autostart: '開機自動啟動', quit: '結束', tip: '小魚陪你打遊戲（右鍵可結束）',
    cut: '剪下', copy: '複製', paste: '貼上', selectAll: '全選',
    hide: '隱藏小魚', quitPet: '結束小魚',
    hiddenTip: '小魚已收到螢幕右下角的系統匣。右鍵系統匣圖示 → 結束小魚，才能完全關閉。',
    browser: '內置瀏覽器 · 小魚',
  },
  tw: {
    app: '小魚陪你打遊戲',
    showHide: '顯示 / 隱藏', panel: '開啟面板', mic: '說話（麥克風）', sleep: '讓牠睡覺',
    autostart: '開機自動啟動', quit: '結束', tip: '小魚陪你打遊戲（右鍵可結束）',
    cut: '剪下', copy: '複製', paste: '貼上', selectAll: '全選',
    hide: '隱藏小魚', quitPet: '結束小魚',
    hiddenTip: '小魚已在螢幕右下角的系統匣。右鍵系統匣圖示 → 結束小魚，才能完全關閉。',
    browser: '內建瀏覽器 · 小魚',
  },
  ja: {
    app: '小魚とゲームしよう',
    showHide: '表示 / 非表示', panel: 'パネルを開く', mic: '話す（マイク）', sleep: '寝かせる',
    autostart: 'Windows 起動時に開始', quit: '終了', tip: '小魚とゲームしよう（右クリックで終了）',
    cut: '切り取り', copy: 'コピー', paste: '貼り付け', selectAll: 'すべて選択',
    hide: '小魚を隠す', quitPet: '小魚を終了',
    hiddenTip: '小魚は右下のタスクトレイにいます。トレイアイコンを右クリック →「小魚を終了」で完全に閉じられます。',
    browser: '内蔵ブラウザ · 小魚',
  },
  en: {
    app: 'Xiaoyu — Your Desktop Buddy',
    showHide: 'Show / Hide', panel: 'Open panel', mic: 'Talk (microphone)', sleep: 'Put to sleep',
    autostart: 'Start with Windows', quit: 'Quit', tip: 'Xiaoyu — Your Desktop Buddy (right-click to quit)',
    cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select all',
    hide: 'Hide Xiaoyu', quitPet: 'Quit Xiaoyu',
    hiddenTip: 'Xiaoyu is in the tray at the bottom right. Right-click the tray icon → Quit Xiaoyu to close completely.',
    browser: 'Built-in browser · Xiaoyu',
  },
};
let langCode = null;
function langCodeNow() {
  if (langCode && L10N[langCode]) return langCode;
  const l = String(app.getLocale() || '').toLowerCase();
  if (l.startsWith('zh-hk') || l.startsWith('zh-mo')) return 'hk';
  if (l.includes('hant') || l.startsWith('zh-tw')) return 'tw';
  if (l.startsWith('ja')) return 'ja';
  if (l.startsWith('en')) return 'en';
  return 'zh';
}
function L(k) {
  const t = L10N[langCodeNow()] || L10N.zh;
  return t[k] != null ? t[k] : L10N.zh[k];
}
// 界面切语言 → 原生层跟着换
ipcMain.on('xy-lang', (_e, code) => {
  langCode = L10N[code] ? code : null;
  try {
    if (tray && !tray.isDestroyed()) {
      tray.destroy();
      tray = null;
      createTray();
    }
  } catch (err) { /* 忽略 */ }
  try {
    if (win && !win.isDestroyed()) win.setTitle(L('app'));
  } catch (err) { /* 忽略 */ }
});


function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  const saved = readCfg();
  let x = Number.isFinite(saved.x) ? saved.x : workArea.x + workArea.width - W - 40;
  let y = Number.isFinite(saved.y) ? saved.y : workArea.y + workArea.height - H - 10;
  // 位置校正：记住的坐标若落在所有屏幕之外（换过分辨率 / 缩放 / 拔掉副屏），
  // 会把窗口创建到看不见的地方，用户就会以为「程序打不开 / 关不掉」
  const onScreen = screen.getAllDisplays().some(d => {
    const b = d.workArea;
    return x + W > b.x + 80 && x < b.x + b.width - 80 && y + H > b.y + 40 && y < b.y + b.height - 40;
  });
  if (!onScreen) { x = workArea.x + workArea.width - W - 40; y = workArea.y + workArea.height - H - 10; }

  win = new BrowserWindow({
    width: W, height: H, x, y,
    transparent: true, frame: false, hasShadow: false,
    resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, focusable: true,
    backgroundColor: '#00000000',
    title: L('app'),
    icon: path.join(__dirname, 'www', 'assets', 'icon256.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, backgroundThrottling: false
    }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  // Windows 上 setVisibleOnAllWorkspaces 会让 DWM 对无边框透明窗口做额外合成，
  // 是「黑边/透明失效」的常见诱因；非 Windows 才需要跨虚拟桌面常驻。
  if (!isWin) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // 显式把窗口底色再置一次全透明（部分显卡驱动下构造参数会被忽略）
  try { win.setBackgroundColor('#00000000'); } catch (e) {}
  win.loadFile(path.join(__dirname, 'www', 'index.html'));

  // 页面加载完启动鼠标热区守卫（见 startMouseGuard 注释）
  win.webContents.once('did-finish-load', () => { startMouseGuard(); });

  // 位置落盘节流：拖拽/抛飞途中每 12ms 一次 setBounds，别把磁盘刷爆
  win.on('moved', () => {
    if (drag || flight) return;
    const now = Date.now();
    if (now - winPosSavedAt < 400) return;
    winPosSavedAt = now;
    saveWinPos();
  });

  // 关闭：第一次只收到托盘并明确告知出口；再次点关闭/托盘退出才真退
  win.on('close', e => {
    if (app.isQuitting) return;
    e.preventDefault();
    win.hide();
    notifyHidden();
  });
  // 右键菜单：隐藏 / 打开面板 / 退出（解决「找不到退出入口」）
  // 输入框里右键要给回剪切/复制/粘贴，不然聊天框没法用
  win.webContents.on('context-menu', (_e, params) => {
    if (params.isEditable || params.selectionText) {
      const m = Menu.buildFromTemplate([
        { role: 'cut', label: L('cut') }, { role: 'copy', label: L('copy') }, { role: 'paste', label: L('paste') },
        { type: 'separator' }, { role: 'selectAll', label: L('selectAll') }
      ]);
      m.popup({ window: win });
      return;
    }
    // 点在桌宠本体上时，由页面内菜单（XY_MENU）接管，不再叠原生兜底菜单
    if (inHotRect(params.x, params.y)) return;
    const m = Menu.buildFromTemplate([
      { label: L('panel'), click: () => { win.show(); win.webContents.send('tray', 'panel'); } },
      { label: L('hide'), click: () => win.hide() },
      { type: 'separator' },
      { label: L('quitPet'), click: () => { app.isQuitting = true; app.quit(); } }
    ]);
    m.popup({ window: win });
  });
}

let winPosSavedAt = 0;
function saveWinPos() {
  if (!win || win.isDestroyed()) return;
  try {
    const b = win.getBounds(); const o = readCfg(); o.x = b.x; o.y = b.y; writeCfg(o);
  } catch (e) {}
}

let hiddenTipShown = false;
function notifyHidden() {
  if (hiddenTipShown) return;
  hiddenTipShown = true;
  const msg = L('hiddenTip');
  try {
    if (tray) tray.displayBalloon({ title: L('app'), content: msg });
    else new Notification({ title: L('app'), body: msg }).show();
  } catch (e) {
    // 通知失败不影响主流程
  }
  if (win && !win.isDestroyed()) {
    try { win.webContents.send('toast', msg); } catch (e) {}
  }
}

function createTray() {
  const iconPath = path.join(__dirname, 'www', 'assets', 'icon256.png');
  let img = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
  try { tray = new Tray(img); } catch (e) {
    // 托盘建不出来（图标缺失 / 系统策略）时退化为任务栏入口，否则用户彻底没有退出路径
    try { if (win) win.setSkipTaskbar(false); } catch (err) {}
    return;
  }
  const menu = Menu.buildFromTemplate([
    { label: L('showHide'), click: () => win.isVisible() ? win.hide() : win.show() },
    { label: L('panel'), click: () => { win.show(); win.webContents.send('tray', 'panel'); } },
    { type: 'separator' },
    { label: L('mic'), click: () => { win.show(); win.webContents.send('tray', 'mic'); } },
    { label: L('sleep'), click: () => { win.show(); win.webContents.send('tray', 'sleep'); } },
    { type: 'separator' },
    { label: L('autostart'), type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (mi) => app.setLoginItemSettings({ openAtLogin: mi.checked }) },
    { label: L('quit'), click: () => { app.isQuitting = true; app.quit(); } }
  ]);
  tray.setToolTip(L('tip'));
  tray.setContextMenu(menu);
  tray.on('click', () => win.isVisible() ? win.hide() : win.show());
}

/* ---------------- IPC ---------------- */
ipcMain.handle('http', async (_e, { url, method = 'GET', headers = {}, body = null, timeout = 60000 }) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { method, headers, body, signal: ctrl.signal });
    const text = await r.text();
    const arr = r.headers.get('content-type') || '';
    if (arr.includes('application/octet-stream') || arr.includes('audio')) {
      return { status: r.status, text: Buffer.from(text, 'binary').toString('base64'), binary: true };
    }
    return { status: r.status, text };
  } catch (e) {
    return { status: 0, text: '', error: e.message };
  } finally { clearTimeout(t); }
});

/* ---------- 局域网探测：电脑自己有没有 DSH、局域网里还有没有别的 ---------- */

// —— 屏幕信息：分辨率 / 缩放 / 多显示器 / 主屏工作区 ——
ipcMain.handle('app:locale', () => app.getLocale())

ipcMain.handle('screen:info', () => {
  try {
    const { screen } = require('electron');
    const all = screen.getAllDisplays().map((d) => ({
      id: d.id,
      width: d.size.width,
      height: d.size.height,
      scaleFactor: d.scaleFactor,
      workWidth: d.workAreaSize.width,
      workHeight: d.workAreaSize.height,
      primary: d.id === screen.getPrimaryDisplay().id,
    }));
    const p = screen.getPrimaryDisplay();
    return {
      width: p.size.width,
      height: p.size.height,
      availWidth: p.workAreaSize.width,
      availHeight: p.workAreaSize.height,
      dpr: p.scaleFactor,
      count: all.length,
      displays: all,
      platform: 'windows',
      lang: app.getLocale(),
      theme: 'system',
    };
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('localIps', () => {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const a of ifs[name] || []) {
      if (a.family === 'IPv4' && !a.internal && !String(a.address).startsWith('169.254.')) out.push(a.address);
    }
  }
  return out;
});

function tcpPing(host, port, timeout) {
  return new Promise(resolve => {
    const sock = new net.Socket();
    let done = false;
    const finish = ok => {
      if (done) return; done = true;
      try { sock.destroy(); } catch (e) {}
      resolve(ok ? host + ':' + port : null);
    };
    sock.setTimeout(timeout);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    try { sock.connect(port, host); } catch (e) { finish(false); }
  });
}

ipcMain.handle('lanScan', async (_e, { ports, timeout = 350 } = {}) => {
  const locals = [];
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const a of ifs[name] || []) {
      if (a.family === 'IPv4' && !a.internal && !String(a.address).startsWith('169.254.')) locals.push(a.address);
    }
  }
  const portList = String(ports || '8000,8080').split(',').map(x => parseInt(x, 10)).filter(x => x > 0 && x < 65536);
  const hosts = [];
  let segs = 0;
  for (const ip of locals) {
    const idx = ip.lastIndexOf('.');
    if (idx <= 0) continue;
    if (++segs > 3) break;
    const pre = ip.slice(0, idx + 1);
    for (let i = 1; i <= 254; i++) hosts.push(pre + i);
  }
  const jobs = [];
  for (const h of hosts) for (const p of portList) jobs.push([h, p]);
  const hits = [];
  const CONC = 96;
  for (let i = 0; i < jobs.length; i += CONC) {
    const slice = jobs.slice(i, i + CONC);
    const res = await Promise.all(slice.map(([h, p]) => tcpPing(h, p, timeout)));
    for (const r of res) if (r) hits.push(r);
  }
  return { hosts: hits, localIps: locals };
});

ipcMain.handle('transcribe', async (_e, { base, key, model, b64 }) => {
  try {
    const buf = Buffer.from(b64, 'base64');
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: 'audio/wav' }), 'speech.wav');
    fd.append('model', model || 'whisper-1');
    fd.append('language', 'zh');
    const headers = {};
    if (key) headers['Authorization'] = 'Bearer ' + key;
    const r = await fetch(base.replace(/\/+$/, '') + '/audio/transcriptions', { method: 'POST', headers, body: fd });
    const txt = await r.text();
    try { const j = JSON.parse(txt); return { text: j.text || (j.data && j.data.text) || '' }; }
    catch (e) { return { text: (txt || '').trim() }; }
  } catch (e) { return { text: '', error: e.message }; }
});

/* ---------- 说话：内置离线语音合成（piper + 中文模型） ----------
   为什么不用系统 TTS：Chromium 的 speechSynthesis 和 Win SAPI 都依赖系统里装没装中文语音包，
   英文版 Windows / 精简系统上会静默不出声。这里把引擎和模型直接打进安装包，
   跟系统语言包彻底解耦；合成出来的 wav 交给渲染进程播。
   说明：这是通用中文音色，不做任何真人音色克隆。 */
const crypto = require('crypto');
const { pathToFileURL } = require('url');

function ttsRoot() {
  const cands = [];
  if (process.resourcesPath) cands.push(path.join(process.resourcesPath, 'tts'));   // 安装后
  cands.push(path.join(__dirname, 'tts'));                                          // 源码里直接跑
  for (const d of cands) {
    try { if (fs.existsSync(path.join(d, 'piper', 'piper.exe'))) return d; } catch (e) {}
  }
  return '';
}

let ttsChild = null;
let ttsLastError = '';

/* macOS 没有 piper.exe，改用系统自带的 say 合成、afconvert 转成 wav。
   语音优先挑中文音色（Tingting / Meijia / Sinji），没有就退回系统默认音色。 */
function runCmd(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    ttsChild = p;
    let err = '';
    p.stderr.on('data', b => { err += b.toString(); if (err.length > 3000) err = err.slice(-3000); });
    p.on('error', e => { ttsChild = null; reject(e); });
    p.on('close', code => {
      ttsChild = null;
      if (code === 0) return resolve();
      reject(new Error(err.trim() || (cmd + ' 退出码 ' + code)));
    });
  });
}

async function speakOnMac(clean, rate, wav) {
  const aiff = wav.replace(/\.wav$/, '.aiff');
  const r = Number(rate) || 1;
  const base = ['-r', String(Math.max(90, Math.min(360, Math.round(180 * r))))];
  const voices = ['Tingting', 'Meijia', 'Sinji'];
  let ok = false, lastErr = '';
  for (const v of voices) {
    try { await runCmd('say', ['-v', v, ...base, '-o', aiff, clean]); ok = true; break; }
    catch (e) { lastErr = String((e && e.message) || e); }
  }
  if (!ok) { await runCmd('say', [...base, '-o', aiff, clean]); ok = true; }
  if (!ok) throw new Error(lastErr || 'say 合成失败');
  await runCmd('afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', aiff, wav]);
  try { fs.unlinkSync(aiff); } catch (e) {}
  if (!fs.existsSync(wav) || fs.statSync(wav).size < 2000) throw new Error('say 产出为空');
}

ipcMain.handle('tts:info', () => {
  if (isMac) return { ok: true, engine: 'say', model: 'system', dir: '', lastError: ttsLastError };
  const root = ttsRoot();
  return {
    ok: !!root,
    engine: root ? 'piper' : '',
    model: root ? 'zh_CN-huayan-medium' : '',
    dir: root,
    lastError: ttsLastError,
  };
});

ipcMain.handle('tts:speak', async (_e, { text, rate = 1 } = {}) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!clean) return { ok: false, error: '没有要念的字' };
  const outDir = path.join(app.getPath('temp'), 'xiaoyu-tts');
  try { fs.mkdirSync(outDir, { recursive: true }); } catch (e) {}
  const key = crypto.createHash('sha1').update(`${rate}|${clean}`).digest('hex').slice(0, 20);
  const wav = path.join(outDir, key + '.wav');
  if (isMac) {
    try {
      if (fs.existsSync(wav) && fs.statSync(wav).size > 2000) {
        return { ok: true, url: pathToFileURL(wav).href, cached: true };
      }
      await speakOnMac(clean, rate, wav);
      ttsLastError = '';
      return { ok: true, url: pathToFileURL(wav).href };
    } catch (e) {
      ttsLastError = String((e && e.message) || e);
      return { ok: false, error: ttsLastError };
    }
  }
  const root = ttsRoot();
  if (!root) { ttsLastError = '安装目录里没有 tts/piper/piper.exe'; return { ok: false, error: ttsLastError }; }
  try {
    if (fs.existsSync(wav) && fs.statSync(wav).size > 2000) {
      return { ok: true, url: pathToFileURL(wav).href, cached: true };
    }
    const exe = path.join(root, 'piper', 'piper.exe');
    const model = path.join(root, 'voices', 'zh_CN-huayan-medium.onnx');
    if (!fs.existsSync(model)) { ttsLastError = '语音模型缺失：' + model; return { ok: false, error: ttsLastError }; }
    const args = ['--model', model, '--output_file', wav];
    const r = Number(rate) || 1;
    // piper 的 length_scale 是「语速的倒数」，越大越慢
    if (Math.abs(r - 1) > 0.01) args.push('--length_scale', String(Math.max(0.5, Math.min(2, 1 / r))));
    await new Promise((resolve, reject) => {
      const p = spawn(exe, args, { cwd: path.join(root, 'piper'), windowsHide: true });
      ttsChild = p;
      let err = '';
      p.stderr.on('data', b => { err += b.toString(); if (err.length > 3000) err = err.slice(-3000); });
      p.on('error', e => { ttsChild = null; reject(e); });
      p.on('close', code => {
        ttsChild = null;
        if (code === 0 && fs.existsSync(wav) && fs.statSync(wav).size > 2000) return resolve();
        reject(new Error(err.trim() || ('piper 退出码 ' + code)));
      });
      try { p.stdin.on('error', () => {}); } catch (e) {}
      p.stdin.end(clean + '\n');
    });
    ttsLastError = '';
    return { ok: true, url: pathToFileURL(wav).href };
  } catch (e) {
    ttsLastError = String((e && e.message) || e);
    return { ok: false, error: ttsLastError };
  }
});

ipcMain.handle('tts:stop', () => {
  try { if (ttsChild) { ttsChild.kill(); ttsChild = null; } } catch (e) {}
  return { ok: true };
});

/* ---------- 大脑：内置本地小模型（llama.cpp + Qwen3，完全跑本机，两档可选） ----------
   给没有 DSH / DSHA 的用户用：内置 llama.cpp 的 llama-server（MIT 许可）+ Qwen3 小模型（Apache-2.0）。
   两档：fast = Qwen3-0.6B（极速，约 378MB）；better = Qwen3-1.7B（好一点，约 1.03GB，中文更顺）。
   启动参数带 --reasoning-budget 0 + enable_thinking=false，不让 Qwen3 一直「想」，直接出回答。
   Linux 离线版：模型随包自带（resources/models，直接读，不用下载）；标准版：首次启用时下载到 userData/models（只下一次）；
   源码里直接跑时若 native/llm/model 有模型也当自带。之后完全本机离线推理，说话不上传任何服务器。
   启动后在 127.0.0.1:18082 提供 OpenAI 兼容接口（model = xiaoyu-local），客户端里明确标注是「本地模型」。 */
const LLM_PORT = 18082;
const LLM_MODEL_ID = 'xiaoyu-local';
const LLM_RELEASE_TAG = 'v2.9.3';   // 备份模型附件所在的 Release（安装包正常都自带模型，这里只是兜底下载源）
const LLM_TIER_ORDER = ['fast', 'better'];
const LLM_TIERS = {
  fast: {
    id: 'fast', name: 'Qwen3-0.6B', file: 'Qwen3-0.6B-Q4_K_M.gguf', size: 396705472, license: 'Apache-2.0',
    sha: 'ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a',
    urls: [
      'https://github.com/xiaoyudedouge/xiaoyu-pet/releases/download/' + LLM_RELEASE_TAG + '/xiaoyu-local-model-qwen3-0.6b-q4_k_m.gguf',
      'https://hf-mirror.com/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf',
      'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf'
    ]
  },
  better: {
    id: 'better', name: 'Qwen3-1.7B', file: 'Qwen3-1.7B-Q4_K_M.gguf', size: 1107409472, license: 'Apache-2.0',
    sha: 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897',
    urls: [
      'https://github.com/xiaoyudedouge/xiaoyu-pet/releases/download/' + LLM_RELEASE_TAG + '/xiaoyu-local-model-qwen3-1.7b-q4_k_m.gguf',
      'https://hf-mirror.com/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
      'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf'
    ]
  }
};
function llmTierOf(t) { return LLM_TIERS[t] ? t : 'fast'; }
function llmRuntimeDir() {
  if (isMac) return '';
  const sub = isWin ? 'win' : (process.platform === 'linux' ? 'linux' : '');
  if (!sub) return '';
  const exe = isWin ? 'llama-server.exe' : 'llama-server';
  const cands = [];
  if (process.resourcesPath) cands.push(path.join(process.resourcesPath, 'llm'));   // 安装后（extraResources）
  cands.push(path.join(__dirname, '..', 'native', 'llm', sub));                      // 源码里直接跑
  for (const d of cands) { try { if (fs.existsSync(path.join(d, exe))) return d; } catch (e) {} }
  return '';
}
// 安装包自带的两档模型（extraResources → resources/models）；源码里直接跑时看 native/llm/model
function llmBundledPath(t) {
  const cfg = LLM_TIERS[llmTierOf(t)];
  const cands = [];
  if (process.resourcesPath) cands.push(path.join(process.resourcesPath, 'models', cfg.file));
  cands.push(path.join(__dirname, '..', 'native', 'llm', 'model', cfg.file));
  for (const p of cands) { try { if (fs.statSync(p).size === cfg.size) return p; } catch (e) {} }
  return '';
}
function llmModelPath(t) { const b = llmBundledPath(t); if (b) return b; return path.join(dataDir(), 'models', LLM_TIERS[llmTierOf(t)].file); }

let llmChild = null, llmChildTier = '', llmPhase = 'idle', llmProgress = 0, llmError = '', llmLogTail = '', llmBusy = null;
function llmEmit(obj) {
  try { for (const w of BrowserWindow.getAllWindows()) { if (!w.isDestroyed()) w.webContents.send('llm', obj); } } catch (e) {}
}
function sha256File(p) {
  return new Promise((res, rej) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(p);
    s.on('data', d => h.update(d));
    s.on('end', () => res(h.digest('hex')));
    s.on('error', rej);
  });
}
function llmFetchTo(url, part, tier, redirects) {
  const total = tier.size;
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'User-Agent': 'xiaoyu-pet-local-model' }, timeout: 30000 }, res => {
      const sc = res.statusCode | 0;
      if (sc >= 300 && sc < 400 && res.headers.location && redirects > 0) {
        res.resume();
        let next = res.headers.location;
        try { next = new URL(next, url).toString(); } catch (e) {}
        return llmFetchTo(next, part, tier, redirects - 1).then(resolve, reject);
      }
      if (sc !== 200) { res.resume(); return reject(new Error('HTTP ' + sc)); }
      let got = 0, lastEmit = 0;
      const out = fs.createWriteStream(part);
      res.on('data', chunk => {
        got += chunk.length;
        if (Date.now() - lastEmit > 400) {
          lastEmit = Date.now();
          llmProgress = Math.min(99, Math.floor(got * 100 / total));
          llmEmit({ phase: 'download', tier: tier.id, progress: llmProgress, received: got, total: total });
        }
      });
      res.on('error', err => { try { out.destroy(); } catch (e) {} reject(err); });
      out.on('finish', () => resolve(got));
      out.on('error', reject);
      res.pipe(out);
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
  });
}
async function llmEnsureModel(tier) {
  if (llmBundledPath(tier.id)) return true;
  const mp = llmModelPath(tier.id);
  try {
    const st = fs.statSync(mp);
    if (st.size === tier.size && (await sha256File(mp)) === tier.sha) return true;
    fs.unlinkSync(mp);
  } catch (e) {}
  fs.mkdirSync(path.dirname(mp), { recursive: true });
  const part = mp + '.part';
  let lastErr = '';
  for (const u of tier.urls) {
    try {
      llmPhase = 'download'; llmProgress = 0; llmError = '';
      llmEmit({ phase: 'download', tier: tier.id, progress: 0, url: u, total: tier.size });
      try { fs.unlinkSync(part); } catch (e) {}
      const got = await llmFetchTo(u, part, tier, 5);
      if (got !== tier.size) throw new Error('下载不完整（' + got + ' 字节）');
      if ((await sha256File(part)) !== tier.sha) throw new Error('文件校验没通过');
      fs.renameSync(part, mp);
      llmProgress = 100;
      return true;
    } catch (e) {
      lastErr = String((e && e.message) || e);
      try { fs.unlinkSync(part); } catch (_) {}
    }
  }
  throw new Error('本地模型下载失败：' + lastErr);
}
function llmHealth() {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port: LLM_PORT, path: '/health', timeout: 1200 }, res => {
      let s = '';
      res.on('data', b => { s += b; });
      res.on('end', () => resolve((res.statusCode | 0) === 200 && /ok/i.test(s)));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}
async function llmStartProcess(tier) {
  const dir = llmRuntimeDir();
  if (!dir) throw new Error('安装包缺少本地模型引擎（resources/llm）');
  const exe = path.join(dir, isWin ? 'llama-server.exe' : 'llama-server');
  try { fs.chmodSync(exe, 0o755); } catch (e) {}
  const threads = Math.max(2, Math.min(4, ((os.cpus() || []).length || 3) - 1));
  // --reasoning off：Qwen3 不要一直「想」，直接出话（b13880 的 --chat-template-kwargs enable_thinking 已弃用会被忽略）
  const args = ['--model', llmModelPath(tier.id), '--host', '127.0.0.1', '--port', String(LLM_PORT), '--alias', LLM_MODEL_ID,
                '--ctx-size', '2048', '--threads', String(threads), '--no-webui',
                '--reasoning', 'off', '--jinja'];
  const env = Object.assign({}, process.env);
  if (!isWin) env.LD_LIBRARY_PATH = dir + (env.LD_LIBRARY_PATH ? ':' + env.LD_LIBRARY_PATH : '');
  llmLogTail = '';
  const p = spawn(exe, args, { cwd: dir, windowsHide: true, env });
  llmChild = p; llmChildTier = tier.id;
  const keep = b => { llmLogTail += b.toString(); if (llmLogTail.length > 4000) llmLogTail = llmLogTail.slice(-4000); };
  try { p.stdout.on('data', keep); p.stderr.on('data', keep); } catch (e) {}
  p.on('exit', code => { if (llmChild === p) { llmChild = null; llmChildTier = ''; } if (code) llmError = '本地模型退出了（代码 ' + code + '）：' + llmLogTail.slice(-300); });
  p.on('error', e => { if (llmChild === p) { llmChild = null; llmChildTier = ''; } llmError = String((e && e.message) || e); });
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    await new Promise(r => setTimeout(r, 500));
    if (!llmChild) throw new Error(llmError || '本地模型启动失败');
    if (await llmHealth()) return;
  }
  throw new Error('本地模型启动超时：' + llmLogTail.slice(-300));
}
async function llmStatus() {
  const tiers = [];
  let anyPresent = false;
  for (const id of LLM_TIER_ORDER) {
    const t = LLM_TIERS[id];
    const bundled = !!llmBundledPath(id);
    let bytes = 0;
    try { const st = fs.statSync(bundled ? llmBundledPath(id) : llmModelPath(id)); bytes = st.size; } catch (e) {}
    const present = bundled || bytes === t.size;
    if (present) anyPresent = true;
    tiers.push({ id: t.id, name: t.name, size: t.size, license: t.license, present, bundled, bytes });
  }
  const engine = !!llmRuntimeDir();
  let running = !!llmChild;
  if (running) running = await llmHealth();
  const curTier = llmTierOf(llmChildTier || (llmBusy && llmBusy.tier) || 'fast');
  const cur = LLM_TIERS[curTier];
  return {
    supported: engine && (isWin || process.platform === 'linux'), engine, running,
    port: LLM_PORT, base: 'http://127.0.0.1:' + LLM_PORT + '/v1', model: LLM_MODEL_ID,
    tier: curTier, tiers, modelName: cur.name, modelLicense: cur.license, runtime: 'llama.cpp（MIT）',
    reasoningBudget: 0, modelFile: cur.file, modelSize: cur.size,
    modelPresent: anyPresent, modelBundled: tiers.every(x => x.bundled), modelBytes: tiers.reduce((a, x) => a + x.bytes, 0),
    phase: running ? 'running' : (llmBusy ? llmPhase : 'idle'), progress: llmProgress, error: llmError
  };
}
async function llmEnsureAndStart(tierId) {
  if (llmBusy) return llmBusy;
  const tier = LLM_TIERS[llmTierOf(tierId)];
  const run = (async () => {
    try {
      if (!llmRuntimeDir()) throw new Error('这个安装包没有带本地模型引擎');
      llmError = ''; llmPhase = 'prepare'; llmEmit({ phase: 'prepare', tier: tier.id });
      if (llmChild) {
        if (llmChildTier === tier.id && (await llmHealth())) { llmPhase = 'running'; return Object.assign(await llmStatus(), { ok: true }); }
        llmStop();   // 换档：先停掉旧档
      }
      let present = false;
      try { const st = fs.statSync(llmModelPath(tier.id)); present = st.size === tier.size; } catch (e) {}
      if (!present) await llmEnsureModel(tier);
      llmPhase = 'starting'; llmProgress = 100; llmEmit({ phase: 'starting', tier: tier.id, progress: 100 });
      await llmStartProcess(tier);
      llmPhase = 'running'; llmError = '';
      return Object.assign(await llmStatus(), { ok: true });
    } catch (e) {
      llmError = String((e && e.message) || e); llmPhase = 'error';
      llmEmit({ phase: 'error', tier: tier.id, error: llmError });
      return Object.assign(await llmStatus().catch(() => ({})), { ok: false, error: llmError });
    } finally { llmBusy = null; }
  })();
  llmBusy = Object.assign(run, { tier: tier.id });
  return run;
}
function llmStop() { try { if (llmChild) { llmChild.kill(); llmChild = null; } } catch (e) {} llmChildTier = ''; llmPhase = 'idle'; }
ipcMain.handle('llm:status', () => llmStatus());
ipcMain.handle('llm:start', (_e, tier) => llmEnsureAndStart(tier));
ipcMain.handle('llm:stop', () => { llmStop(); return llmStatus(); });

ipcMain.handle('moveWindow', (_e, dx, dy) => {
  if (!win) return;
  const b = win.getBounds();
  const { workArea } = screen.getDisplayNearestPoint({ x: b.x, y: b.y });
  let nx = b.x + dx, ny = b.y + dy;
  // 允许在整块桌面范围内活动（含多屏）
  nx = Math.max(-b.width + 80, Math.min(screen.getAllDisplays().reduce((m, d) => Math.max(m, d.bounds.x + d.bounds.width), 0) - 60, nx));
  ny = Math.max(0, Math.min(workArea.y + workArea.height - 40, ny));
  win.setBounds({ x: Math.round(nx), y: Math.round(ny), width: b.width, height: b.height });
});

/* ---------- 拖动手感（与 dsh-pet 同源）：过阻尼弹簧跟手 + 松手甩抛 + 落地 Q 弹 ----------
   拖动/飞行都在主进程跑：系统光标轮询不怕鼠标移出小窗，窗口位置是本进程的直属资源。 */
const FEEL = {
  K: 200, C: 30, GRAVITY: 1400, RESTITUTION: 0.78, FRICTION: 2.5, AIR_DRAG: 0.8,
  MAX_THROW_SPEED: 3600, DEAD_ZONE: 500,
  TRAIL_KEEP: 200, RELEASE_WINDOW: 150, RELEASE_STALE: 150, MIN_SPAN: 20, SEG_MIN_DT: 8,
  PEAK_WEIGHT: 0.5, ACCEL_REF: 8000, ACCEL_GAIN_MAX: 0.6,
  MAX_DT: 1 / 30, REST_SPEED: 45
};
const springStep = (v, x, target, dt) =>
  v + ((target - x) * FEEL.K - v * FEEL.C) * dt;
const softClampSpeed = (s) => (s <= 0 ? 0 : FEEL.MAX_THROW_SPEED * (1 - Math.exp(-s / FEEL.MAX_THROW_SPEED)));

/** 拖拽轨迹 → 松手初速；null = 温柔放下（与前端 dragfeel.js 同一套算法与阈值）。 */
function estimateReleaseVelocity(trail, now) {
  if (!trail || trail.length === 0) return null;
  const last = trail[trail.length - 1];
  if (now - last.t > FEEL.RELEASE_STALE) return null;
  const win2 = trail.filter((s) => now - s.t <= FEEL.RELEASE_WINDOW);
  if (win2.length < 2) return null;
  const t0 = win2[0].t, x0 = win2[0].x, y0 = win2[0].y;
  const t1 = win2[win2.length - 1].t, x1 = win2[win2.length - 1].x, y1 = win2[win2.length - 1].y;
  const span = t1 - t0;
  if (span < FEEL.MIN_SPAN) return null;
  const bvx = ((x1 - x0) / span) * 1000;
  const bvy = ((y1 - y0) / span) * 1000;
  const bs = Math.hypot(bvx, bvy);
  if (bs < 1e-6) return null;
  const segs = [];
  let px = x0, py = y0, pt = t0;
  for (let i = 1; i < win2.length; i++) {
    const s = win2[i], dt = s.t - pt;
    if (dt >= FEEL.SEG_MIN_DT) { segs.push({ speed: (Math.hypot(s.x - px, s.y - py) / dt) * 1000, tEnd: s.t }); px = s.x; py = s.y; pt = s.t; }
  }
  const peak = segs.length ? Math.max.apply(null, segs.map((v) => v.speed)) : bs;
  let accel = 0;
  if (segs.length >= 2) {
    const a = segs[segs.length - 1], b = segs[0];
    accel = (a.speed - b.speed) / Math.max((a.tEnd - b.tEnd) / 1000, FEEL.MIN_SPAN / 1000);
  }
  const before = ((1 - FEEL.PEAK_WEIGHT) * bs + FEEL.PEAK_WEIGHT * peak) *
    (1 + Math.min(Math.max(accel, 0) / FEEL.ACCEL_REF, 1) * FEEL.ACCEL_GAIN_MAX);
  const speed = softClampSpeed(before);
  if (speed < FEEL.DEAD_ZONE) return null;
  return { vx: (bvx / bs) * speed, vy: (bvy / bs) * speed };
}

function sendFeel(d) {
  try { if (win && !win.isDestroyed()) win.webContents.send('drag:feel', d); } catch (e) {}
}

/** 所有显示器 workArea 的并集：多屏时也能一路甩过去，落地落在当前屏。 */
function desktopBounds() {
  const all = screen.getAllDisplays();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const d of all) {
    const a = d.workArea || d.bounds;
    minX = Math.min(minX, a.x); minY = Math.min(minY, a.y);
    maxX = Math.max(maxX, a.x + a.width); maxY = Math.max(maxY, a.y + a.height);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 1280, h: 720 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

let drag = null;
let flight = null;

function stopFlight() {
  if (flight && flight.timer) clearInterval(flight.timer);
  flight = null;
}

ipcMain.handle('dragStart', () => {
  if (!win) return { ok: false, moved: 0 };
  stopFlight();
  if (drag) { clearInterval(drag.timer); drag = null; }
  const b = win.getBounds();
  const c = screen.getCursorScreenPoint();
  const now = Date.now();
  drag = {
    box: { x: b.x, y: b.y, w: b.width, h: b.height },
    grab: { dx: c.x - b.x, dy: c.y - b.y },
    target: { x: b.x, y: b.y },
    vel: { vx: 0, vy: 0 },
    trail: [{ t: now, x: c.x, y: c.y }],
    sx: c.x, sy: c.y, moved: 0, last: now,
    wa: desktopBounds()
  };
  drag.timer = setInterval(tickDrag, 12);
  sendFeel({ kind: 'hold', on: true });
  return { ok: true, moved: 0 };
});

function tickDrag() {
  if (!drag || !win) return;
  const now = Date.now();
  const dt = Math.min(FEEL.MAX_DT, Math.max(0.001, (now - drag.last) / 1000));
  drag.last = now;
  let p;
  try { p = screen.getCursorScreenPoint(); } catch (e) { return; }
  drag.moved = Math.max(drag.moved, Math.abs(p.x - drag.sx) + Math.abs(p.y - drag.sy));
  drag.trail.push({ t: now, x: p.x, y: p.y });
  const cut = now - FEEL.TRAIL_KEEP;
  while (drag.trail.length > 2 && drag.trail[0].t < cut) drag.trail.shift();
  // 目标 = 光标 - 抓取偏移；只允许略微出界，像把鱼拎到屏幕边上
  drag.target.x = Math.max(drag.wa.x - drag.box.w + 80, Math.min(drag.wa.x + drag.wa.w - 60, p.x - drag.grab.dx));
  drag.target.y = Math.max(drag.wa.y - 40, Math.min(drag.wa.y + drag.wa.h - 50, p.y - drag.grab.dy));
  drag.vel.vx = springStep(drag.vel.vx, drag.box.x, drag.target.x, dt);
  drag.vel.vy = springStep(drag.vel.vy, drag.box.y, drag.target.y, dt);
  drag.box.x += drag.vel.vx * dt;
  drag.box.y += drag.vel.vy * dt;
  win.setBounds({ x: Math.round(drag.box.x), y: Math.round(drag.box.y), width: drag.box.w, height: drag.box.h });
}

ipcMain.handle('dragEnd', () => {
  if (!drag) return { moved: 0, velocity: null };
  clearInterval(drag.timer);
  const d = drag;
  drag = null;
  const vel = estimateReleaseVelocity(d.trail, Date.now());
  if (vel) startFlight(d.box, vel);
  else { sendFeel({ kind: 'rest' }); saveWinPos(); }
  return { moved: d.moved, velocity: vel };
});

function startFlight(box, vel) {
  stopFlight();
  flight = {
    box: { x: box.x, y: box.y, w: box.w, h: box.h },
    vx: vel.vx, vy: vel.vy, wa: desktopBounds(), last: Date.now(), born: Date.now(), timer: 0
  };
  sendFeel({ kind: 'hold', on: true });
  flight.timer = setInterval(tickFlight, 12);
}

function tickFlight() {
  if (!flight || !win) return;
  const now = Date.now();
  const dt = Math.min(FEEL.MAX_DT, Math.max(0.001, (now - flight.last) / 1000));
  flight.last = now;
  const b = flight.box;
  flight.vy += FEEL.GRAVITY * dt;
  flight.vx *= Math.max(0, 1 - FEEL.AIR_DRAG * dt);
  if (flight.vy < 0) flight.vy *= Math.max(0, 1 - FEEL.AIR_DRAG * 0.5 * dt);
  b.x += flight.vx * dt;
  b.y += flight.vy * dt;
  const right = flight.wa.x + flight.wa.w, bottom = flight.wa.y + flight.wa.h;
  let impact = 0;
  if (b.y + b.h > bottom) {
    b.y = bottom - b.h;
    if (flight.vy > 0) { impact = flight.vy; flight.vy = -flight.vy * FEEL.RESTITUTION; flight.vx *= Math.max(0, 1 - FEEL.FRICTION * dt); }
  }
  if (b.y < flight.wa.y) { b.y = flight.wa.y; if (flight.vy < 0) flight.vy = -flight.vy * FEEL.RESTITUTION; }
  if (b.x < flight.wa.x) { b.x = flight.wa.x; if (flight.vx < 0) { impact = Math.max(impact, Math.abs(flight.vx) * 0.6); flight.vx = -flight.vx * FEEL.RESTITUTION; } }
  if (b.x + b.w > right) { b.x = right - b.w; if (flight.vx > 0) { impact = Math.max(impact, Math.abs(flight.vx) * 0.6); flight.vx = -flight.vx * FEEL.RESTITUTION; } }
  // 贴面静止：法向速度太小就别再弹，否则重力每帧压向同一面会抖
  if (Math.abs(b.y + b.h - bottom) < 0.8) {
    flight.vx *= Math.max(0, 1 - FEEL.FRICTION * dt);   // 地上滚动的持续摩擦
    if (Math.abs(flight.vy) < 40) flight.vy = 0;
  }
  if (Math.abs(b.x - flight.wa.x) < 0.8 && Math.abs(flight.vx) < 15) flight.vx = 0;
  if (Math.abs(b.x + b.w - right) < 0.8 && Math.abs(flight.vx) < 15) flight.vx = 0;
  win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: b.w, height: b.h });
  if (impact > 120) sendFeel({ kind: 'impact', speed: impact });
  sendFeel({ kind: 'tilt', vx: flight.vx, vy: flight.vy });
  if ((Math.hypot(flight.vx, flight.vy) < FEEL.REST_SPEED && impact < 60) || now - flight.born > 3000) {
    stopFlight();
    sendFeel({ kind: 'rest' });
    saveWinPos();
  }
}

ipcMain.handle('setWindowSize', (_e, w, h) => {
  if (!win) return;
  const b = win.getBounds();
  const W2 = Math.max(280, Math.min(900, Math.round(w)));
  const H2 = Math.max(300, Math.min(1000, Math.round(h)));
  // 底边和水平中心保持不动，看着像"从脚底长高"
  const nx = Math.round(b.x + (b.width - W2) / 2);
  const ny = Math.round(b.y + (b.height - H2));
  win.setBounds({ x: nx, y: ny, width: W2, height: H2 });
});

ipcMain.handle('getBounds', () => {
  if (!win) return null;
  const b = win.getBounds();
  const { workArea } = screen.getDisplayNearestPoint({ x: b.x, y: b.y });
  return { ...b, workArea };
});

ipcMain.on('getBoundsSync', (e) => {
  if (!win) { e.returnValue = null; return; }
  const b = win.getBounds();
  const { workArea } = screen.getDisplayNearestPoint({ x: b.x, y: b.y });
  e.returnValue = { ...b, workArea };
});

/* ---------- 鼠标热区守卫（Windows） ----------
   背景：窗口设了 setIgnoreMouseEvents(true,{forward:true}) 后，mousemove 靠 Electron 转发；
   但窗口里一旦有 GPU 合成的 <video> 层（dsh-pet 的 webm 动画），命中测试会绕开这层转发，
   渲染进程收不到 mousemove → 热区判断失效 → 窗口永远处于穿透态 → 表现就是「鼠标拖不动、点也没反应」。
   做法：主进程每 30ms 读一次系统光标坐标，和渲染进程上报的热区矩形比对，自己决定穿透开关，
   完全不依赖任何 DOM 事件。 */
let hotRects = [];        // 渲染进程上报的热区（窗口内坐标）
function inHotRect(x, y) {
  const PAD = 10;
  for (const r of hotRects) {
    if (x >= r.x - PAD && x <= r.x + r.w + PAD && y >= r.y - PAD && y <= r.y + r.h + PAD) return true;
  }
  return false;
}
let ignoreNow = false;    // 当前穿透状态
let guardTimer = null;
let mouseGuardOn = false;

function setIgnoreState(v) {
  if (v === ignoreNow) return;
  ignoreNow = v;
  try { win.setIgnoreMouseEvents(v, { forward: true }); } catch (e) {}
}

function startMouseGuard() {
  if (!isWin || guardTimer || !win) return;
  mouseGuardOn = true;
  const PAD = 12;
  let leaveAt = 0;
  setIgnoreState(false);              // 先保证可交互，首次上报后再按热区收紧
  guardTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    if (drag || flight) { leaveAt = 0; setIgnoreState(false); return; }   // 拖动/抛飞中都绝不穿透
    if (!hotRects.length) { leaveAt = 0; setIgnoreState(false); return; }
    let p;
    try { p = screen.getCursorScreenPoint(); } catch (e) { return; }
    const b = win.getBounds();
    const lx = p.x - b.x, ly = p.y - b.y;
    let hit = false;
    for (const r of hotRects) {
      if (lx >= r.x - PAD && lx <= r.x + r.w + PAD && ly >= r.y - PAD && ly <= r.y + r.h + PAD) { hit = true; break; }
    }
    if (hit) { leaveAt = 0; setIgnoreState(false); }
    else if (!leaveAt) leaveAt = Date.now();
    else if (Date.now() - leaveAt > 150) setIgnoreState(true);  // 离开 150ms 后才穿透，防抖
  }, 30);
}

ipcMain.on('hit:rects', (_e, rects) => { if (Array.isArray(rects)) hotRects = rects; });
ipcMain.handle('setIgnoreMouse', (_e, flag) => {
  if (!win) return;
  if (mouseGuardOn) return;   // 守卫接管时忽略渲染层的直接请求，避免两套逻辑打架
  win.setIgnoreMouseEvents(!!flag, { forward: true });
});
ipcMain.handle('setAlwaysTop', (_e, flag) => { if (win) win.setAlwaysOnTop(!!flag, 'screen-saver'); });
ipcMain.handle('setPetSize', () => { });
ipcMain.handle('hideWindow', () => { if (win) win.hide(); });
ipcMain.handle('showWindow', () => { if (win) win.show(); });
ipcMain.handle('quit', () => { app.isQuitting = true; app.quit(); });
/* ---------- 内置浏览器窗口（谷歌搜索） ---------- */
let browserWin = null;
function openBrowser(url) {
  const target = /^https?:\/\//i.test(url || '') ? url : 'https://www.google.com/';
  if (browserWin && !browserWin.isDestroyed()) {
    browserWin.focus();
    browserWin.webContents.executeJavaScript(
      'document.getElementById("wv").loadURL(' + JSON.stringify(target) + ')'
    ).catch(() => {});
    return { ok: true, reused: true };
  }
  const q = /[?&]q=([^&]*)/.exec(target);
  const src = q
    ? 'browser.html?q=' + encodeURIComponent(decodeURIComponent(q[1])) + '&eng=google'
    : 'browser.html?url=' + encodeURIComponent(target);
  browserWin = new BrowserWindow({
    width: 1020, height: 740, minWidth: 520, minHeight: 380,
    title: L('browser'),
    autoHideMenuBar: true,
    backgroundColor: '#0d1b3a',
    icon: path.join(__dirname, 'www', 'assets', 'icon256.png'),
    webPreferences: {
      webviewTag: true, contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  browserWin.loadFile(path.join(__dirname, 'www', src));
  browserWin.webContents.on('did-attach-webview', (_e, wc) => {
    wc.setWindowOpenHandler(({ url: u }) => { try { wc.loadURL(u); } catch (err) {} return { action: 'deny' }; });
  });
  browserWin.on('closed', () => { browserWin = null; });
  return { ok: true };
}
ipcMain.handle('openBrowser', (_e, url) => { try { return openBrowser(url); } catch (e) { return { ok: false, msg: e.message }; } });

/* ---------- DeepSeek 账号登录：在独立窗口里登录，登录后把页面上的 Key 取回来 ---------- */
ipcMain.handle('dsLogin', async () => {
  if (loginWin && !loginWin.isDestroyed()) { try { loginWin.focus(); } catch (e) {} return { ok: false, msg: '登录窗口已经开着' }; }
  return new Promise(resolve => {
    loginWin = new BrowserWindow({
      width: 1020, height: 780, minWidth: 560, minHeight: 420,
      title: '登录 DeepSeek · 小鱼',
      autoHideMenuBar: true,
      backgroundColor: '#0d1b3a',
      icon: path.join(__dirname, 'www', 'assets', 'icon256.png'),
      webPreferences: { partition: 'persist:deepseek', contextIsolation: true, nodeIntegration: false }
    });
    let done = false, timer = null, deadline = null;
    const finish = (ok, key) => {
      if (done) return;
      done = true;
      if (timer) clearInterval(timer);
      if (deadline) clearTimeout(deadline);
      try { if (loginWin && !loginWin.isDestroyed()) loginWin.close(); } catch (e) {}
      resolve(ok ? { ok: true, key } : { ok: false, msg: '没抓到 Key（可以把网页里的 Key 复制回来粘贴）' });
    };
    loginWin.loadURL('https://platform.deepseek.com/api_keys');
    timer = setInterval(async () => {
      try {
        const t = await loginWin.webContents.executeJavaScript('document.body ? document.body.innerText : ""');
        const m = /sk-[A-Za-z0-9_\-]{20,}/.exec(t || '');
        if (m) finish(true, m[0]);
      } catch (e) {}
    }, 1500);
    deadline = setTimeout(() => finish(false), 5 * 60 * 1000);
    loginWin.on('closed', () => { loginWin = null; finish(false); });
  });
});

ipcMain.handle('openQQGroup', (_e, code) => {
  const uin = String(code || '477256988').trim();
  try { clipboard.writeText(uin); } catch (e) {}
  const tries = ['tencent://groupapply/?groupuin=' + uin, 'https://qun.qq.com/'];
  for (const u of tries) {
    try { shell.openExternal(u); return { ok: true, url: u, copied: true }; } catch (e) {}
  }
  return { ok: false, copied: true };
});

ipcMain.handle('openUrl', (_e, url) => { try { shell.openExternal(url); return { ok: true }; } catch (e) { return { ok: false, msg: e.message }; } });

/* ---------- 插件市场：调用本机 DSH 的插件命令安装到 DSH ---------- */
function findDshExe() {
  try {
    const out = spawnSync(isWin ? 'where.exe' : 'which', ['dsh'], { encoding: 'utf8', windowsHide: true, timeout: 4000 }).stdout || '';
    const first = out.split(/\r?\n/).map(x => x.trim()).find(Boolean);
    if (first) return first;
  } catch (e) {}
  const home = os.homedir();
  const cands = isWin ? [
    process.env.APPDATA ? path.join(process.env.APPDATA, 'npm', 'dsh.cmd') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'pnpm', 'dsh.exe') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'pnpm', 'dsh.cmd') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'dsh', 'dsh.exe') : '',
    path.join(home, '.dsh', 'bin', 'dsh.cmd')
  ] : [
    '/usr/local/bin/dsh', '/usr/bin/dsh',
    path.join(home, '.local', 'bin', 'dsh'), path.join(home, '.npm-global', 'bin', 'dsh'),
    path.join(home, '.bun', 'bin', 'dsh'), path.join(home, '.dsh', 'bin', 'dsh')
  ];
  for (const c of cands) { try { if (c && fs.existsSync(c)) return c; } catch (e) {} }
  return null;
}
function pickDshProfile() {
  try {
    if (fs.existsSync(path.join(os.homedir(), '.dsh', 'profiles', 'desktop'))) return 'desktop';
  } catch (e) {}
  return 'web';
}
ipcMain.handle('dsh:installPlugin', async (_e, payload) => {
  const spec = String(payload && payload.spec || '').trim();
  if (!spec || spec.length > 600 || !/^[A-Za-z0-9@._:/-]+(?:\?[A-Za-z0-9@._=&%+/-]*)?$/.test(spec) || spec.includes('..')) {
    return { ok: false, code: 'BAD_SPEC' };
  }
  const exe = findDshExe();
  if (!exe) return { ok: false, code: 'NO_DSH' };
  const profile = pickDshProfile();
  return await new Promise((resolve) => {
    let out = '', err = '', done = false;
    let child;
    const finish = (r) => { if (done) return; done = true; try { clearTimeout(timer); } catch (e) {} resolve(r); };
    try {
      if (isWin) {
        const line = '"' + exe + '" plugin --profile ' + profile + ' add "' + spec + '"';
        child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', line], { windowsHide: true });
      } else {
        child = spawn(exe, ['plugin', '--profile', profile, 'add', spec], { windowsHide: true });
      }
    } catch (e) { return finish({ ok: false, code: 'SPAWN', msg: String(e.message || e) }); }
    const timer = setTimeout(() => { try { child.kill(); } catch (e) {} finish({ ok: false, code: 'TIMEOUT', profile }); }, 120000);
    child.stdout.on('data', d => { out += String(d || ''); });
    child.stderr.on('data', d => { err += String(d || ''); });
    child.on('error', e => finish({ ok: false, code: e.code === 'ENOENT' ? 'NO_DSH' : 'SPAWN', msg: String(e.message || e) }));
    child.on('close', code => {
      const log = (out + err).trim();
      if (code === 0) return finish({ ok: true, code: 'OK', profile, log: log.slice(-1200) });
      const running = /lock|already running|in use|busy|占用/i.test(log);
      finish({ ok: false, code: running ? 'DSH_RUNNING' : 'FAILED', profile, exitCode: code, log: log.slice(-1500) });
    });
  });
});
ipcMain.handle('clipboardWrite', (_e, text) => { try { clipboard.writeText(String(text == null ? '' : text)); return true; } catch (e) { return false; } });

const APP_ALIAS = {
  '浏览器': 'chrome', 'chrome': 'chrome', '谷歌浏览器': 'chrome', 'edge': 'msedge',
  '微信': 'WeChat', 'qq': 'QQ', '记事本': 'notepad', 'notepad': 'notepad',
  '计算器': 'calc', 'cmd': 'cmd', '命令行': 'cmd', 'powershell': 'powershell',
  '任务管理器': 'taskmgr', '设置': 'ms-settings:', 'steam': 'steam',
  '三角洲': 'steam://rungameid/2507950', '三角洲行动': 'steam://rungameid/2507950'
};
ipcMain.handle('launchApp', async (_e, name) => {
  const key = String(name || '').toLowerCase().trim();
  const target = APP_ALIAS[key] || APP_ALIAS[name] || name;
  try {
    if (/^[a-z]+:\/\//i.test(target)) { shell.openExternal(target); return { ok: true, opened: target }; }
    if (isMac) {
      // macOS：按应用名交给 LaunchServices 打开（等价于 open -a），没有就退回 Spotlight 查找
      spawn('open', ['-a', String(target)], { detached: true, stdio: 'ignore' });
      return { ok: true, opened: target };
    }
    if (/^(chrome|msedge|notepad|calc|cmd|powershell|taskmgr|WeChat|QQ|steam)$/i.test(target)) {
      spawn('cmd', ['/c', 'start', '', target], { detached: true, stdio: 'ignore', windowsHide: true });
    } else {
      spawn('cmd', ['/c', 'start', '', target], { detached: true, stdio: 'ignore', windowsHide: true });
    }
    return { ok: true, opened: target };
  } catch (e) { return { ok: false, msg: e.message }; }
});

ipcMain.handle('notify', (_e, title, body) => { try { new (require('electron').Notification)({ title, body }).show(); } catch (e) {} });
ipcMain.handle('clipboardRead', () => clipboard.readText());
ipcMain.handle('saveConfig', (_e, json) => { try { fs.writeFileSync(path.join(dataDir(), 'config.json'), json); } catch (e) {} });

/* 剪贴板监听（直播弹幕工具的评论文本复制到剪贴板即可） */
ipcMain.handle('clipboardWatch', (_e, on) => {
  clearInterval(clipTimer);
  if (!on) return;
  lastClip = clipboard.readText();
  clipTimer = setInterval(() => {
    const t = clipboard.readText();
    if (t && t !== lastClip) {
      lastClip = t;
      const lines = t.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(-6);
      lines.forEach(text => win && win.webContents.send('danmu', { text, user: '弹幕' }));
    }
  }, 900);
});

/* 本机弹幕桥接端口：POST /danmu  {"text":"...","user":"..."}  或 GET /danmu?text=... */
ipcMain.handle('danmuBridge', (_e, on, port) => {
  if (danmuServer) { try { danmuServer.close(); } catch (e) {} danmuServer = null; }
  if (!on) return { ok: true };
  const p = port || 47653;
  danmuServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const u = new URL(req.url, 'http://127.0.0.1');
    if (!u.pathname.startsWith('/danmu')) { res.writeHead(404); return res.end('no'); }
    if (req.method === 'GET') {
      const text = u.searchParams.get('text') || '';
      const user = u.searchParams.get('user') || '观众';
      if (text && win) win.webContents.send('danmu', { text, user });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, got: text }));
    }
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      let text = '', user = '观众';
      try { const j = JSON.parse(body || '{}'); text = j.text || j.content || j.msg || ''; user = j.user || j.nick || '观众'; }
      catch (e) { text = body; }
      if (text && win) win.webContents.send('danmu', { text, user });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  danmuServer.on('error', () => {});
  danmuServer.listen(p, '127.0.0.1');
  return { ok: true, port: p };
});

/* Windows 系统语音识别（SAPI，免配置） */
const PS_SCRIPT = `
Add-Type -AssemblyName System.Speech
$ErrorActionPreference = "Stop"
try {
  $ci = [System.Globalization.CultureInfo]::GetInstalledWin32Cultures() | Where-Object { $_.Name -like "zh*" } | Select-Object -First 1
  if ($ci) { $rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine($ci) }
  else { $rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine }
  $rec.SetInputToDefaultAudioDevice()
  $rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $rec.InitialSilenceTimeout = [TimeSpan]::FromSeconds(10)
  $rec.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(700)
  $rec.BabbleTimeout = [TimeSpan]::FromSeconds(3)
  [Console]::Out.WriteLine("READY")
  [Console]::Out.Flush()
  while ($true) {
    try {
      $r = $rec.Recognize([TimeSpan]::FromSeconds(30))
      if ($r) { [Console]::Out.WriteLine("ASR:" + $r.Text); [Console]::Out.Flush() }
    } catch { Start-Sleep -Milliseconds 300 }
  }
} catch {
  [Console]::Out.WriteLine("ERR:" + $_.Exception.Message)
  [Console]::Out.Flush()
  Start-Sleep -Seconds 3
}
`;

ipcMain.handle('sapiStart', () => {
  if (!isWin) return { ok: false, msg: '仅 Windows 支持系统语音识别' };
  if (sapi && !sapi.killed) return { ok: true };
  try {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '-'], { windowsHide: true });
    sapi = ps;
    ps.stdout.on('data', buf => {
      String(buf).split(/\r?\n/).forEach(line => {
        line = line.trim();
        if (!line) return;
        if (line === 'READY') { win && win.webContents.send('asr', { text: '', final: false, ready: true }); }
        else if (line.startsWith('ASR:')) { win && win.webContents.send('asr', { text: line.slice(4), final: true }); }
        else if (line.startsWith('ERR:')) { win && win.webContents.send('asr', { text: '', final: false, error: line.slice(4) }); }
      });
    });
    ps.on('exit', () => { sapi = null; });
    ps.stdin.write(PS_SCRIPT + '\n');
    return { ok: true };
  } catch (e) { return { ok: false, msg: e.message }; }
});
ipcMain.handle('sapiStop', () => { if (sapi) { try { sapi.kill(); } catch (e) {} sapi = null; } });

/* ---------------- 生命周期 ---------------- */
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.whenReady().then(() => {
    // 标准版 / 离线版是两个独立应用，AppUserModelID 也分开（任务栏分组、通知来源不混在一起）
    app.setAppUserModelId(/离线版/.test(app.getName() || '') ? 'com.xiaoyu.gamepet.offline' : 'com.xiaoyu.gamepet');
    // macOS：桌宠不占 Dock、不进 ⌘Tab，只在菜单栏留一个托盘图标
    if (isMac && app.dock) { try { app.dock.hide(); } catch (e) {} }

    // 麦克风：Electron 默认对 media 权限一律拒绝，getUserMedia 直接抛错，
    // 表现就是 Windows 上「麦克风打不开」。这里显式放行，其余权限仍然拒绝。
    // geolocation：公益页「用我的定位推荐」要申请定位权限（拿不到就退回时区/语言判断）
    const ALLOW_PERM = ['media', 'audioCapture', 'videoCapture', 'display-capture', 'speaker-selection', 'geolocation'];
    try {
      session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
        callback(ALLOW_PERM.includes(permission));
      });
      session.defaultSession.setPermissionCheckHandler((_wc, permission) => ALLOW_PERM.includes(permission));
    } catch (e) {}

    createWindow();
    createTray();
    screen.on('display-metrics-changed', () => { if (win) { const b = win.getBounds(); win.setBounds(b); } });
  });
  app.on('window-all-closed', (e) => { e.preventDefault && e.preventDefault(); });
  app.on('will-quit', () => { try { llmStop(); } catch (e) {} });
}

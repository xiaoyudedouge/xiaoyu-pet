const { contextBridge, ipcRenderer } = require('electron');

const listeners = {};
function emit(kind, payload) {
  (listeners[kind] || []).forEach(fn => { try { fn(payload); } catch (e) {} });
}

ipcRenderer.on('danmu', (_e, d) => emit('danmu', d));
ipcRenderer.on('asr', (_e, d) => emit('asr', d));
ipcRenderer.on('tray', (_e, d) => emit('tray', d));
ipcRenderer.on('llm', (_e, d) => emit('llm', d));

contextBridge.exposeInMainWorld('NativeBridge', {
  platform: 'windows',  // 桌面 Electron 桥的语义标识，保持与老的判断一致
  os: process.platform,
  http: (opts) => ipcRenderer.invoke('http', opts),
  localIps: () => ipcRenderer.invoke('localIps'),
  screenInfo: () => ipcRenderer.invoke('screen:info'),
  getScreenInfo: () => ipcRenderer.invoke('screen:info'),
  getLocale: () => ipcRenderer.invoke('app:locale'),
  setLang: (c) => ipcRenderer.send('xy-lang', c),
  lanScan: (o) => ipcRenderer.invoke('lanScan', o),
  dsLogin: () => ipcRenderer.invoke('dsLogin'),
  transcribe: (o) => ipcRenderer.invoke('transcribe', o),
  moveWindow: (dx, dy) => ipcRenderer.invoke('moveWindow', dx, dy),
  dragStart: () => ipcRenderer.invoke('dragStart'),
  dragEnd: () => ipcRenderer.invoke('dragEnd'),
  // 主进程拖着窗口跑物理，把倾斜 / 落地冲击 / 落定推给页面做视觉
  onDragFeel: (cb) => { ipcRenderer.on('drag:feel', (_e, d) => { try { cb(d); } catch (e) {} }); },
  getBounds: () => ipcRenderer.sendSync('getBoundsSync'),
  setIgnoreMouse: (f) => ipcRenderer.invoke('setIgnoreMouse', f),
  hitRects: (rects) => ipcRenderer.send('hit:rects', rects),
  setAlwaysTop: (f) => ipcRenderer.invoke('setAlwaysTop', f),
  setWindowSize: (w, h) => ipcRenderer.invoke('setWindowSize', w, h),
  setPetSize: (px) => ipcRenderer.invoke('setPetSize', px),
  hideWindow: () => ipcRenderer.invoke('hideWindow'),
  showWindow: () => ipcRenderer.invoke('showWindow'),
  quit: () => ipcRenderer.invoke('quit'),
  openUrl: (u) => ipcRenderer.invoke('openUrl', u),
  launchApp: (n) => ipcRenderer.invoke('launchApp', n),
  openBrowser: (u) => ipcRenderer.invoke('openBrowser', u),
  openQQGroup: (c) => ipcRenderer.invoke('openQQGroup', c),
  notify: (t, b) => ipcRenderer.invoke('notify', t, b),
  clipboardRead: () => ipcRenderer.invoke('clipboardRead'),
  clipboardWrite: (t) => ipcRenderer.invoke('clipboardWrite', t),
  dshInstallPlugin: (o) => ipcRenderer.invoke('dsh:installPlugin', o),
  clipboardWatch: (on) => ipcRenderer.invoke('clipboardWatch', on),
  danmuBridge: (on, port) => ipcRenderer.invoke('danmuBridge', on, port),
  saveConfig: (json) => ipcRenderer.invoke('saveConfig', json),
  sapiStart: () => ipcRenderer.invoke('sapiStart'),
  sapiStop: () => ipcRenderer.invoke('sapiStop'),
  ttsInfo: () => ipcRenderer.invoke('tts:info'),
  ttsSpeak: (o) => ipcRenderer.invoke('tts:speak', o),
  ttsStop: () => ipcRenderer.invoke('tts:stop'),
  // 内置本地小模型（llama.cpp + Qwen2.5-0.5B-Instruct，本机跑）
  llmStatus: () => ipcRenderer.invoke('llm:status'),
  llmStart: (tier) => ipcRenderer.invoke('llm:start', tier || 'fast'),
  llmStop: () => ipcRenderer.invoke('llm:stop'),
  on: (kind, fn) => { (listeners[kind] = listeners[kind] || []).push(fn); }
});

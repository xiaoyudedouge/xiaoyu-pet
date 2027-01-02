/* 平台桥：Windows(Electron preload) / Android(WebView JavascriptInterface) / 浏览器(降级) */
(function () {
  const NB = window.NativeBridge || null;         // Electron preload (window.NativeBridge)
  const AB = window.AndroidBridge || null;        // Android addJavascriptInterface('AndroidBridge')
  const platform = NB ? (NB.platform || 'windows') : (AB ? 'android' : 'browser');
  let nativeOverlay = false;
  try { nativeOverlay = !!(AB && typeof AB.isOverlay === 'function' && AB.isOverlay()); } catch (e) {}

  const listeners = { danmu: [], asr: [], overlay: [], orientation: [] };
  let __seq = 0;
  const __tapPending = {};
  window.__agentResult = function (id, ok, msg) {
    const fn = __tapPending[id]; if (!fn) return; delete __tapPending[id];
    fn(ok ? (msg || '已点击') : ('fail: ' + (msg || '失败')));
  };
  const __pending = {};
  const __scanPending = {};
  window.__nativeScanResult = function (id, jsonStr) {
    const fn = __scanPending[id]; if (!fn) return; delete __scanPending[id];
    try { fn(JSON.parse(jsonStr)); } catch (e) { fn({ hosts: [], localIps: [] }); }
  };
  const __calPending = {};
  const __llmPending = {};
  window.__nativeLlmResult = function (id, jsonStr) {
    const fn = __llmPending[id]; if (!fn) return; delete __llmPending[id];
    try { fn(JSON.parse(jsonStr)); } catch (e) { fn({ ok: false, error: String(jsonStr) }); }
  };
  window.__nativeCalendarResult = function (id, jsonStr) {
    const fn = __calPending[id]; if (!fn) return; delete __calPending[id];
    try { fn(JSON.parse(jsonStr)); } catch (e) { fn({ ok: false, need: false, events: [] }); }
  };
  window.__nativeHttpResult = function (id, jsonStr) {
    const fn = __pending[id]; if (!fn) return; delete __pending[id];
    try { fn(JSON.parse(jsonStr)); } catch (e) { fn({ status: 0, text: String(jsonStr) }); }
  };
  function fire(kind, payload) { (listeners[kind] || []).forEach(fn => { try { fn(payload); } catch (e) {} }); }

  // 供原生调用
  window.__nativeEvent = function (kind, data) {
    if (kind === 'danmu') fire('danmu', data);
    else if (kind === 'asr') fire('asr', data);
    else if (kind === 'log') console.log('[native]', data);
    else if (kind === 'resume') { window.dispatchEvent(new Event('xyresume')); fire('resume', data); }
    else fire(kind, data);
  };
  window.__nativeOnASR = function (text, isFinal) { fire('asr', { text: text, final: !!isFinal }); };
  window.__nativeOnDanmu = function (text, user) { fire('danmu', { text: text, user: user }); };

  const Bridge = {
    platform,
    isOverlay: nativeOverlay,
    isDesktop: platform !== 'android',
    hasNative: !!(NB || AB),
    hasNativeTTS: !!(AB && AB.tts),          // 安卓走原生 TTS
    hasNativeASR: !!(AB && AB.startASR),
    _nb: NB, _ab: AB,

    /** 告诉原生「现在有几层可以返回」，返回键靠它决定退 UI 还是退应用 */
    setUiDepth(n) { try { if (AB && AB.setUiDepth) AB.setUiDepth(n | 0); } catch (e) {} },

    /** 只在桌面/本应用显示（安卓原生据此收起悬浮窗） */
    setOnlyDesktop(on) { try { if (AB && AB.setOnlyDesktop) return AB.setOnlyDesktop(!!on); } catch (e) {} },

    /* ---------- HTTP（统一走主进程/原生，绕开 CORS） ---------- */
    async http(opts) {
      const { url, method = 'GET', headers = {}, body = null, timeout = 60000 } = opts || {};
      if (NB && NB.http) return NB.http({ url, method, headers, body, timeout });
      if (AB && AB.httpAsync) {
        return new Promise(resolve => {
          const id = 'h' + (++__seq);
          __pending[id] = resolve;
          AB.httpAsync(url, method, JSON.stringify(headers), body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body)), String(timeout), id);
        });
      }
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeout);
      try {
        const r = await fetch(url, { method, headers, body, signal: ctrl.signal });
        const text = await r.text();
        return { status: r.status, text };
      } catch (e) {
        return { status: 0, text: '', error: String(e) };
      } finally { clearTimeout(t); }
    },

    /* ---------- DeepSeek 账号登录：开窗登录，登录后把页面上的 Key 取回来 ---------- */
    async dsLoginWindow() {
      // Windows：主进程开独立窗口，登录完直接返回 Key
      if (NB && NB.dsLogin) {
        try { return await NB.dsLogin(); } catch (e) { return { ok: false, msg: String(e.message || e) }; }
      }
      // 安卓：原生 DsLoginActivity 登录，Key 落 prefs，这里轮询取
      if (AB && AB.openDsLogin) {
        try { AB.openDsLogin(); } catch (e) { return { ok: false, msg: '打不开登录窗口' }; }
        const t0 = Date.now();
        while (Date.now() - t0 < 5 * 60 * 1000) {
          await new Promise(r => setTimeout(r, 800));
          let k = '';
          try { k = AB.takeDsKey ? (AB.takeDsKey() || '') : ''; } catch (e) {}
          if (k && k.length > 20) return { ok: true, key: k };
        }
        return { ok: false, msg: '等太久了，没拿到 Key' };
      }
      // 浏览器兜底：开个标签页，用户自己复制
      try { window.open('https://platform.deepseek.com/api_keys', '_blank'); } catch (e) {}
      return { ok: false, msg: '这个环境没法自动取 Key，去网页里复制后回来点「粘贴」' };
    },

    /* ---------- 局域网探测（找本机 DSHA / 局域网电脑上的 DSH） ---------- */
    /** 本机 IPv4 列表 */
    async localIps() {
      try {
        if (AB && AB.localIps) return JSON.parse(AB.localIps() || '[]');
        if (NB && NB.localIps) return await NB.localIps();
      } catch (e) {}
      return [];
    },

    /** 扫同网段开放的 host:port。返回 {hosts:["192.168.1.5:8000"], localIps:[...]} */
    async lanScan(ports, timeoutMs) {
      const list = (ports || [8000, 8080]).join(',');
      if (NB && NB.lanScan) {
        try { return await NB.lanScan({ ports: list, timeout: timeoutMs || 350 }); } catch (e) {}
        return { hosts: [], localIps: [] };
      }
      if (AB && AB.lanScanAsync) {
        return new Promise(resolve => {
          const id = 's' + (++__seq);
          let done = false;
          const finish = v => { if (!done) { done = true; resolve(v); } };
          __scanPending[id] = finish;
          setTimeout(() => finish({ hosts: [], localIps: [], timeout: true }), 16000);
          try { AB.lanScanAsync(list, String(timeoutMs || 350), id); } catch (e) { finish({ hosts: [], localIps: [] }); }
        });
      }
      return { hosts: [], localIps: [] };
    },

    /** 读手机日历的事件（标题 + 开始时间）。安卓给原生，其它平台返回空表让节日逻辑用农历兜底 */
    async calendarAsync() {
      if (AB && AB.calendarAsync) {
        return new Promise(resolve => {
          const id = 'c' + (++__seq);
          let done = false;
          const finish = v => { if (!done) { done = true; resolve(v); } };
          __calPending[id] = finish;
          setTimeout(() => finish({ ok: false, need: false, events: [], timeout: true }), 9000);
          try { AB.calendarAsync(id); } catch (e) { finish({ ok: false, need: false, events: [] }); }
        });
      }
      if (NB && NB.calendar) {
        try { return await NB.calendar(); } catch (e) {}
      }
      return { ok: false, need: false, events: [], unsupported: true };
    },

    /* ---------- 窗口 ---------- */
    dragStart() {
      if (NB && NB.dragStart) return NB.dragStart();
    },
    dragEnd() {
      if (NB && NB.dragEnd) return NB.dragEnd();
      return { moved: 0 };
    },
    // Windows 主进程拖窗口时把倾斜/落地冲击推过来，页面只负责视觉
    onDragFeel(cb) {
      if (NB && NB.onDragFeel) { try { NB.onDragFeel(cb); return true; } catch (e) {} }
      return false;
    },

    moveWindow(dx, dy) {
      if (NB && NB.moveWindow) return NB.moveWindow(Math.round(dx), Math.round(dy));
      if (AB && AB.moveWindow) return AB.moveWindow(Math.round(dx), Math.round(dy));
    },
    getWindowBounds() {
      if (NB && NB.getBounds) return NB.getBounds();
      return null;
    },
    setIgnoreMouse(flag) {
      if (NB && NB.setIgnoreMouse) return NB.setIgnoreMouse(!!flag);
    },
    // Windows 主进程鼠标热区守卫：上报热区矩形（窗口内坐标），穿透由主进程自己算
    hitRects(rects) {
      if (NB && NB.hitRects) { try { NB.hitRects(rects); } catch (e) {} return true; }
      return false;
    },
    setWindowSize(w, h) {
      if (NB && NB.setWindowSize) return NB.setWindowSize(Math.round(w), Math.round(h));
      if (AB && AB.resizeWindow) return AB.resizeWindow(Math.round(w), Math.round(h));
    },

    setAlwaysTop(flag) {
      if (NB && NB.setAlwaysTop) return NB.setAlwaysTop(!!flag);
      if (AB && AB.setAlwaysTop) return AB.setAlwaysTop(!!flag);
    },
    setPetSize(px) {
      if (NB && NB.setPetSize) return NB.setPetSize(px);
      if (AB && AB.setPetSize) return AB.setPetSize(px);
    },
    hideWindow() {
      if (NB && NB.hideWindow) return NB.hideWindow();
      if (AB && AB.hideWindow) return AB.hideWindow();
    },
    showWindow() { if (NB && NB.showWindow) return NB.showWindow(); },
    quit() { if (NB && NB.quit) return NB.quit(); if (AB && AB.quit) return AB.quit(); },
    minimizeToTray() { if (NB && NB.hideWindow) return NB.hideWindow(); },
    openPanelWindow() { if (NB && NB.openPanel) return NB.openPanel(); },

    /* ---------- 内置本地小模型（llama.cpp + Qwen2.5-0.5B-Instruct，本机离线跑） ----------
       状态：{ supported, engine, running, modelPresent, modelSize, modelBytes, port, base, model, modelName, phase, progress, error } */
    llmSupported() { return !!(NB && NB.llmStart) || !!(AB && AB.llmStartAsync); },
    async llmStatus() {
      try {
        if (NB && NB.llmStatus) return await NB.llmStatus();
        if (AB && AB.llmStatus) return JSON.parse(AB.llmStatus() || '{}');
      } catch (e) {}
      return { supported: false, engine: false, running: false, modelPresent: false };
    },
    llmStart(tier) {
      tier = tier || 'fast';
      if (NB && NB.llmStart) return NB.llmStart(tier);
      if (AB && AB.llmStartAsync) {
        return new Promise(resolve => {
          const id = 'm' + (++__seq);
          __llmPending[id] = resolve;
          try { AB.llmStartAsync(id, tier); } catch (e) { delete __llmPending[id]; resolve({ ok: false, error: String(e) }); }
        });
      }
      return Promise.resolve({ ok: false, supported: false, error: '这个平台暂不支持内置本地小模型' });
    },
    llmStop() {
      if (NB && NB.llmStop) return NB.llmStop();
      if (AB && AB.llmStop) { try { AB.llmStop(); } catch (e) {} }
      return Promise.resolve({ ok: true });
    },
    onLlm(cb) { this.on('llm', cb); },

    /* ---------- 插件市场：把安装直接交给 DSHA / 电脑上的 DSH ---------- */
    async installDshPlugin(spec, name, version) {
      spec = String(spec || '').trim();
      if (!spec) return { ok: false, code: 'BAD_SPEC', msg: 'empty spec' };
      if (AB && AB.installDshPlugin) {
        try {
          const raw = AB.installDshPlugin(spec, String(name || ''), String(version || ''));
          return raw ? JSON.parse(String(raw)) : { ok: false, code: 'ERROR', msg: 'no response' };
        } catch (e) { return { ok: false, code: 'ERROR', msg: String(e && e.message || e) }; }
      }
      if (NB && NB.dshInstallPlugin) {
        try { return await NB.dshInstallPlugin({ spec, name: String(name || ''), version: String(version || '') }); }
        catch (e) { return { ok: false, code: 'ERROR', msg: String(e && e.message || e) }; }
      }
      return { ok: false, code: 'UNSUPPORTED', msg: '当前平台不支持直接安装' };
    },
    async copyText(text) {
      try {
        if (AB && AB.copyText) { AB.copyText(String(text || '')); return true; }
        if (NB && NB.clipboardWrite) { await NB.clipboardWrite(String(text || '')); return true; }
        if (navigator.clipboard) { await navigator.clipboard.writeText(String(text || '')); return true; }
      } catch (e) {}
      return false;
    },

    /* ---------- 系统能力 ---------- */
    openUrl(url) {
      if (NB && NB.openUrl) return NB.openUrl(url);
      if (AB && AB.openUrl) return AB.openUrl(url);
      window.open(url, '_blank');
    },
    launchApp(name) {
      if (NB && NB.launchApp) return NB.launchApp(name);
      if (AB && AB.launchApp) return AB.launchApp(name);
      return { ok: false, msg: '当前平台不支持直接开程序' };
    },
    openQQGroup(code) {
      if (AB && AB.openQQGroup) { try { AB.openQQGroup(String(code)); return true; } catch (e) {} }
      if (NB && NB.openQQGroup) { try { NB.openQQGroup(String(code)); return true; } catch (e) {} }
      try { navigator.clipboard.writeText(String(code)); } catch (e) {}
      window.open('https://qun.qq.com/', '_blank');
      return false;
    },
    openBrowser(url) {
      if (NB && NB.openBrowser) return NB.openBrowser(url);
      if (AB && AB.openBrowser) return AB.openBrowser(url);
      window.open(url, '_blank');
      return { ok: true };
    },
    notify(title, body) {
      if (NB && NB.notify) return NB.notify(title, body);
      if (AB && AB.toast) return AB.toast(title + ' ' + body);
      try { new Notification(title, { body }); } catch (e) {}
    },
    clipboardRead() {
      if (NB && NB.clipboardRead) return NB.clipboardRead();
      if (AB && AB.clipboardRead) return AB.clipboardRead();
      return '';
    },
    startClipboardWatch(on) {
      if (NB && NB.clipboardWatch) return NB.clipboardWatch(!!on);
      if (AB && AB.clipboardWatch) return AB.clipboardWatch(!!on);
    },
    startDanmuBridge(on, port) {
      if (NB && NB.danmuBridge) return NB.danmuBridge(!!on, port);
      if (AB && AB.danmuBridge) return AB.danmuBridge(!!on, port);
      return { ok: false };
    },
    saveConfig(json) { if (NB && NB.saveConfig) return NB.saveConfig(json); },

    /* ---------- Agent 操控权限（安卓无障碍服务） ---------- */
    hasAccess() {
      if (AB && AB.hasAccess) { try { return !!AB.hasAccess(); } catch (e) { return false; } }
      return false;
    },
    openAccessSettings() {
      if (AB && AB.openAccessSettings) { try { AB.openAccessSettings(); return true; } catch (e) {} }
      return false;
    },
    /* 回调式点击：原生做完再回来，避免卡住 JS 线程 */
    tapText(t) {
      if (!(AB && AB.tapText)) return Promise.resolve('当前平台不支持');
      return new Promise(resolve => {
        const id = 'a' + (++__seq);
        let done = false;
        const finish = m => { if (!done) { done = true; resolve(m); } };
        __tapPending[id] = finish;
        setTimeout(() => finish('fail: 3 秒没反应（界面可能被挡住）'), 3200);
        try { AB.tapText(t, id); } catch (e) { finish('fail:' + e.message); }
      });
    },
    navBack() { if (AB && AB.navBack) { try { return AB.navBack(); } catch (e) {} } return 'fail'; },
    navHome() { if (AB && AB.navHome) { try { return AB.navHome(); } catch (e) {} } return 'fail'; },
    canAccess() { return !!(AB && AB.hasAccess); },
    openQQGroup(code) {
      if (AB && AB.openQQGroup) { try { AB.openQQGroup(String(code)); return true; } catch (e) {} }
      if (NB && NB.openQQGroup) { try { NB.openQQGroup(String(code)); return true; } catch (e) {} }
      try { navigator.clipboard.writeText(String(code)); } catch (e) {}
      window.open('https://qun.qq.com/', '_blank');
      return false;
    },
    isTouchThrough() { if (AB && AB.isTouchThrough) { try { return !!AB.isTouchThrough(); } catch (e) {} } return false; },
    setTouchThrough(on) {
      // 安卓走主线程的 AB.setTouchThrough（Bridge.java 里 post 到 UI 线程再改 WindowManager 布局）
      if (AB && AB.setTouchThrough) { try { return AB.setTouchThrough(!!on); } catch (e) {} }
      if (AB && AB.setClickThrough) { try { return AB.setClickThrough(!!on); } catch (e) {} }
      if (NB && NB.setTouchThrough) { try { return NB.setTouchThrough(!!on); } catch (e) {} }
      if (NB && NB.setClickThrough) { try { return NB.setClickThrough(!!on); } catch (e) {} }
    },
    orientation() {
      if (AB && AB.getOrientation) { try { return AB.getOrientation(); } catch (e) {} }
      return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
    },

    /* ---------- 语音转文字（WAV base64 → 标准 multipart） ---------- */
    async transcribe(b64wav) {
      const c = window.CFG;
      if (NB && NB.transcribe) {
        const r = await NB.transcribe({ base: c.asrBase, key: c.asrKey, model: c.asrModel || 'whisper-1', b64: b64wav });
        return (r && (r.text || '')) || '';
      }
      if (AB && AB.transcribeAsync) {
        return new Promise(resolve => {
          const id = 't' + (++__seq);
          __pending[id] = r => resolve((r && (r.text || r.content)) || '');
          AB.transcribeAsync(c.asrBase, c.asrKey || '', c.asrModel || 'whisper-1', b64wav, id);
        });
      }
      return '';
    },

    /* ---------- 语音 ----------
       Windows 2.4.5 起装了内置离线引擎（piper + zh_CN-huayan 模型），
       不依赖系统里有没有中文语音包；引擎缺失或合成失败时，按 ttsEngine 设置回退到系统语音。
       安卓走系统 TTS（TextToSpeech），逻辑不变。
       注意：这里只做"把字念出来"，没有任何音色克隆。 */
    tts(text, rate) {
      const engine = (window.CFG && window.CFG.ttsEngine) || 'auto';
      const allowNative = engine !== 'system';
      if (allowNative && NB && NB.ttsSpeak && text) {
        return NB.ttsSpeak({ text: String(text), rate: rate || 1 })
          .then(r => {
            if (r && r.ok && r.url) return this.playWav(r.url);
            if (engine === 'piper') { console.warn('[tts] 内置语音失败：' + ((r && r.error) || '未知原因')); return; }
            return this.ttsSystem(text, rate);   // auto：回退系统语音
          })
          .catch(e => {
            if (engine === 'piper') { console.warn('[tts] 内置语音异常：' + (e && e.message)); return; }
            return this.ttsSystem(text, rate);
          });
      }
      if (AB && AB.tts) { AB.tts(text, rate || 1.0); return Promise.resolve(); }
      return this.ttsSystem(text, rate);
    },

    /* 播放主进程合成好的 wav（file:// URL），结束后 resolve，方便调用方接着切状态 */
    playWav(url) {
      return new Promise(resolve => {
        try {
          if (this._ttsAudio) { try { this._ttsAudio.pause(); } catch (e) {} this._ttsAudio = null; }
          const a = new Audio(url);
          this._ttsAudio = a;
          let done = false;
          const fin = () => { if (done) return; done = true; if (this._ttsAudio === a) this._ttsAudio = null; resolve(); };
          a.onended = fin; a.onerror = fin;
          a.play().catch(fin);
          setTimeout(fin, Math.min(60000, 8000 + (a.duration || 8) * 1000));
        } catch (e) { resolve(); }
      });
    },

    ttsSystem(text, rate) {
      return new Promise(resolve => {
        try {
          if (!window.speechSynthesis) return resolve();
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'zh-CN'; u.rate = rate || 1.0; u.pitch = 1.15; u.volume = 1;
          const vs = window.speechSynthesis.getVoices().filter(v => /zh|Chinese/i.test(v.lang));
          const female = vs.find(v => /female|Xiaoxiao|Huihui|Yaoyao|Ting|Mei|女/i.test(v.name));
          if (female || vs[0]) u.voice = female || vs[0];
          u.onend = resolve; u.onerror = resolve;
          speechSynthesis.speak(u);
          setTimeout(resolve, Math.min(20000, 1200 + text.length * 220));
        } catch (e) { resolve(); }
      });
    },
    ttsStop() {
      try { if (this._ttsAudio) { this._ttsAudio.pause(); this._ttsAudio = null; } } catch (e) {}
      if (NB && NB.ttsStop) { try { NB.ttsStop(); } catch (e) {} }
      if (AB && AB.ttsStop) return AB.ttsStop();
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    },

    asrStart() {
      if (AB && AB.startASR) return AB.startASR();
      if (NB && NB.sapiStart) return NB.sapiStart();
    },
    asrStop() {
      if (AB && AB.stopASR) return AB.stopASR();
      if (NB && NB.sapiStop) return NB.sapiStop();
    },
    on(kind, fn) { (listeners[kind] = listeners[kind] || []).push(fn); },
    emit(kind, payload) { fire(kind, payload); }
  };

  // Electron 事件转发
  if (NB && NB.on) {
    NB.on('danmu', d => fire('danmu', d));
    NB.on('asr', d => fire('asr', d));
    NB.on('tray', d => fire('tray', d));
    NB.on('llm', d => fire('llm', d));
  }

  window.Bridge = Bridge;
})();

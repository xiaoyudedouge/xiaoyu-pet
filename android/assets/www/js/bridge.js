/* 平台桥：Windows(Electron preload) / Android(WebView JavascriptInterface) / 浏览器(降级) */
(function () {
  const NB = window.NativeBridge || null;         // Electron preload (window.NativeBridge)
  const AB = window.AndroidBridge || null;        // Android addJavascriptInterface('AndroidBridge')
  const platform = NB ? (NB.platform || 'windows') : (AB ? 'android' : 'browser');

  const listeners = { danmu: [], asr: [], overlay: [] };
  let __seq = 0;
  const __pending = {};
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
    else fire(kind, data);
  };
  window.__nativeOnASR = function (text, isFinal) { fire('asr', { text: text, final: !!isFinal }); };
  window.__nativeOnDanmu = function (text, user) { fire('danmu', { text: text, user: user }); };

  const Bridge = {
    platform,
    isDesktop: platform !== 'android',
    hasNative: !!(NB || AB),
    hasNativeTTS: !!(AB && AB.tts),          // 安卓走原生 TTS
    hasNativeASR: !!(AB && AB.startASR),
    _nb: NB, _ab: AB,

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

    /* ---------- 窗口 ---------- */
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

    /* ---------- 语音 ---------- */
    tts(text, rate) {
      if (AB && AB.tts) { AB.tts(text, rate || 1.0); return Promise.resolve(); }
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
  }

  window.Bridge = Bridge;
})();

/* 耳朵：免点击自动监听（系统语音 / Whisper 接口）+ VAD */
(function () {
  const Voice = {
    on: false,
    muted: false,
    mode: '',           // native | whisper
    onText: null,
    stream: null, ctx: null, src: null, analyser: null, proc: null,
    buf: [], recording: false, silence: 0, voiced: 0,
    restartTimer: null,
    chip: document.getElementById('listen'),
    chipText: document.getElementById('listenText'),

    _chipTimer: null,
    chipShow(txt) {
      if (!window.CFG.showListen) return;
      clearTimeout(this._chipTimer);
      this.chip.classList.remove('hidden');
      this.chipText.textContent = txt || '正在倾听…';
      // 2.8.8：没有语音/识别结果时 5 秒自动收起，别一直挂在屏幕中间挡画面；再说话会自动重新出现
      const wait = /识别/.test(this.chipText.textContent) ? 12000 : 5000;
      this._chipTimer = setTimeout(() => { this.chip.classList.add('hidden'); }, wait);
    },
    chipHide() { clearTimeout(this._chipTimer); this.chip.classList.add('hidden'); },

    resolveMode() {
      const c = window.CFG;
      const p = c.asrProvider || 'auto';
      if (p === 'off') return 'off';
      if (p === 'native') return Bridge.hasNativeASR ? 'native' : 'whisper';
      if (p === 'whisper') return 'whisper';
      // auto
      if (Bridge.hasNativeASR) return 'native';
      if (c.asrBase) return 'whisper';
      return 'off';
    },

    async start(onText) {
      this.stop(true);
      this.onText = onText;
      const mode = this.resolveMode();
      this.mode = mode;
      if (mode === 'off') { this.on = false; return { ok: false, mode, msg: '没有可用的语音识别，先打字吧' }; }
      this.on = true;

      if (mode === 'native') {
        Bridge.on('asr', d => this.handleNative(d));
        Bridge.asrStart();
        this.chipShow('正在倾听…');
        return { ok: true, mode };
      }

      // whisper：自己录音 + VAD
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.src = this.ctx.createMediaStreamSource(this.stream);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.src.connect(this.analyser);
        this.chipShow('正在倾听…');
        this.loop();
        return { ok: true, mode };
      } catch (e) {
        this.on = false;
        return { ok: false, mode, msg: '麦克风打不开：' + e.message };
      }
    },

    stop(silent) {
      this.on = false;
      clearTimeout(this.restartTimer);
      if (Bridge.asrStop && this.mode === 'native') { try { Bridge.asrStop(); } catch (e) {} }
      try { if (this.proc) this.proc.disconnect(); } catch (e) {}
      try { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { if (this.ctx) this.ctx.close(); } catch (e) {}
      this.stream = null; this.ctx = null; this.analyser = null; this.buf = []; this.recording = false;
      if (!silent) this.chipHide();
    },

    handleNative(d) {
      if (!this.on || !d || !d.text) return;
      if (this.muted) return;
      const txt = d.text.trim();
      if (!txt) return;
      this.chipShow('听清了：' + txt);
      if (d.final !== false) {
        this.chipHide();
        if (this.onText) this.onText(txt);
        // 连续监听：重新开一轮
        this.restartTimer = setTimeout(() => { if (this.on && this.mode === 'native') Bridge.asrStart(); }, 600);
      }
    },

    loop() {
      if (!this.analyser) return;
      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const rec = this.ctx.createScriptProcessor(4096, 1, 1);
      const chunks = [];
      rec.onaudioprocess = (e) => {
        if (!this.recording) return;
        chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };
      this.proc = rec;
      this.src.connect(rec);
      rec.connect(this.ctx.destination);
      this._chunks = chunks;

      const tick = () => {
        if (!this.on || !this.analyser) return;
        this.analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
        const rms = Math.sqrt(sum / data.length);
        const th = 0.012 / (window.CFG.sens || 1);
        const speaking = rms > th && !this.muted;

        if (speaking) {
          this.voiced += 1; this.silence = 0;
          if (!this.recording && this.voiced > 4) {
            this.recording = true; this._chunks.length = 0;
            this.chipShow('正在倾听…');
          }
        } else {
          this.voiced = Math.max(0, this.voiced - 1);
          if (this.recording) { this.silence += 1; }
        }

        if (this.recording && this.silence > 12) {   // ~0.7s 静音即收尾
          this.recording = false;
          const pcm = this.merge(this._chunks);
          this._chunks.length = 0;
          if (pcm.length > 8000) this.transcribe(pcm);
          else this.chipShow('正在倾听…');
        }
        requestAnimationFrame(tick);
      };
      tick();
    },

    merge(chunks) {
      let len = 0; chunks.forEach(c => len += c.length);
      const out = new Float32Array(len);
      let o = 0; chunks.forEach(c => { out.set(c, o); o += c.length; });
      return out;
    },

    encodeWav(pcm, sr) {
      const target = 16000;
      const ratio = sr / target;
      const n = Math.floor(pcm.length / ratio);
      const data = new Int16Array(n);
      for (let i = 0; i < n; i++) {
        const v = Math.max(-1, Math.min(1, pcm[Math.floor(i * ratio)]));
        data[i] = v < 0 ? v * 0x8000 : v * 0x7FFF;
      }
      const buf = new ArrayBuffer(44 + data.length * 2);
      const v = new DataView(buf);
      const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      ws(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); ws(8, 'WAVE');
      ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, target, true); v.setUint32(28, target * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      ws(36, 'data'); v.setUint32(40, data.length * 2, true);
      new Int16Array(buf, 44).set(data);
      return new Blob([buf], { type: 'audio/wav' });
    },

    async transcribe(pcm) {
      const c = window.CFG;
      if (!c.asrBase) { this.chipHide(); return; }
      this.chipShow('正在识别…');
      try {
        const wav = this.encodeWav(pcm, this.ctx.sampleRate);
        const b64 = await blobToBase64(wav);
        let txt = '';
        if (Bridge.transcribe) {
          txt = await Bridge.transcribe(b64);
        } else {
          // 浏览器直连（服务端需允许跨域）
          const fd = new FormData();
          fd.append('file', wav, 'speech.wav');
          fd.append('model', c.asrModel || 'whisper-1');
          fd.append('language', 'zh');
          const headers = c.asrKey ? { Authorization: 'Bearer ' + c.asrKey } : {};
          const r = await fetch(c.asrBase.replace(/\/+$/, '') + '/audio/transcriptions', { method: 'POST', headers, body: fd });
          const j = await r.json();
          txt = j.text || '';
        }
        this.chipHide();
        if (txt && this.onText && !this.muted) this.onText(txt.trim());
      } catch (e) {
        this.chipHide();
      }
    },

    setMuted(m) { this.muted = m; }
  };

  function blobToBase64(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(',')[1] || '');
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
  }

  document.getElementById('listenCancel').addEventListener('click', () => {
    Voice.stop(); Pet.sayQuiet('耳朵先关一会儿。');
    window.CFG.autoListen = false; window.CONFIG.save();
  });

  window.Voice = Voice;
})();

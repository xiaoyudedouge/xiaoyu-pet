/* 直播模式：自动接评论 → 念出来 → 回话 */
(function () {
  const Live = {
    running: false,
    queue: [],
    busy: false,
    lastTexts: [],
    lastTs: 0,

    start() {
      const c = window.CFG;
      if (!c.liveOn) { this.stop(); return; }
      if (location.search.indexOf('overlay=1') >= 0) return;   // 悬浮窗只显示，接评论由主界面那份负责
      if (this.running) return;                                // 重复 start 会重复注册监听、重复轮询剪贴板
      this.running = true;
      if (!this._h) this._h = d => this.push(d && d.text, d && d.user);
      Bridge.on('danmu', this._h);
      if (c.liveSource === 'clipboard') Bridge.startClipboardWatch(true);
      if (c.liveSource === 'bridge') Bridge.startDanmuBridge(true, parseInt(c.livePort || '47653'));
      Pet.sayQuiet('直播模式开了，骂我的我记着。');
    },

    stop() {
      this.running = false;
      Bridge.startClipboardWatch(false);
      Bridge.startDanmuBridge(false, 0);
    },

    push(text, user) {
      if (!text) return;
      const t = String(text).trim().replace(/\s+/g, ' ');
      if (!t || t.length < 1) return;
      if (this.lastTexts.includes(t)) return;
      this.lastTexts.push(t); if (this.lastTexts.length > 8) this.lastTexts.shift();
      this.queue.push({ text: t, user: user || '观众' });
      this.drain();
    },

    async drain() {
      if (this.busy || !this.queue.length) return;
      this.busy = true;
      const item = this.queue.shift();
      try { await this.react(item); } catch (e) {}
      this.busy = false;
      if (this.queue.length) setTimeout(() => this.drain(), 1200);
    },

    async react(item) {
      const c = window.CFG;
      const name = c.petName;
      const text = item.text;
      // 过滤：纯表情/太短/广告
      if (c.liveFilter && /^(哈+|6+|\.+|？+|\?+|顶|来了|加油)$/.test(text)) return;

      if (c.liveRead) {
        Pet.sayQuiet(item.user + '：' + text);
        await sleep(1500);
      }

      const called = new RegExp(name).test(text) || /小鱼|大肥鱼/.test(text);
      const prompt = `【直播间弹幕】${item.user} 说：「${text}」\n你要像直播间的吉祥物一样，用一句很短的话回应它（20字内，可以嘴硬、可以摆烂、可以撒娇）。${called ? '弹幕在点你的名。' : ''}`;
      const r = await AI.chat(prompt, { forceLLM: true });
      Pet.say(r.text);
      if (c.ttsOn) {
        Voice.setMuted(true);
        await (window.xySpeak || Bridge.tts)(r.text, c.ttsRate);
        Voice.setMuted(false);
      }
    },

    manual(text, user) { this.push(text, user || '观众'); }
  };

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  window.Live = Live;
})();

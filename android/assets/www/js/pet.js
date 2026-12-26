/* 桌宠内核：动作状态机 / 气泡 / 特效 / 桌面漫游 / 拖拽 */
(function () {
  const wrap = document.getElementById('petWrap');
  const img = document.getElementById('pet');
  const fx = document.getElementById('fx');
  const bubble = document.getElementById('bubble');
  const bWho = bubble.querySelector('.who');
  const bTxt = bubble.querySelector('.txt');

  const SPRITE = { idle: 'assets/dshpet/idle.png', blink: 'assets/dshpet/idle.png' };  // 只有新形象一套，blink 仅为兼容旧引用保留

  const Pet = {
    state: 'idle',
    scale: 1,
    voiceOn: true,
    busy: false,
    lastInteract: Date.now(),
    sleepTimer: null,
    roamTimer: null,
    blinkTimer: null,
    moveAnim: null,
    bubbleTimer: null,
    zzzTimer: null,

    init(cfg) {
      this.scale = 1;
      this.applySize(cfg.petSize || 220);
      this.startBlink();
      this.bindDrag();
      this.scheduleRoam(cfg);
      this.resetIdleTimer(cfg);
      this.setName(cfg.petName || '小鱼');
    },

    setName(n) {
      this.name = n || '小鱼';
      bWho.textContent = this.name + '：';
      document.getElementById('phTitle').textContent = n + ' 陪你打游戏';
    },

    applySize(px) {
      img.style.height = px + 'px';
      this.basePx = px;
      document.documentElement.style.setProperty('--bubble-bottom', (px + 22) + 'px');
    },

    /* ---------- 状态 ---------- */
    setState(s) {
      this.state = s;
      wrap.className = '';
      if (s === 'walk') wrap.classList.add('walk');
      else if (s === 'sleep') wrap.classList.add('sleep');
      else if (s === 'hiss') wrap.classList.add('hiss');
      else if (s === 'talk') wrap.classList.add('talk');
      else if (s === 'dance') wrap.classList.add('dance');
      else if (s === 'happy') wrap.classList.add('happy');
      if (s === 'sleep') this.startZzz(); else this.stopZzz();
      if (s === 'sleep') img.src = SPRITE.blink; else if (s !== 'blink') img.src = SPRITE.idle;
    },

    resetIdle() { this.lastInteract = Date.now(); if (this.state === 'sleep') this.wake(true); },

    /* ---------- 眨眼 ---------- */
    /* 新形象自带待机动画（webm），不再用两张图交替假装眨眼 */
    startBlink() { clearInterval(this.blinkTimer); },

    /* ---------- 气泡 ---------- */
    say(text, ms) {
      if (!text) return;
      clearTimeout(this.bubbleTimer);
      bTxt.textContent = '';
      bWho.style.display = '';
      bubble.classList.remove('hidden');
      this.setState('talk');
      // 打字机
      let i = 0;
      const full = String(text);
      const speed = full.length > 40 ? 22 : 38;
      const tick = () => {
        i += 1;
        bTxt.textContent = full.slice(0, i);
        if (i < full.length) setTimeout(tick, speed);
      };
      tick();
      const hold = ms || Math.max(2600, Math.min(14000, 1400 + full.length * 160));
      this.bubbleTimer = setTimeout(() => {
        bubble.classList.add('hidden');
        if (this.state === 'talk') this.setState('idle');
      }, hold);
      this.lastInteract = Date.now();
    },

    sayQuiet(text) { // 不切换状态的小提示（用于系统提示）
      bTxt.textContent = text; bubble.classList.remove('hidden');
      clearTimeout(this.bubbleTimer);
      this.bubbleTimer = setTimeout(() => bubble.classList.add('hidden'), 4200);
    },

    hideBubble() { bubble.classList.add('hidden'); },

    /* ---------- 特效 ---------- */
    particle(txt, x, y, delay) {
      const d = document.createElement('div');
      d.className = 'particle'; d.textContent = txt;
      d.style.left = (x || 50) + '%'; d.style.top = (y || 40) + '%';
      d.style.animationDelay = (delay || 0) + 'ms';
      fx.appendChild(d); setTimeout(() => d.remove(), 2000);
    },
    puff() {
      for (let i = 0; i < 5; i++) {
        const d = document.createElement('div');
        d.className = 'puff';
        d.style.left = (48 + Math.random() * 20) + '%';
        d.style.top = (46 + Math.random() * 12) + '%';
        d.style.animationDelay = (i * 60) + 'ms';
        fx.appendChild(d); setTimeout(() => d.remove(), 1200);
      }
    },
    startZzz() {
      this.stopZzz();
      const add = () => this.particle('Z', 62, 30, 0);
      add();
      this.zzzTimer = setInterval(add, 900);
    },
    stopZzz() { clearInterval(this.zzzTimer); this.zzzTimer = null; fx.innerHTML = ''; },

    /* ---------- 动作 ---------- */
    async walk(dx) {
      if (this.busy) return;
      const dist = dx == null ? (Math.random() > .5 ? 1 : -1) * (80 + Math.random() * 140) : dx;
      this.setState('walk');
      await this.moveBy(dist, 26); // 26ms/帧
      this.setState('idle');
    },

    moveBy(dist, stepMs) {
      return new Promise(resolve => {
        const bounds = Bridge.getWindowBounds && Bridge.getWindowBounds();
        const steps = Math.max(8, Math.round(Math.abs(dist) / 6));
        const per = dist / steps;
        let i = 0;
        const go = () => {
          if (i >= steps) return resolve();
          Bridge.moveWindow(per, 0);
          i++;
          if (this.state !== 'walk' && this.state !== 'sleep') this.setState('walk');
          this.moveAnim = setTimeout(go, stepMs || 26);
        };
        go();
      });
    },

    sleep(silent) {
      if (this.state === 'sleep') return;
      this.setState('sleep');
      if (!silent) this.say('本鱼先躺一会…不许叫。', 3000);
    },

    wake(greeting) {
      if (this.state !== 'sleep') return;
      this.setState('idle');
      if (greeting) this.say('睡醒了？');
    },

    big() { this.setState('happy'); this.scale = 2.1; this.applyTransform(); setTimeout(() => this.setState('idle'), 900); },
    small() { this.setState('happy'); this.scale = 0.45; this.applyTransform(); setTimeout(() => this.setState('idle'), 900); },
    normal() { this.scale = 1; this.applyTransform(); },
    applyTransform() {
      wrap.style.transform = `scale(${this.scale})`;
    },

    hiss() {
      this.setState('hiss'); this.puff();
      this.say('哈——！', 1200);
      setTimeout(() => this.setState('idle'), 900);
    },

    dance() {
      this.setState('dance');
      setTimeout(() => this.setState('idle'), 2200);
    },

    happy(n) {
      this.setState('happy');
      for (let i = 0; i < (n || 3); i++) this.particle('♥', 30 + Math.random() * 40, 50, i * 120);
      setTimeout(() => this.setState('idle'), 1500);
    },

    do(action) {
      switch (action) {
        case 'walk': return this.walk();
        case 'sleep': return this.sleep();
        case 'wake': return this.wake(true);
        case 'big': return this.big();
        case 'small': return this.small();
        case 'normal': return this.normal();
        case 'hiss': return this.hiss();
        case 'dance': return this.dance();
        case 'happy': return this.happy();
        case 'back': return this.walk(-220);
        case 'hide': return Bridge.hideWindow();
        default: return;
      }
    },

    /* ---------- 定时：漫游 / 睡觉 ---------- */
    scheduleRoam(cfg) {
      clearTimeout(this.roamTimer);
      if (!cfg.roaming) return;
      this.roamTimer = setTimeout(async () => {
        if (this.state === 'idle' && Date.now() - this.lastInteract > 6000) {
          await this.walk();
        }
        this.scheduleRoam(cfg);
      }, 12000 + Math.random() * 16000);
    },

    resetIdleTimer(cfg) {
      clearInterval(this.sleepTimer);
      this.sleepTimer = setInterval(() => {
        if (!cfg.autoSleep) return;
        if (this.state === 'idle' && Date.now() - this.lastInteract > 75000) this.sleep(true);
      }, 8000);
    },

    /* ---------- 拖拽（桌宠随手拖着走） ---------- */
    bindDrag() {
      let dragging = false, lx = 0, ly = 0, moved = 0;
      const down = (e) => {
        dragging = true; moved = 0;
        const p = e.touches ? e.touches[0] : e;
        lx = p.clientX; ly = p.clientY;
        this.resetIdle();
        Bridge.setIgnoreMouse && Bridge.setIgnoreMouse(false);
      };
      const move = (e) => {
        if (!dragging) return;
        const p = e.touches ? e.touches[0] : e;
        const dx = p.clientX - lx, dy = p.clientY - ly;
        if (Math.abs(dx) + Math.abs(dy) > 0) {
          Bridge.moveWindow(dx, dy); moved += Math.abs(dx) + Math.abs(dy);
        }
        lx = p.clientX; ly = p.clientY;
        if (e.cancelable) e.preventDefault();
      };
      const up = () => {
        if (!dragging) return;
        dragging = false;
        if (moved < 6) this.onTap && this.onTap();
      };
      wrap.addEventListener('mousedown', down);
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      wrap.addEventListener('touchstart', down, { passive: true });
      window.addEventListener('touchmove', move, { passive: false });
      window.addEventListener('touchend', up);
    }
  };

  window.Pet = Pet;
})();

/* 桌宠内核：动作状态机 / 气泡 / 特效 / 桌面漫游 / 拖拽 */
(function () {
  const wrap = document.getElementById('petWrap');
  const img = document.getElementById('pet');
  const fx = document.getElementById('fx');
  const bubble = document.getElementById('bubble');
  const bWho = bubble.querySelector('.who');
  const bTxt = bubble.querySelector('.txt');

  const SPRITE = { idle: 'assets/dshpet/idle.png', blink: 'assets/dshpet/idle.png' };  // 只有新形象一套，blink 仅为兼容旧引用保留
  const imgB = document.getElementById('petB');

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
      this.bindResize();
      this.scheduleRoam(cfg);
      this.resetIdleTimer(cfg);
      this.setName(cfg.petName || '小鱼');
    },

    setName(n) {
      this.name = n || '小鱼';
      bWho.textContent = this.name + '：';
      document.getElementById('phTitle').textContent = (window.I18N && I18N.t) ? I18N.t('{0} 陪你打游戏', n) : (n + ' 陪你打游戏');
    },

    /* 兼容老配置：造型只有一套（视频原图） */
    setSkin() {},

    applySize(px) {
      // 悬浮窗里只显示桌宠，按配置大小再缩到 65%（默认 220 → 143dp），不占大半个屏幕；窗口由原生同步收紧
      const overlayMode = !!(window.Bridge && Bridge.isOverlay);
      const real = overlayMode ? Math.max(120, Math.round(px * 0.65)) : px;
      img.style.height = real + 'px';
      if (imgB) imgB.style.height = real + 'px';
      const v = document.getElementById('petV');
      if (v) v.style.height = real + 'px';
      this.basePx = px;
      document.documentElement.style.setProperty('--pet-px', real + 'px');
      document.documentElement.style.setProperty('--bubble-bottom', (real + 62) + 'px');
      // 变大号时别把角色顶出界面
      try { if (this.clampPosNow) this.clampPosNow(); } catch (e) {}
    },

    /* ---------- 冻结：彻底停止一切动画与定时器（省电，也防整机被 drag） ---------- */
    pauseAll() {
      this.paused = true;
      try {
        clearInterval(this.blinkTimer); clearInterval(this.sleepTimer);
        clearInterval(this.zzzTimer); clearTimeout(this.roamTimer);
        clearTimeout(this.bubbleTimer); clearTimeout(this.moveAnim);
        this.roamTimer = this.bubbleTimer = this.moveAnim = null;
        fx.innerHTML = '';
        document.body.classList.add('still');
        wrap.style.animation = 'none';
      } catch (e) {}
    },
    resumeAll() {
      this.paused = false;
      const cfg = window.CFG || {};
      document.body.classList.remove('still');
      wrap.style.animation = '';
      this.startBlink(); this.scheduleRoam(cfg); this.resetIdleTimer(cfg);
      if (this.state !== 'idle') this.setState('idle');
      this.resetIdle();
    },

    /* ---------- 状态 ---------- */
    setState(s) {
      this.state = s;
      if (this.paused) { wrap.className = ''; return; }
      wrap.className = '';
      if (s === 'walk') wrap.classList.add('walk');
      else if (s === 'sleep') wrap.classList.add('sleep');
      else if (s === 'hiss') wrap.classList.add('hiss');
      else if (s === 'talk') wrap.classList.add('talk');
      else if (s === 'dance') wrap.classList.add('dance');
      else if (s === 'happy') wrap.classList.add('happy');
      if (s === 'sleep') { this.startZzz(); wrap.classList.add('blinking'); }
      else { this.stopZzz(); wrap.classList.remove('blinking'); }
    },

    resetIdle() { this.lastInteract = Date.now(); if (this.state === 'sleep') this.wake(true); },

    /* ---------- 眨眼 ---------- */
    /* 新形象自带待机动画（webm），不再用两张图交替假装眨眼 */
    startBlink() { clearInterval(this.blinkTimer); },

    /* ---------- 气泡 ---------- */
    say(text, ms) {
      if (!text || text === 'null' || text === 'undefined') return;  // 兜住上游把 null 拼成字符串的回归
      if (this.paused) this.resumeAll();
      clearTimeout(this.bubbleTimer);
      bTxt.textContent = '';
      bWho.style.display = '';
      bubble.classList.remove('hidden');
      this.setState('talk');
      // 打字机
      let i = 0;
      // 先翻成当前语言再打字：逐字写入的中间态永远匹配不到词表，
      // 不先翻会出现「繁体界面里气泡还是简体」。
      const raw = String(text);
      // 中文是源语言，I18N.tr 在这里返回 null，必须用 tx（翻不了就回原文）
      const L = window.I18N;
      const full = L ? String(L.tx ? L.tx(raw) : L.t(raw)) : raw;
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
      if (!text || text === 'null' || text === 'undefined') return;
      if (this.paused) this.resumeAll();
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
      if (window.CFG && window.CFG.perf) return;
      fx.appendChild(d); setTimeout(() => d.remove(), 2000);
    },
    puff() {
      for (let i = 0; i < 5; i++) {
        const d = document.createElement('div');
        d.className = 'puff';
        d.style.left = (48 + Math.random() * 20) + '%';
        d.style.top = (46 + Math.random() * 12) + '%';
        d.style.animationDelay = (i * 60) + 'ms';
        if (!(window.CFG && window.CFG.perf)) { fx.appendChild(d); setTimeout(() => d.remove(), 1200); }
      }
    },
    startZzz() {
      this.stopZzz();
      const add = () => this.particle('Z', 62, 30, 0);
      add();
      this.zzzTimer = setInterval(add, (window.CFG && window.CFG.perf) ? 1600 : 1000);
    },
    stopZzz() { clearInterval(this.zzzTimer); this.zzzTimer = null; fx.innerHTML = ''; },

    /* ---------- 动作 ---------- */
    async walk(dx) {
      if (this.busy) return;
      const dist = dx == null ? (Math.random() > .5 ? 1 : -1) * (120 + Math.random() * 140) : dx;
      this.setState('walk');
      // 和 dsh-pet 一样按步子走一会儿（约 1.3~2.7 秒），走路动画不是一闪而过
      await this.moveBy(dist, 64); // 64ms/帧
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
          this.moveAnim = setTimeout(go, stepMs || 42);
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

    big() { this.setState('happy'); this.scale = 1.95; this.applyTransform(); setTimeout(() => this.setState('idle'), 900); },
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
      setTimeout(() => this.setState('idle'), 3200);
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

    /* ---------- 拖拽（手感对齐 dsh-pet：过阻尼弹簧跟手 + 松手甩抛 + 落地 Q 弹） ----------
       Windows：交给主进程用系统光标轮询并自己跑物理，鼠标移出小窗口也不会断。
       安卓/浏览器：主界面是全屏页面，窗口本身动不了（Bridge.moveWindow 只在悬浮窗
       服务存在时生效），改成页面内自由摆放；悬浮窗模式（?overlay=1）窗口位置由原生
       服务控，用 moveWindow 增量跟手。 */
    bindDrag() {
      const F = window.DRAGFEEL;
      const FEEL = F.PetFeel;
      const win32 = !!(Bridge.dragStart && Bridge.platform === 'windows');
      const overlay = !win32 && !!(Bridge.isOverlay || /[?&]overlay=1/.test(location.search) || /[?&#]overlay=1/.test(location.hash)) && !!Bridge.moveWindow;
      const POS_KEY = 'xy_pet_pos';
      let dragging = false, moved = 0, startX = 0, startY = 0;
      let ox = 0, oy = 0, sx = 0, sy = 0;
      let trail = [], dragL = null;
      let follow = null, flight = null, walkingShown = false;
      let ovSent = { x: 0, y: 0 };

      // 边界按角色那张图算，不按 #petWrap 算：主界面里 wrap 是全屏宽的 flex 容器，
      // 拿它的 rect 会让可移动的水平范围变成 0（表现就是「只能上下滑」）。
      const baseRect = () => {
        const el = document.getElementById('pet') || wrap;
        const t = wrap.style.transform;
        const pt = el.style.transform, pa = el.style.animation;
        // 量的时候把 wrap 位移、#pet 自己的待机 bob / 拖动放大旋转都临时摘掉，拿到稳定的布局矩形；
        // 否则动画转一点点角度，包围盒就变宽十几像素，夹边界时会算错、松手后贴边溢出
        wrap.style.transform = 'none';
        el.style.transform = 'none'; el.style.animation = 'none';
        const r = el.getBoundingClientRect();
        wrap.style.transform = t; el.style.transform = pt; el.style.animation = pa;
        return r;
      };
      // 2.9.1：桌宠不许出界面——整个角色必须完整留在可视区域里（拖不出、甩不出去、也不许缩到只剩一条边）。
      // 2.9.2：立绘/动画帧是 640×360，人物只画在中间一小块（idle.png 非透明像素 x 33.3%~66.6%、y 17.5%~91.7%），
      // 两侧全是透明留白；如果按整个 <img> 的盒子算，391px 宽的透明框在 390px 宽的手机上横向余量正好是 0，
      // 又变成 2.7.5 修过的「只能上下拖」。边界改按可见人物本体算，透明边可以出界面、人物本体不许出去。
      const BODY = { x0: 0.333, x1: 0.666, y0: 0.175, y1: 0.917 };
      const limits = (pad) => {
        const r = baseRect();
        const m = pad || 0;
        const bx = r.left + r.width * BODY.x0, bw = r.width * (BODY.x1 - BODY.x0);
        const by = r.top + r.height * BODY.y0, bh = r.height * (BODY.y1 - BODY.y0);
        let bottom = window.innerHeight;
        const bar = document.getElementById('bar');
        if (bar && bar.offsetParent !== null) {
          const br = bar.getBoundingClientRect();
          if (br.height > 0 && br.top > 0 && br.top < bottom) bottom = br.top;
        }
        const minX = m - bx;
        const maxX = Math.max(minX, window.innerWidth - m - bw - bx);
        const minY = m - by;
        const maxY = Math.max(minY, bottom - m - bh - by);
        return { minX, maxX, minY, maxY, w: bw, h: bh, bottom };
      };
      const clampPos = () => {
        const L = limits(0);
        ox = Math.min(Math.max(ox, L.minX), Math.max(L.minX, L.maxX));
        oy = Math.min(Math.max(oy, L.minY), Math.max(L.minY, L.maxY));
      };
      const savePos = () => {
        if (overlay) return;
        try { localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(ox), y: Math.round(oy) })); } catch (e) {}
      };
      const applyPos = () => {
        if (win32) return;
        if (overlay) {
          // 以整数累计位移发给原生，避免每帧四舍五入丢步/多走；ovSent 记的是已经发出去的整数总位移
          const tx = Math.round(ox), ty = Math.round(oy);
          const dx = tx - ovSent.x, dy = ty - ovSent.y;
          if (!dx && !dy) return;
          try { Bridge.moveWindow(dx, dy); } catch (e) {}
          ovSent.x = tx; ovSent.y = ty;
          return;
        }
        wrap.style.transform = 'translate(' + ox.toFixed(1) + 'px,' + oy.toFixed(1) + 'px)';
      };
      const stopFollow = () => { if (follow) { cancelAnimationFrame(follow.frame); follow = null; } };
      const stopFlight = () => { if (flight) { cancelAnimationFrame(flight.frame); flight = null; } };

      // 弹簧跟手：目标逐帧更新，盒子过阻尼追过去，抹掉指针抖动（与 dsh-pet 同一组 K/C）
      const startFollow = (tx, ty) => {
        stopFollow();
        const st = { vx: 0, vy: 0, tx: tx, ty: ty, last: performance.now(), frame: 0 };
        const step = () => {
          const now = performance.now();
          const dt = Math.min(1 / 30, Math.max(0.001, (now - st.last) / 1000));
          st.last = now;
          st.vx = F.springStep(st.vx, ox, st.tx, dt, 1);
          st.vy = F.springStep(st.vy, oy, st.ty, dt, 1);
          ox += st.vx * dt; oy += st.vy * dt;
          // 弹簧过冲也不许越过界面边界
          if (dragL) {
            ox = Math.min(Math.max(ox, dragL.minX), Math.max(dragL.minX, dragL.maxX));
            oy = Math.min(Math.max(oy, dragL.minY), Math.max(dragL.minY, dragL.maxY));
          }
          applyPos();
          st.frame = requestAnimationFrame(step);
        };
        st.frame = requestAnimationFrame(step);
        follow = st;
      };

      // 松手甩抛：重力 + 边界反弹 + 接触面摩擦，落地按冲击速度 Q 弹一下
      const startFlight = (vel) => {
        stopFollow(); stopFlight();
        const L = limits();
        const st = {
          vx: vel.vx, vy: vel.vy,
          box: { x: ox, y: oy, w: L.w, h: L.h },
          bounds: { x: L.minX, y: L.minY, w: (L.maxX - L.minX) + L.w, h: (L.maxY - L.minY) + L.h },
          last: performance.now(), born: performance.now(), frame: 0
        };
        const step = () => {
          const now = performance.now();
          const dt = Math.min(1 / 30, Math.max(0.001, (now - st.last) / 1000));
          st.last = now;
          const r = F.bounceStep(st.box, { vx: st.vx, vy: st.vy }, dt, st.bounds);
          st.vx = r.vx; st.vy = r.vy; ox = st.box.x; oy = st.box.y;
          applyPos();
          if (r.impact > 120) FEEL.impact(r.impact);
          FEEL.tilt(st.vx, st.vy);
          // 静止判定；另外最多飞 4 秒就落定，别让它在边界之间弹个没完
          if ((Math.hypot(st.vx, st.vy) < F.P.REST_SPEED && r.impact < 60) || now - st.born > 3000) {
            flight = null; FEEL.rest();
            // 落地后按正常（未放大）尺寸再夹一次，保证最终停在界面内
            clampPos(); applyPos(); savePos(); return;
          }
          st.frame = requestAnimationFrame(step);
        };
        st.frame = requestAnimationFrame(step);
        flight = st;
      };

      if (win32 && Bridge.onDragFeel) {
        Bridge.onDragFeel((d) => {
          if (!d) return;
          if (d.kind === 'tilt') FEEL.tilt(d.vx || 0, d.vy || 0);
          else if (d.kind === 'impact') FEEL.impact(d.speed || 600);
          else if (d.kind === 'rest') FEEL.rest();
        });
      }

      if (!win32 && !overlay) {
        try {
          const s = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
          if (s && Number.isFinite(s.x) && Number.isFinite(s.y)) { ox = s.x; oy = s.y; }
        } catch (e) {}
        // 启动时也夹一次：老版本可能把位置存在界面外，升级后要拉回来
        clampPos(); applyPos();
        window.addEventListener('resize', () => { stopFlight(); stopFollow(); clampPos(); applyPos(); });
        setTimeout(() => { clampPos(); applyPos(); }, 600);
        window.addEventListener('orientationchange', () => setTimeout(() => { stopFlight(); stopFollow(); clampPos(); applyPos(); }, 300));
      }
      // 供尺寸变化（拖右下角改大小 / 屏幕信息应用大小）后重新夹回界面内
      this.clampPosNow = () => {
        if (win32 || overlay) return;
        try { if (flight) return; clampPos(); applyPos(); savePos(); } catch (e) {}
      };

      // 指针位置一律优先取屏幕坐标：窗口本身在动时 client 坐标会跟着漂
      const px = (p) => (typeof p.screenX === 'number' && p.screenX ? p.screenX : p.clientX);
      const py = (p) => (typeof p.screenY === 'number' && p.screenY ? p.screenY : p.clientY);

      const push = (x, y) => {
        const now = performance.now();
        trail.push({ t: now, x: x, y: y });
        trail = F.trimTrail(trail, now);
      };

      const down = (e) => {
        if (e.target && e.target.id === 'sizeGrip') return;
        dragging = true; moved = 0; this.dragging = true; walkingShown = false;
        stopFlight(); stopFollow();
        const p = e.touches ? e.touches[0] : e;
        startX = px(p); startY = py(p);
        // 悬浮窗的 ox/oy 只表示「本次拖动累计位移」，每次按下从 0 算；原生窗口已经在上次位置，不能再把旧偏移当增量发一遍
        if (overlay) { ox = 0; oy = 0; }
        sx = ox; sy = oy; ovSent = { x: 0, y: 0 };
        dragL = (win32 || overlay) ? null : limits(18);  // 悬浮窗只有相对位移，读不到屏幕尺寸，别夹；页内拖动预留放大/倾斜的余量
        trail = [{ t: performance.now(), x: startX, y: startY }];
        wrap.classList.add('dragging');
        FEEL.hold(true);
        try { window.PetAct && window.PetAct.drag(); } catch (e) {}
        this.resetIdle();
        Bridge.setIgnoreMouse && Bridge.setIgnoreMouse(false);
        if (win32) { try { Bridge.dragStart(); } catch (err) {} }
        else startFollow(sx, sy);
      };

      const move = (e) => {
        if (!dragging) return;
        if (e.type === 'mousemove' && e.buttons === 0) { up(); return; }
        const p = e.touches ? e.touches[0] : e;
        const dx = px(p) - startX, dy = py(p) - startY;
        moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
        // 真正在移动（不是按住不动）时播 dsh-pet 的走路动作池，别一直举着「悬空拖拽」姿势
        if (!walkingShown && moved > 8) {
          walkingShown = true;
          try { window.PetAct && PetAct.walking && PetAct.walking(); } catch (e) {}
        }
        push(px(p), py(p));
        if (!win32 && follow) {
          const L = dragL;
          follow.tx = L ? Math.min(Math.max(sx + dx, L.minX), Math.max(L.minX, L.maxX)) : sx + dx;
          follow.ty = L ? Math.min(Math.max(sy + dy, L.minY), Math.max(L.minY, L.maxY)) : sy + dy;
        }
        if (e.cancelable) e.preventDefault();
      };

      const up = async () => {
        if (!dragging) return;
        dragging = false; this.dragging = false;
        wrap.classList.remove('dragging');
        try { window.PetAct && window.PetAct.idle(); } catch (e) {}
        if (win32) {
          let v = null;
          if (Bridge.dragEnd) {
            try {
              const r = await Bridge.dragEnd();
              if (r) { if (r.moved != null) moved = Math.max(moved, r.moved); v = r.velocity || null; }
            } catch (err) {}
          }
          // 抛飞由主进程接着跑（窗口级），这里只等它的 tilt / impact / rest 事件
          if (!v) FEEL.rest();
        } else {
          const finX = follow ? follow.tx : ox, finY = follow ? follow.ty : oy;
          stopFollow();
          const vel = F.estimateReleaseVelocity(trail, performance.now(), 1);
          if (vel && !overlay) {
            const sp = Math.hypot(vel.vx, vel.vy);
            startFlight(vel);
            // 甩得够快 = 甩飞，播一段害怕反应
            if (sp > 1600) { try { window.PetAct && PetAct.scared(); } catch (e) {} }
          } else if (overlay) {
            // 悬浮窗不夹页内边界，把最后没追上的位移补齐后清零计数（原生记窗口位置，下次拖动继续从 0 增量走）
            FEEL.rest();
            ox = finX; oy = finY; applyPos();
            ox = 0; oy = 0; ovSent = { x: 0, y: 0 };
          } else { FEEL.rest(); clampPos(); applyPos(); savePos(); }
        }
        if (moved < 10) {
          try { window.PetAct && window.PetAct.clickRandom(); } catch (e) {}
          this.onTap && this.onTap();
        }
        else if (moved > 140) { try { this.say && this.say('放我下来～', 2200); } catch (e) {} }
      };

      // 位置复位（设置里「让小鱼回原位」用）
      this.resetPos = () => {
        stopFlight(); stopFollow();
        ox = 0; oy = 0; ovSent = { x: 0, y: 0 };
        try { localStorage.removeItem(POS_KEY); } catch (e) {}
        applyPos();
      };

      window.addEventListener('blur', () => { if (dragging) up(); });
      wrap.addEventListener('mousedown', down);
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      wrap.addEventListener('touchstart', down, { passive: true });
      window.addEventListener('touchmove', move, { passive: false });
      window.addEventListener('touchend', up);
    },

    /* ---------- 右下角拖拽改大小（Windows 改窗口、安卓改悬浮窗 / 页内角色高度） ---------- */
    bindResize() {
      const F = window.DRAGFEEL;
      const FEEL = F.PetFeel;
      const grip = document.getElementById('sizeGrip');
      if (!grip) return;
      let on = false, gripY = 0, px0 = 220, lastPx = 0;
      const clamp = (v) => Math.max(140, Math.min(420, Math.round(v)));
      const apply = (px) => {
        this.applySize(px);
        try { if (this.clampPosNow) this.clampPosNow(); } catch (e) {}
        try { if (this.fitWindow) this.fitWindow(px); } catch (e) {}
        try { if (window.CONFIG) window.CONFIG.petSize = px; } catch (e) {}
        try { if (Bridge._ab && Bridge._ab.setPetPx) Bridge._ab.setPetPx(px); } catch (e) {}
      };
      const down = (e) => {
        on = true; grip.classList.add('grabbing');
        const p = e.touches ? e.touches[0] : e;
        gripY = (typeof p.screenY === 'number' && p.screenY ? p.screenY : p.clientY);
        px0 = this.basePx || 220; lastPx = px0;
        FEEL.hold(true);
        this.resetIdle();
        if (e.stopPropagation) e.stopPropagation();
        if (e.cancelable) e.preventDefault();
      };
      const move = (e) => {
        if (!on) return;
        const p = e.touches ? e.touches[0] : e;
        const cy = (typeof p.screenY === 'number' && p.screenY ? p.screenY : p.clientY);
        const dy = cy - gripY;
        const px = clamp(px0 + dy);
        if (px !== lastPx) {
          const grow = px > lastPx;
          apply(px);
          lastPx = px;
          // 长高时先压扁一点再回弹，跟拖宠物本体是同一套曲线
          FEEL.stretch(grow ? 0.96 : 1.02);
        }
        if (e.cancelable) e.preventDefault();
      };
      const up = () => {
        if (!on) return;
        on = false; grip.classList.remove('grabbing');
        FEEL.stretch(1);
        try { window.CONFIG && window.CONFIG.save && window.CONFIG.save(); } catch (e) {}
        FEEL.rest();
      };
      grip.addEventListener('mousedown', down);
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      grip.addEventListener('touchstart', down, { passive: false });
      window.addEventListener('touchmove', move, { passive: false });
      window.addEventListener('touchend', up);
    }
  };

  window.Pet = Pet;
})();

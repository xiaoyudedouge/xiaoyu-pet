/* 动作层：用 dsh-pet 的 webm 透明动画驱动桌宠
 * 素材版权：PC2005-cloud / https://github.com/PC2005-cloud/dsh-pet
 * 代码 MIT；素材禁止商用；二创在公开渠道须署名。
 */
(function () {
  const wrap = document.getElementById('petWrap');
  /* 只保留一张静帧，视频层已移除；留个空壳让老的 play() 调用不报错、也不产生第二张图 */
  const V = document.getElementById('petV') || {
    style: {}, loop: false, muted: true, src: '',
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {},
    play() { return { catch() {} }; },
    pause() {}, load() {}, removeAttribute() {},
  };
  const img = document.getElementById('pet');
  if (!wrap || !V) return;

  const BASE = 'assets/dshpet/webm/';
  const PRE = 'idle';
  let cur = '';
  let actTimer = null;
  let failed = 0;

  /* ---------- 屏幕信息 ---------- */
  // 桌面端由 preload 给真值（含多显示器、缩放倍数）；安卓/bridge 环境下退回浏览器 API 并上报原生。
  const Screen = {
    data: null,
    async read() {
      const fb = {
        width: (window.screen && screen.width) || 0,
        height: (window.screen && screen.height) || 0,
        availWidth: (window.screen && screen.availWidth) || 0,
        availHeight: (window.screen && screen.availHeight) || 0,
        dpr: window.devicePixelRatio || 1,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        count: 1,
        primary: null,
        platform: 'web',
        lang: navigator.language || 'zh-CN',
      };
      try {
        const B = window.Bridge;
        if (B && typeof B.getScreenInfo === 'function') {
          const r = await B.getScreenInfo();
          if (r && r.width) Object.assign(fb, r, { platform: 'native' });
        } else if (B && typeof B.screenInfo === 'function') {
          const r = await B.screenInfo();
          if (r && r.width) Object.assign(fb, r, { platform: 'native' });
        }
      } catch { /* 拿不到就用浏览器值 */ }
      this.data = fb;
      this.apply(fb);
      return fb;
    },
    // 按屏幕给桌宠定一个合适的尺寸与位置安全区
    apply(s) {
      const dpr = s.dpr || 1;
      const h = (s.availHeight || s.height || 900);
      // 短边决定角色大小：小屏小一点，大屏大一点
      const want = Math.round(Math.min(300, Math.max(160, h * 0.26)));
      const cfg = window.CFG || {};
      const px = cfg.petSize || want;
      document.documentElement.style.setProperty('--screen-h', (s.height || 0) + 'px');
      document.documentElement.style.setProperty('--screen-w', (s.width || 0) + 'px');
      document.documentElement.style.setProperty('--dpr', String(dpr));
      wrap.dataset.screen = (s.width || 0) + 'x' + (s.height || 0) + '@' + dpr;
      // 只提示，不硬改用户设过的尺寸
      if (!cfg.petSize) {
        try { if (window.Pet && Pet.applySize) Pet.applySize(px); } catch { /* 忽略 */ }
      }
      return px;
    },
  };

  /* ---------- 播放器 ---------- */
  function setHas(on) {
    wrap.classList.toggle('hasvid', !!on);
  }

  function play(slug, opt) {
    opt = opt || {};
    if (!slug) return;
    if (cur === slug && !opt.restart) return;
    cur = slug;
    V.loop = !!opt.loop;
    V.muted = true;
    V.src = BASE + slug + '.webm';
    setHas(true);
    const p = V.play();
    if (p && p.catch) p.catch(() => { /* 自动播放被拦，等用户点一下 */ });
    clearTimeout(actTimer);
    if (!opt.loop) {
      const dur = opt.ms || 2600;
      actTimer = setTimeout(() => {
        if (opt.next) play(opt.next, { loop: true });
        else play(PRE, { loop: true });
      }, dur);
    }
  }

  V.addEventListener('ended', () => {
    // 非循环的播完回待机
    if (!V.loop) play(PRE, { loop: true });
  });
  V.addEventListener('error', () => {
    failed += 1;
    if (failed >= 2) { setHas(false); cur = ''; }
  });
  V.addEventListener('canplay', () => { setHas(true); });

  // 尺寸跟随图片（用户改大小时保持一致）
  const syncSize = () => {
    try {
      const h = img.getBoundingClientRect().height;
      if (h > 20) V.style.height = h + 'px';
    } catch { /* 忽略 */ }
  };
  setInterval(syncSize, 1200);
  syncSize();

  /* ---------- 状态映射：跟着 pet.js 的 class 走 ---------- */
  const stateMap = () => {
    const c = wrap.classList;
    if (c.contains('sleep')) return 'sleep';
    if (c.contains('talk')) return 'talk';
    if (c.contains('happy')) return 'happy';
    if (c.contains('walk')) return 'walk';
    if (c.contains('hiss')) return 'hiss';
    return 'idle';
  };

  let lastState = '';
  const onStateChange = () => {
    const s = stateMap();
    if (s === lastState) return;
    lastState = s;
    if (s === 'sleep') { play('sleep-in', { ms: 1400, next: 'sleep-loop' }); return; }
    if (s === 'talk') { play('mumble', { loop: true }); return; }
    if (s === 'happy') { play('work-cheer', { ms: 3000 }); return; }
    if (s === 'walk') { play('run-happy', { ms: 2000 }); return; }
    if (s === 'hiss') { play('click-pout', { ms: 1600 }); return; }
    play(PRE, { loop: true });
  };

  new MutationObserver(onStateChange).observe(wrap, { attributes: true, attributeFilter: ['class'] });

  /* ---------- 点击回应 ---------- */
  const CLICKS = ['click-wave', 'click-hop', 'click-tickle', 'click-shy'];
  // 拖动结束时也会触发 pointerup，要按位移区分「点击」和「拖了一把」
  let pdX = 0, pdY = 0;
  wrap.addEventListener('pointerdown', (e) => { pdX = e.clientX; pdY = e.clientY; }, { passive: true });
  wrap.addEventListener('pointerup', (e) => {
    if (Math.abs(e.clientX - pdX) + Math.abs(e.clientY - pdY) > 8) return;
    if (e.target.closest && e.target.closest('#petV, #pet, #petB, #shadow')) {
      if (lastState === 'sleep') { play('sleep-out', { ms: 1200 }); return; }
      play(CLICKS[Math.floor(Math.random() * CLICKS.length)], { ms: 2400 });
    }
  }, { passive: true });

  /* ---------- 待机时随机来点小动作 ---------- */
  const IDLE_ACTS = [
    '东张西望', 'look-around', 'yawn', 'stretch', 'eat-rice', 'thinking-deep', 'bubbles',
  ];
  function randomAct() {
    if (lastState !== 'idle') return;
    const pool = ['look-around', 'yawn', 'stretch', 'eat-rice', 'thinking-deep', 'bubbles', 'nap', 'coding'];
    play(pool[Math.floor(Math.random() * pool.length)], { ms: 3200 });
  }
  setInterval(() => { if (Math.random() < 0.55) randomAct(); }, 26000);

  /* ---------- 对外接口 ---------- */
  window.PetAct = {
    play,
    idle: () => play(PRE, { loop: true }),
    sleep: () => play('sleep-in', { ms: 1400, next: 'sleep-loop' }),
    wake: () => play('sleep-out', { ms: 1200 }),
    cheer: () => play('work-cheer', { ms: 3000 }),
    think: () => play('work-think', { loop: true }),
    busy: () => play('work-busy', { loop: true }),
    tired: () => play('work-tired', { ms: 2600 }),
    drag: () => play('drag', { loop: true }),
    bump: () => play('bump', { ms: 1600 }),
    scared: () => play('scared', { ms: 1500 }),
    mumble: () => play('mumble', { loop: true }),
    random: randomAct,
    credits: '角色与动作素材：PC2005-cloud · https://github.com/PC2005-cloud/dsh-pet',
  };
  window.ScreenInfo = Screen;

  /* ---------- 启动 ---------- */
  function boot() {
    play(PRE, { loop: true, restart: true });
    Screen.read().catch(() => {});
    if (window.I18N && window.I18N.apply) window.I18N.apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 30);
})();

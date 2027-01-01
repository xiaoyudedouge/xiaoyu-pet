/* 动作层：用 dsh-pet 的 webm 透明动画驱动桌宠（双 video 交叉播放，防切换黑帧）
 * 素材版权：PC2005-cloud / https://github.com/PC2005-cloud/dsh-pet
 * 代码 MIT；素材禁止商用；二创在公开渠道须署名。
 */
(function () {
  const wrap = document.getElementById('petWrap');
  const img = document.getElementById('pet');
  if (!wrap) return;

  const BASE = 'assets/dshpet/webm/';
  const PRE = 'idle';

  /* ---------- 动作分组（与 dsh-pet 右键菜单分类对齐） ----------
   * 每项：{ id, label, pool:[slug...] }；slug ↔ 中文名对照表见 assets/dshpet/actions.json。
   * 分类名是菜单分组用；叶子动作名在菜单里由 actions.json 反查成中文展示。 */
  const GROUPS = [
    { id: 'idle',   label: '待机',   pool: ['idle'] },
    { id: 'turn',   label: '转向',   pool: ['look-around'] },
    { id: 'drag',   label: '拖拽',   pool: ['drag'] },
    { id: 'clicks', label: '点击回应', pool: ['click-hop', 'click-shy', 'click-pout', 'click-tickle', 'click-wave'] },
    { id: 'move',   label: '移动',   pool: ['anim-073', 'float-step', 'anim-016'] },
    { id: 'small',  label: '小动作', pool: ['anim-046', 'stretch', 'anim-017', 'squash', 'yawn', 'nap', 'anim-043', 'scared', 'anim-044', 'anim-011', 'anim-066', 'anim-048', 'anim-063', 'anim-059', 'anim-079', 'coding', 'anim-052', 'anim-061'] },
    { id: 'play',   label: '玩耍',   pool: ['anim-015', 'anim-018', 'bubbles', 'jump-catch', 'anim-065', 'anim-064', 'anim-045', 'anim-071', 'anim-004', 'anim-078', 'anim-020', 'anim-039', 'anim-014', 'anim-058', 'anim-050', 'anim-019', 'anim-047', 'anim-049', 'anim-040', 'anim-072', 'anim-053', 'anim-013', 'anim-080', 'anim-001', 'anim-077', 'anim-002', 'anim-069'] },
    { id: 'eat',    label: '吃什么', pool: ['eat-rice', 'anim-042', 'anim-021', 'anim-026', 'anim-023', 'anim-027', 'anim-022', 'anim-024', 'anim-030', 'anim-034', 'anim-032', 'anim-062'] },
    { id: 'season', label: '时节',   pool: ['anim-074', 'anim-003', 'anim-041', 'anim-057', 'anim-029', 'anim-025', 'anim-035', 'anim-031', 'anim-033', 'anim-054', 'anim-012', 'anim-067', 'anim-068', 'anim-076', 'anim-051', 'anim-056', 'anim-070', 'anim-075', 'anim-055', 'anim-028', 'anim-038'] },
    { id: 'text',   label: '文字',   pool: ['anim-060', 'thinking-deep'] },
    { id: 'balance', label: '余粮档位', pool: ['anim-010', 'anim-008', 'anim-009', 'anim-006', 'anim-007', 'anim-005'] },
    { id: 'whisper', label: '碎碎念', pool: ['mumble-wipe', 'mumble-daze', 'mumble'] },
    { id: 'work',   label: '工作状态', pool: ['work-think', 'work-busy', 'work-sort', 'work-pace', 'work-cheer', 'work-tired'] },
  ];

  /* 中文名反查表（运行时从 actions.json 读；读不到就用 slug 兜底） */
  let NAME = {};
  fetch(BASE + '../actions.json')
    .then(r => r.json())
    .then(j => { NAME = j || {}; })
    .catch(() => { NAME = {}; });
  const zh = slug => NAME[slug] || slug;

  /* ---------- 双 video 播放器 ---------- */
  const vA = document.getElementById('petV');
  const vB = document.getElementById('petV2');
  const videos = [vA, vB].filter(Boolean);
  let front = 0;
  let cur = '';
  let actTimer = null;
  let onceNext = null;
  let failed = 0;

  function setHas(on) { wrap.classList.toggle('hasvid', !!on); }

  function curEl() { return videos[front]; }

  function play(slug, opt) {
    opt = opt || {};
    if (!slug || !videos.length) return;
    if (cur === slug && !opt.restart) return;
    cur = slug;
    clearTimeout(actTimer);
    onceNext = opt.next || null;

    const el = videos[front];
    const other = videos[1 - front];
    el.src = BASE + slug + '.webm';
    el.loop = !!opt.loop;
    el.muted = true;
    el.autoplay = true;
    el.playsInline = true;
    el.onended = () => { if (!el.loop) backToIdle(); };
    el.onerror = () => {
      failed += 1;
      if (failed >= 2) { setHas(false); cur = ''; }
      else backToIdle();
    };

    // 等新视频首帧出来再切到前台：旧视频先留着，避免空帧/两帧叠加重影
    const show = () => {
      el.classList.add('is-front');
      other.classList.remove('is-front');
      front = 1 - front;
      setHas(true);
    };
    if (el.readyState >= 2) show();
    else el.addEventListener('loadeddata', show, { once: true });

    const p = el.play();
    if (p && p.catch) p.catch(() => { /* 自动播放被拦，等用户点一下 */ });

    if (!opt.loop) {
      // 兜底超时：素材加载失败/ended 不触发时，到时也回待机（不硬编码动画长度）
      const dur = opt.ms || 3600;
      actTimer = setTimeout(backToIdle, dur);
    }
  }

  function backToIdle() {
    clearTimeout(actTimer);
    if (onceNext) { const n = onceNext; onceNext = null; play(n, { loop: true }); return; }
    play(PRE, { loop: true });
  }

  /* ---------- 屏幕信息 ---------- */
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
    apply(s) {
      const dpr = s.dpr || 1;
      const h = (s.availHeight || s.height || 900);
      const want = Math.round(Math.min(300, Math.max(160, h * 0.26)));
      const cfg = window.CFG || {};
      const px = cfg.petSize || want;
      document.documentElement.style.setProperty('--screen-h', (s.height || 0) + 'px');
      document.documentElement.style.setProperty('--screen-w', (s.width || 0) + 'px');
      document.documentElement.style.setProperty('--dpr', String(dpr));
      wrap.dataset.screen = (s.width || 0) + 'x' + (s.height || 0) + '@' + dpr;
      if (!cfg.petSize) {
        try { if (window.Pet && Pet.applySize) Pet.applySize(px); } catch { /* 忽略 */ }
      }
      return px;
    },
  };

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
    if (s === 'walk') { play('anim-016', { ms: 2000 }); return; }
    if (s === 'hiss') { play('click-pout', { ms: 1600 }); return; }
    play(PRE, { loop: true });
  };

  new MutationObserver(onStateChange).observe(wrap, { attributes: true, attributeFilter: ['class'] });

  /* ---------- 点击回应 ---------- */
  const CLICKS = GROUPS.find(g => g.id === 'clicks').pool;
  function clickRandom() {
    if (lastState === 'sleep') { play('sleep-out', { ms: 1200 }); return; }
    play(CLICKS[Math.floor(Math.random() * CLICKS.length)], { ms: 2600, restart: true });
  }
  let pdX = 0, pdY = 0;
  wrap.addEventListener('pointerdown', (e) => { pdX = e.clientX; pdY = e.clientY; }, { passive: true });
  wrap.addEventListener('pointerup', (e) => {
    if (Math.abs(e.clientX - pdX) + Math.abs(e.clientY - pdY) > 8) return;
    if (wrap.contains(e.target)) {
      if (lastState === 'sleep') { play('sleep-out', { ms: 1200 }); return; }
      clickRandom();
    }
  }, { passive: true });

  /* ---------- 待机时随机来点小动作 ---------- */
  const RANDOM_POOL = [
    'look-around', 'yawn', 'stretch', 'eat-rice', 'thinking-deep', 'bubbles',
    'nap', 'coding', 'anim-046', 'anim-017', 'squash', 'anim-011',
  ];
  function randomAct() {
    if (lastState !== 'idle') return;
    play(RANDOM_POOL[Math.floor(Math.random() * RANDOM_POOL.length)], { ms: 3600 });
  }
  setInterval(() => { if (Math.random() < 0.5) randomAct(); }, 26000);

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
    bump: () => play('anim-066', { ms: 1600 }),
    clickRandom,
    scared: () => play('scared', { ms: 1500 }),
    mumble: () => play('mumble', { loop: true }),
    random: randomAct,
    /* 按 slug 点播一个时节/任意动作（菜单点菜、节日联动共用） */
    season: (slug) => play(slug, { ms: 4200 }),
    groups: GROUPS,
    zh,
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

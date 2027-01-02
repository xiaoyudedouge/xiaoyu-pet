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

  /* 中文名反查表：先用内嵌的 pet-names.js（离线、首帧就有名字），再用 actions.json 补全。
     以前只 fetch，面板在 fetch 回来之前就画完了，所以一直显示 click-hop / anim-073 这种 slug。 */
  let NAME = window.XY_PET_NAMES || {};
  try { if (window.XY_FEST && window.XY_FEST.warmNames) window.XY_FEST.warmNames(NAME); } catch (e) {}
  fetch(BASE + '../actions.json')
    .then(r => r.json())
    .then(j => { NAME = Object.assign({}, NAME, j || {}); window.XY_PET_NAMES = NAME; window.dispatchEvent(new Event('petnames')); })
    .catch(() => { window.dispatchEvent(new Event('petnames')); });
  const zh = slug => NAME[slug] || (window.XY_PET_NAMES && window.XY_PET_NAMES[slug]) || slug;

  /* ---------- 双 video 播放器 ---------- */
  const vA = document.getElementById('petV');
  const vB = document.getElementById('petV2');
  const videos = [vA, vB].filter(Boolean);
  let front = 0;
  let cur = '';
  let actTimer = null;
  let onceNext = null;
  let failed = 0;
  let lastOpt = { loop: true };
  let curLoop = false;   // 当前这次播放是不是循环

  // 2.8.9：状态类会被 pet.js 的 wrap.className='' 整个清掉（hasvid 一掉视频就被藏起来、动画被吃掉一半），
  // 改用 data-* 属性挂，className 怎么重置都不影响
  function setHas(on) { wrap.classList.toggle('hasvid', !!on); if (on) wrap.dataset.hasvid = '1'; else delete wrap.dataset.hasvid; }

  let activeEl = null;
  function curEl() { return activeEl || videos[front]; }

  // 节日限定皮肤：优先用 dsh-pet 原时节动画（webm）循环当待机；动画加载失败才退回皮肤定格 PNG
  const festSkinOn = () => { try { return !!(window.XY_FEST && XY_FEST.skin && XY_FEST.skin()); } catch (e) { return false; } };
  const festSkinAnim = () => { try { return (window.XY_FEST && XY_FEST.skinAnim && XY_FEST.skinAnim()) || ''; } catch (e) { return ''; } };
  // 2.9.0：节日动作池（每个节日 2~4 个动作轮着放，不再一个动作反复播）
  const festSkinPool = () => {
    try {
      const p = (window.XY_FEST && XY_FEST.skinPool && XY_FEST.skinPool()) || [];
      return p.filter(x => x && !skinBad.has(x));
    } catch (e) { return []; }
  };
  const skinBad = new Set();    // 加载失败过的节日动作，跳过它；全挂了才退回 PNG 定格图
  let skinIdx = 0, skinPicked = '';   // 本轮选的节日动作

  /* 2.9.1：节日皮肤全程都在动——池子里的时节动作一条接一条轮播（一条播完立刻接下一条，不重复同一条），
     不再放一遍就把视频收起来、停在 PNG 定格帧上歇 9~18 秒（用户反馈那样像卡死了）。
     只有池子里的 webm 全部加载失败时，才退回 PNG 定格图兜底。 */
  let skinPaused = false;      // 仅「全部动画不可用，退回静帧」时为 true

  function hideVideosForPng() {
    cur = ''; curLoop = false;
    clearTimeout(actTimer);
    clearTimeout(loadTimer);
    clearTimeout(retryTimer);
    playToken += 1;
    onceNext = null;
    activeEl = null;
    setHas(false);
    for (const v of videos) { try { v.pause(); v.classList.remove('is-front'); v.onloadeddata = null; v.onplaying = null; v.onerror = null; v.onstalled = null; v.onabort = null; v.onended = null; } catch (e) {} }
  }
  // 兜底：节日动画资源全部不可用 → 常驻皮肤 PNG 静帧（下次点/切回待机还会再试）
  function skinStill() { hideVideosForPng(); skinPaused = true; }
  function skinReset() { skinPaused = false; }

  /* 2.9.10：点击回应在部分安卓 WebView 上解不出带透明的 webm，会露出 <video> 的灰底播放键占位。
     现在每个动作加载都带 error / stalled / abort / 1.6s 超时看门狗：
       · 某个动作失败 → 记进 badSlugs，以后不再选它，画面保留原来的待机视频（没有就退回静态 PNG）
       · 连待机 idle 都失败 → 整个动作层退回静态 PNG，不再拿空/坏视频去占位 */
  const badSlugs = new Set();
  let videoDead = false;
  let playToken = 0;
  let loadTimer = null;
  let retryTimer = null;
  const failLog = [];

  function clearLoadWatch() { clearTimeout(loadTimer); loadTimer = null; }

  function failPlay(el, slug, token, why) {
    if (token !== playToken) return;
    failLog.push(slug + ':' + (why || '?')); if (failLog.length > 20) failLog.shift();
    clearLoadWatch();
    clearTimeout(actTimer);
    if (festSkinOn() && festSkinPool().indexOf(slug) >= 0) {
      // 某条节日动作加载失败：拉黑它，下一次自动换池子里的别的；全挂了才转 PNG 定格
      skinBad.add(slug); skinPicked = '';
      try { el.pause(); } catch (e) {}
      el.classList.remove('is-front');
      if (activeEl === el) activeEl = null;
      play(PRE, { loop: true, restart: true });
      return;
    }
    badSlugs.add(slug);
    try { el.pause(); } catch (e) {}
    el.classList.remove('is-front');
    if (activeEl === el) activeEl = null;
    if (slug === PRE || slug === 'idle') {
      // 待机动画都放不了：退回静态 PNG 立绘，不再让坏掉的 <video> 留在前台
      videoDead = true;
      hideVideosForPng();
      return;
    }
    // 点击/随机动作放不了：保留原来的待机画面；没有健康画面时才退回静态 PNG
    const hasFront = videos.some(v => v !== el && v.classList.contains('is-front') && !v.error && v.readyState >= 2);
    if (!hasFront) setHas(false);
    onceNext = null;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { if (token === playToken) play(PRE, { loop: true, restart: true }); }, 160);
  }

  function play(slug, opt) {
    opt = opt || {};
    if (!slug || !videos.length) return;
    if (videoDead) { setHas(false); return; }
    if (slug === PRE) {
      if (!festSkinOn()) { skinReset(); }
      else if (opt.loop) {
        const pool = festSkinPool();
        if (pool.length) {
          skinPaused = false;
          // 从池子里轮着挑下一条（避开刚播完的那条）；放一遍（loop=false），播完 onended 立刻接池子里的下一条
          let pick = pool[skinIdx % pool.length];
          if (pool.length > 1 && pick === skinPicked) pick = pool[(skinIdx + 1) % pool.length];
          skinPicked = pick; skinIdx += 1;
          slug = pick;
          opt = Object.assign({}, opt, { loop: false, ms: 26000 });
        } else {
          skinStill();   // 兜底：动画资源全不可用，常驻 PNG 静帧
          return;
        }
      }
    }
    // 已确认解不了的动作直接跳过：不回视频、不露灰底占位，过一会儿回待机
    if (badSlugs.has(slug)) {
      if (slug === PRE || slug === 'idle') {
        videoDead = true;
        hideVideosForPng();
        return;
      }
      const skipToken = ++playToken;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { if (skipToken === playToken) play(PRE, { loop: true, restart: true }); }, 200);
      return;
    }
    // 同一个动作、同一种播放方式（循环/一次性）已在播就不重起；
    // 一次性播完要切回同名皮肤循环动画（或反过来）时必须重起，否则会卡住不动
    const wantLoop = !!opt.loop;
    // 已经播完停在结尾的视频（paused && ended）不算「正在播」，该重起就重起，别卡在最后一帧
    const curVid = activeEl || videos[front];
    const curEnded = !!(curVid && curVid.ended && curVid.paused);
    if (cur === slug && !opt.restart && wantLoop === curLoop && !curEnded) return;
    cur = slug;
    curLoop = wantLoop;
    lastOpt = opt;
    clearTimeout(actTimer);
    clearTimeout(retryTimer);
    clearLoadWatch();
    onceNext = opt.next || null;

    const token = ++playToken;
    const el = videos[front];
    const other = videos[1 - front];
    el.loop = !!opt.loop;
    el.muted = true;
    el.autoplay = true;
    el.playsInline = true;
    el.controls = false;
    try { el.removeAttribute('controls'); } catch (e) {}
    el.onended = () => { if (token === playToken && !el.loop) backToIdle(); };
    el.onerror = () => failPlay(el, slug, token, 'error');
    el.onabort = null;
    el.onstalled = () => { if (token === playToken && el.readyState < 2) failPlay(el, slug, token, 'stalled'); };

    // 2.9.12：<video> 一开始 CSS 就是 opacity:0 / visibility:hidden，绝不因为 loadeddata 提前亮出来
    // （WebView 在首帧真正提交前会先画灰底/播放键占位）；等 playing 事件真正开始播了才加 .is-front。
    // 没等到 playing（解码失败/卡住/超时）就一直不切前台，旧画面继续亮着，也不会露出占位框。
    let revealed = false;
    const show = () => {
      if (revealed || token !== playToken || el.error || el.readyState < 2 || !el.videoWidth) return;
      revealed = true;
      clearLoadWatch();
      el.classList.add('is-front');
      if (other) other.classList.remove('is-front');
      front = 1 - front;
      activeEl = el;
      setHas(true);
    };
    el.onloadeddata = null;
    el.onplaying = () => { if (token === playToken) show(); };
    el.src = BASE + slug + '.webm';
    loadTimer = setTimeout(() => {
      if (token === playToken && !(revealed && el.readyState >= 2 && el.videoWidth)) failPlay(el, slug, token, 'timeout');
    }, 1600);

    try {
      const p = el.play();
      if (p && p.catch) p.catch((err) => {
        // 自动播放被拦不算素材坏；NotSupported 才按失败处理
        if (err && err.name === 'NotSupportedError') failPlay(el, slug, token, 'notsupported');
      });
    } catch (e) {}

    if (!opt.loop) {
      // 兜底超时：素材加载失败/ended 不触发时，到时也回待机（不硬编码动画长度）
      const dur = opt.ms || 3600;
      actTimer = setTimeout(() => { if (token === playToken) backToIdle(); }, dur);
      // 拿到真实时长后把兜底超时收紧到「本条约时长 + 0.8 秒」，下一条接得更顺
      const tune = () => {
        if (token !== playToken || !isFinite(el.duration) || el.duration <= 0) return;
        clearTimeout(actTimer);
        actTimer = setTimeout(() => { if (token === playToken) backToIdle(); }, Math.min(dur, Math.ceil(el.duration * 1000) + 800));
      };
      if (el.readyState >= 1) tune();
      else el.addEventListener('loadedmetadata', tune, { once: true });
    }
  }

  function backToIdle() {
    clearTimeout(actTimer);
    if (onceNext) { const n = onceNext; onceNext = null; play(n, { loop: true }); return; }
    // 节日里刚放完一条皮肤动画 → 直接回待机，由 play(PRE) 从池子里轮出下一条接着播，全程不停在静帧上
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
    if (c.contains('dance')) return 'dance';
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
    if (s === 'walk') { walkingAnim(); return; }
    if (s === 'hiss') { play('click-pout', { ms: 1600 }); return; }
    if (s === 'dance') { play('anim-020', { loop: true }); return; }
    play(PRE, { loop: true });
  };

  new MutationObserver(onStateChange).observe(wrap, { attributes: true, attributeFilter: ['class'] });

  /* ---------- 点击回应 ---------- */
  const CLICKS = GROUPS.find(g => g.id === 'clicks').pool;
  let lastPick = '';     // 上一次随机到的动作，避免连抽同一个
  function pickNonRepeat(pool) {
    if (!pool || !pool.length) return '';
    let p = pool[Math.floor(Math.random() * pool.length)];
    for (let i = 0; i < 8 && pool.length > 1 && (p === lastPick || p === cur); i++) p = pool[Math.floor(Math.random() * pool.length)];
    lastPick = p;
    return p;
  }
  function clickRandom() {
    if (lastState === 'sleep') { play('sleep-out', { ms: 1200 }); return; }
    play(pickNonRepeat(CLICKS), { ms: 2600, restart: true });
  }
  /* 点击回应已由 pet.js 的触摸/鼠标轨道统一处理（up 里 moved<10 触发 clickRandom）。
     这里不再挂 pointer 兜底：pointerup 与 touchend/mouseup 会同时派发，重复触发一次动作。 */

  /* ---------- 待机时随机来点小动作 ---------- */
  const RANDOM_POOL = [
    'look-around', 'yawn', 'stretch', 'eat-rice', 'thinking-deep', 'bubbles',
    'nap', 'coding', 'anim-046', 'anim-017', 'squash', 'anim-011',
  ];
  function randomAct() {
    if (lastState !== 'idle') return;
    play(pickNonRepeat(RANDOM_POOL), { ms: 3600 });
  }
  setInterval(() => { if (Math.random() < 0.5) randomAct(); }, 26000);

  /* ---------- 后台回来续播：App 退后台/熄屏时 WebView 会把 <video> 停掉，
       回来不重新 play() 就一直卡在最后一帧（看着像动不了），这里统一救活 ---------- */
  function resume() {
    if (!videos.length || videoDead) return;
    try {
      if (!cur) { play(PRE, { loop: true, restart: true }); return; }
      const el = activeEl || document.querySelector('#petWrap .petV.is-front');
      if (!el) { play(cur, Object.assign({}, lastOpt, { restart: true })); return; }
      const dead = el.error || el.readyState < 2;
      if (dead) { play(cur, Object.assign({}, lastOpt, { restart: true })); return; }
      const p = el.play();
      if (p && p.catch) p.catch(() => { play(cur, Object.assign({}, lastOpt, { restart: true })); });
      // 另一路如果还挂着旧 src 也顺手停掉，省资源
      for (const v of videos) if (v !== el && v.classList.contains('is-front')) v.classList.remove('is-front');
    } catch (e) { try { play(cur || PRE, Object.assign({}, lastOpt, { restart: true })); } catch (e2) {} }
  }
  window.addEventListener('xyresume', () => { resume(); setTimeout(resume, 400); });
  window.addEventListener('pageshow', () => { setTimeout(resume, 150); });
  window.addEventListener('focus', () => { setTimeout(resume, 150); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { resume(); setTimeout(resume, 400); } });
  // 兜底：点/摸桌宠时如果视频是停着的，先把它续上
  wrap.addEventListener('pointerdown', () => { const el = curEl(); if (el && el.paused) resume(); }, true);

  /* dsh-pet 的 moves 动作池：螃蟹走路 / 原地漂浮踏步 / 原地左转奔跑；移动期间循环播放 */
  const MOVE_POOL = ['anim-073', 'float-step', 'anim-016'];
  let moveIdx = 0;
  function walkingAnim() {
    const slug = MOVE_POOL[moveIdx % MOVE_POOL.length];
    moveIdx += 1;
    play(slug, { loop: true, restart: true });
  }

  /* ---------- 对外接口 ---------- */
  window.PetAct = {
    resume,
    play,
    idle: () => play(PRE, { loop: true }),
    sleep: () => play('sleep-in', { ms: 1400, next: 'sleep-loop' }),
    wake: () => play('sleep-out', { ms: 1200 }),
    cheer: () => play('work-cheer', { ms: 3000 }),
    think: () => play('work-think', { loop: true }),
    busy: () => play('work-busy', { loop: true }),
    tired: () => play('work-tired', { ms: 2600 }),
    drag: () => play('drag', { loop: true }),
    walking: () => walkingAnim(),
    bump: () => play('anim-066', { ms: 1600 }),
    clickRandom,
    scared: () => play('scared', { ms: 1500 }),
    mumble: () => play('mumble', { loop: true }),
    random: randomAct,
    /* 按 slug 点播一个时节/任意动作（菜单点菜、节日联动共用） */
    season: (slug) => play(slug, { ms: 4200 }),
    lastPick: () => lastPick,
    skinState: () => ({ resting: false, still: skinPaused || videoDead, videoDead, bad: Array.from(badSlugs), failed: Array.from(skinBad), failLog: failLog.slice(), cur, curLoop, picked: skinPicked, idx: skinIdx }),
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

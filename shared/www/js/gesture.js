/* 面板手势：左右滑动切页 + 下拉刷新。
   跟手曲线与桌宠拖拽同源（dragfeel.js 的弹簧参数），松手不足阈值就回原位。
   只在 #panel 的 .pbody 上生效，不碰桌宠本体。 */
(function () {
  const PANES = ['chat', 'ai', 'voice', 'act', 'live', 'about'];

  const SWIPE_MIN = 46;        // 判定切页的最小水平位移 px
  const SWIPE_VEL = 0.45;      // 或者甩得够快（px/ms）也算
  const SWIPE_FOLLOW = 0.42;   // 跟手比例：拖 100px 页面走 42px，留出「拉不动」的手感
  const PULL_MAX = 104;        // 最多下拉这么多
  const PULL_TRIGGER = 62;     // 超过就松手刷新
  const PULL_RESIST = 0.55;    // 下拉阻尼

  const pbody = document.querySelector('.pbody');
  const panel = document.getElementById('panel');
  if (!pbody || !panel) return;

  // ---------- 下拉指示器 ----------
  const tip = document.createElement('div');
  tip.id = 'pullTip';
  tip.className = 'pullTip';
  tip.innerHTML = '<span class="ico">↓</span><span class="tx">下拉刷新</span>';
  panel.appendChild(tip);
  const tipIco = tip.querySelector('.ico');
  const tipTx = tip.querySelector('.tx');

  function say(key) {
    const zh = {
      pull: '下拉刷新',
      release: '松手刷新',
      busy: '刷新中…',
      done: '已刷新',
      none: '这一页没有可刷新的内容'
    }[key];
    tipTx.textContent = window.I18N ? I18N.tr(zh) : zh;
  }
  function tipShow(on) { tip.classList.toggle('on', !!on); }
  // 指示器贴在标签栏下沿，别用固定像素（标题栏/标签栏高度会随字号变）
  function tipPlace() {
    const tabs = document.querySelector('.tabs');
    if (!tabs) return;
    const a = tabs.getBoundingClientRect().bottom, b = panel.getBoundingClientRect().top;
    tip.style.top = Math.max(64, Math.round(a - b + 6)) + 'px';
  }

  // ---------- 当前页 ----------
  const curPaneEl = () => document.querySelector('.pane:not(.hidden)');
  const curName = () => {
    const p = curPaneEl();
    return p ? p.dataset.pane : 'chat';
  };
  const tabOf = name => document.querySelector('.tabs button[data-tab="' + name + '"]');
  const goto = name => {
    const b = tabOf(name);
    if (!b) return false;
    if (window.Pet && Pet.sayQuiet) { /* 切页不打扰 */ }
    b.click();
    return true;
  };

  // ---------- 下拉刷新 ----------
  // app.js 注册真实动作；没注册的页给出「这一页没有可刷新的内容」
  const refreshers = {};
  window.XY_GESTURE = {
    goto: goto,
    cur: curName,
    register: (name, fn) => { refreshers[name] = fn; },
    refresh: () => runRefresh()
  };

  let busy = false;
  async function runRefresh() {
    if (busy) return;
    const name = curName();
    const fn = refreshers[name];
    if (typeof fn !== 'function') {
      say('none'); tipShow(true); tip.classList.add('ready');
      setTimeout(() => { tip.classList.remove('ready'); tipShow(false); }, 1100);
      return false;
    }
    busy = true;
    tip.classList.remove('ready');
    tipShow(true);
    say('busy');
    tipIco.classList.add('spin');
    try { await fn(); } catch (e) {}
    tipIco.classList.remove('spin');
    say('done');
    setTimeout(() => { tipShow(false); busy = false; }, 900);
    return true;
  }

  // ---------- 手势状态 ----------
  let mode = null;            // 'swipe' | 'pull' | null
  let sx = 0, sy = 0, st = 0, moved = 0, paneEl = null;
  let pull = 0;
  let lastX = 0, lastY = 0;

  const resetSwipe = () => {
    if (!paneEl) return;
    paneEl.classList.remove('swiping');
    paneEl.style.transform = '';
    paneEl = null;
  };

  function begin(x, y) {
    tipPlace();
    sx = x; sy = y; st = performance.now(); moved = 0; mode = null; pull = 0;
    lastX = x; lastY = y;
    paneEl = null;
    if (busy) return;
    // 只有滚到顶才允许下拉；左右滑始终允许
    paneEl = curPaneEl();
  }

  function decide(x, y) {
    const dx = x - sx, dy = y - sy;
    if (mode) return mode;
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return null;
    if (Math.abs(dx) > Math.abs(dy) * 1.15) mode = 'swipe';
    else if (dy > 0 && pbody.scrollTop <= 0) mode = 'pull';
    else mode = 'scroll';
    return mode;
  }

  function canSwipeTo(dir) {
    const i = PANES.indexOf(curName());
    if (i < 0) return false;
    // 向左滑 = 上一页；向右滑 = 下一页
    const j = dir < 0 ? i - 1 : i + 1;
    return j >= 0 && j < PANES.length;
  }

  function onMove(x, y, ev) {
    const m = decide(x, y);
    if (m === 'swipe') {
      const dx = x - sx;
      if (!canSwipeTo(dx)) {  // 到头了也给一点点拉不动的回弹
        if (paneEl) { paneEl.classList.add('swiping'); paneEl.style.transform = 'translateX(' + (dx * 0.08).toFixed(1) + 'px)'; }
        return;
      }
      if (paneEl) {
        paneEl.classList.add('swiping');
        paneEl.style.transform = 'translateX(' + (dx * SWIPE_FOLLOW).toFixed(1) + 'px)';
      }
      if (ev && ev.cancelable) ev.preventDefault();
    } else if (m === 'pull') {
      const dy = y - sy;
      pull = Math.min(PULL_MAX, dy * PULL_RESIST + dy * 0.35);
      tipShow(true);
      tip.classList.toggle('ready', pull >= PULL_TRIGGER);
      say(pull >= PULL_TRIGGER ? 'release' : 'pull');
      if (ev && ev.cancelable) ev.preventDefault();
    }
  }

  function finish(x, y) {
    const dt = Math.max(1, performance.now() - st);
    const dx = x - sx, dy = y - sy;
    const vx = dx / dt;

    if (mode === 'swipe') {
      const dir = (dx < 0 || vx < -SWIPE_VEL) ? -1 : 1;
      const far = Math.abs(dx) >= SWIPE_MIN || Math.abs(vx) >= SWIPE_VEL;
      const i = PANES.indexOf(curName());
      if (far && canSwipeTo(dir)) {
        const target = PANES[i + dir];
        // 先顺着手势再走一点，然后切页（切页后新 pane 无位移，看起来像滑进来的下一页）
        if (paneEl) {
          paneEl.classList.add('swiping');
          paneEl.style.transform = 'translateX(' + (dir * -window.innerWidth * 0.22).toFixed(0) + 'px)';
        }
        setTimeout(() => { goto(target); resetSwipe(); }, 118);
      } else {
        resetSwipe();
      }
      return;
    }

    if (mode === 'pull') {
      if (pull >= PULL_TRIGGER) {
        runRefresh();
      } else {
        tip.classList.remove('ready');
        tipShow(false);
      }
      pull = 0;
      return;
    }

    resetSwipe();
  }

  // ---------- 触摸（安卓 / 触屏） ----------
  let touching = false;
  pbody.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    touching = true;
    begin(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  pbody.addEventListener('touchmove', e => {
    if (!touching || e.touches.length !== 1) return;
    onMove(e.touches[0].clientX, e.touches[0].clientY, e);
  }, { passive: false });

  pbody.addEventListener('touchend', e => {
    if (!touching) return;
    touching = false;
    const t = (e.changedTouches && e.changedTouches[0]) || null;
    finish(t ? t.clientX : sx, t ? t.clientY : sy);
  }, { passive: true });

  pbody.addEventListener('touchcancel', () => {
    touching = false;
    resetSwipe();
    tip.classList.remove('ready');
    tipShow(false);
  }, { passive: true });

  // ---------- 鼠标（Windows 桌面：也能拖着切页 / 下拉） ----------
  let mdown = false;
  pbody.addEventListener('mousedown', e => {
    // 别抢输入框里的选区、按钮的点击
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.button !== 0) return;
    mdown = true;
    begin(e.clientX, e.clientY);
  });
  window.addEventListener('mousemove', e => {
    if (!mdown) return;
    moved = Math.max(moved, Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy));
    onMove(e.clientX, e.clientY, null);
  });
  window.addEventListener('mouseup', e => {
    if (!mdown) return;
    mdown = false;
    if (moved > 6) {  // 拖动过就不当成点击，避免误触下面的按钮
      window.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); },
        { capture: true, once: true });
    }
    finish(e.clientX, e.clientY);
  });

  // 面板关掉时清干净
  const closeBtn = document.getElementById('panelClose');
  if (closeBtn) closeBtn.addEventListener('click', () => {
    resetSwipe();
    tip.classList.remove('ready');
    tipShow(false);
    busy = false;
  });
})();

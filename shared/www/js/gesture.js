/* 面板手势：左右滑动切页 + 下拉刷新。
   切页按「内容跟手」的原生手感做：拖动时当前页 1:1 跟手、邻页从对侧同步拉进来，
   松手按位移/速度决定切过去还是弹回；缓动与桌宠拖拽同源（见 dragfeel.js）。
   方向：向左滑进下一页（内容向左走），向右滑回上一页。 */
(function () {
  const PANES = ['chat', 'ai', 'voice', 'act', 'live', 'market', 'gongyi', 'about'];

  const SWIPE_RATIO = 0.28;     // 位移超过面板宽度的这个比例就切页
  const SWIPE_VEL = 0.42;       // 或者甩得够快也算（px/ms）
  const PULL_MAX = 120;        // 跟手最大下拉位移 px
  const PULL_TRIGGER = 56;      // 下拉达到这个幅度触发刷新
  const CLOSE_PX = 120;         // 下拉达到这个幅度直接关闭面板
  const CLOSE_VEL = 0.5;        // 或者快速甩下来（px/ms）也关闭
  const CLOSE_MIN = 80;         // 快速甩动也要有这个最小位移才认
  const PULL_RESIST = 0.55;
  const SLIDE_MS = 260;
  const EASE = 'cubic-bezier(.2, 0, 0, 1)';   // HyperOS 标准减速（位移切页不做回弹，避免晃出边界）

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
      pull: '下拉刷新', release: '松手刷新', busy: '刷新中…', done: '已刷新',
      none: '这一页没有可刷新的内容', close: '松手关闭'
    }[key];
    // 中文是源语言，I18N.tr 在中文下返回 null，必须走 I18N.t（会回落到原文）
    const out = window.I18N ? (I18N.t(zh) || zh) : zh;
    tipTx.textContent = out;
  }
  function tipShow(on) { tip.classList.toggle('on', !!on); }
  // 松手回弹：指示器回到顶部并隐藏，带一段弱回弹过渡
  function resetPullTip() {
    tip.classList.add('pullback');
    tip.style.setProperty('--pull', '0px');
    tip.classList.remove('ready', 'close');
    setTimeout(() => {
      tip.classList.remove('on', 'pullback');
      tip.classList.remove('ready', 'close');
    }, 220);
  }
  function tipPlace() {
    const tabs = document.querySelector('.tabs');
    if (!tabs) return;
    const a = tabs.getBoundingClientRect().bottom, b = panel.getBoundingClientRect().top;
    tip.style.top = Math.max(64, Math.round(a - b + 6)) + 'px';
  }

  // ---------- 页 ----------
  const panes = () => Array.from(document.querySelectorAll('.pane'));
  const curPaneEl = () => document.querySelector('.pane:not(.hidden)');
  const curName = () => { const p = curPaneEl(); return p ? p.dataset.pane : 'chat'; };
  const tabOf = name => document.querySelector('.tabs button[data-tab="' + name + '"]');
  const paneOf = name => document.querySelector('.pane[data-pane="' + name + '"]');
  const W = () => pbody.clientWidth || window.innerWidth;

  // 与标签栏点击同一套逻辑：按钮高亮 + 只留一个 pane（同时清掉可能残留的手势位移）
  function setTab(name) {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    panes().forEach(p => {
      p.classList.toggle('hidden', p.dataset.pane !== name);
      resetPane(p);
    });
    slideState = null;
  }
  const resetPane = el => { if (el) { el.style.transition = ''; el.style.transform = ''; el.style.willChange = ''; } };

  // dir: -1 = 下一页（右边那页），1 = 上一页（左边那页）
  function neighborOf(name, dir) {
    const i = PANES.indexOf(name);
    if (i < 0) return null;
    const j = i + (dir < 0 ? 1 : -1);
    return (j >= 0 && j < PANES.length) ? PANES[j] : null;
  }

  // ---------- 下拉刷新 ----------
  const refreshers = {};
  let busy = false;
  window.XY_GESTURE = {
    goto: name => { if (tabOf(name)) { setTab(name); return true; } return false; },
    cur: curName,
    register: (name, fn) => { refreshers[name] = fn; },
    refresh: () => runRefresh()
  };

  async function runRefresh() {
    if (busy) return false;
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
  let mode = null;                 // 'swipe' | 'pull' | 'scroll'
  let sx = 0, sy = 0, st = 0, moved = 0;
  let from = null, to = null, toName = '', width = 0;
  let pull = 0;
  let closeMode = false;
  // 切页/回弹动画进行中又起手：先把上一段动画立即结算，避免两个 pane 同时可见时
  // querySelector 选到旧页、或被上一段 setTimeout 的 setTab 中途藏掉当前页（表现为滑动突然失效）
  let slideTimer = null;
  let slideState = null;

  function commitSlide(commitTab) {
    if (!slideTimer) return;
    clearTimeout(slideTimer);
    slideTimer = null;
    const st0 = slideState;
    slideState = null;
    if (!st0) return;
    if (commitTab && st0.name) setTab(st0.name);
    else {
      resetPane(st0.f);
      if (st0.t) { st0.t.classList.add('hidden'); resetPane(st0.t); }
    }
  }

  function begin(x, y) {
    // 上一段切页动画还没走完就再次滑动：立刻结算到目标页（或回弹原位），再从干净状态起手
    if (slideTimer) commitSlide(!!(slideState && slideState.name));
    tipPlace();
    sx = x; sy = y; st = performance.now(); moved = 0; mode = null; pull = 0; closeMode = false;
    from = busy ? null : curPaneEl();
    to = null; toName = ''; width = 0;
  }

  function decide(x, y) {
    if (mode) return mode;
    const dx = x - sx, dy = y - sy;
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return null;
    if (Math.abs(dx) > Math.abs(dy) * 1.15) mode = 'swipe';
    else if (dy > 0 && pbody.scrollTop <= 0) mode = 'pull';
    else mode = 'scroll';
    return mode;
  }

  function prepare(dir) {
    if (!from) return;
    width = W();
    toName = neighborOf(from.dataset.pane, dir) || '';
    to = toName ? paneOf(toName) : null;
    if (to) {
      to.classList.remove('hidden');
      to.style.transition = 'none';
      to.style.willChange = 'transform';
      to.style.transform = 'translateX(' + (dir < 0 ? width : -width) + 'px)';
    }
    from.style.transition = 'none';
    from.style.willChange = 'transform';
  }

  function onMove(x, y, ev) {
    const m = decide(x, y);
    if (m === 'swipe') {
      const dx = x - sx;
      const dir = dx < 0 ? -1 : 1;
      if (!to && !toName) prepare(dir);
      if (!to) {
        // 已经是第一页 / 最后一页：只给一点点橡皮筋
        if (from) from.style.transform = 'translateX(' + (dx * 0.14).toFixed(1) + 'px)';
      } else {
        from.style.transform = 'translateX(' + dx.toFixed(1) + 'px)';
        to.style.transform = 'translateX(' + (dx + (dir < 0 ? width : -width)).toFixed(1) + 'px)';
      }
      if (ev && ev.cancelable) ev.preventDefault();
    } else if (m === 'pull') {
      const dy = y - sy;
      pull = Math.min(PULL_MAX, dy * PULL_RESIST + dy * 0.35);
      closeMode = dy >= CLOSE_PX;
      tipShow(true);
      tip.style.setProperty('--pull', pull + 'px');
      if (closeMode) {
        tip.classList.remove('ready');
        tip.classList.add('close');
        say('close');
      } else {
        tip.classList.remove('close');
        tip.classList.toggle('ready', pull >= PULL_TRIGGER);
        say(pull >= PULL_TRIGGER ? 'release' : 'pull');
      }
      if (ev && ev.cancelable) ev.preventDefault();
    }
  }

  function settleBack() {
    if (from) {
      from.style.transition = 'transform ' + SLIDE_MS + 'ms ' + EASE;
      from.style.transform = 'translateX(0px)';
    }
    if (to) {
      const right = PANES.indexOf(toName) > PANES.indexOf(from ? from.dataset.pane : '');
      to.style.transition = 'transform ' + SLIDE_MS + 'ms ' + EASE;
      to.style.transform = 'translateX(' + (right ? width : -width) + 'px)';
    }
    const f = from, t = to;
    from = null; to = null; toName = '';
    slideState = { f: f, t: t, name: '' };
    slideTimer = setTimeout(() => {
      slideTimer = null;
      slideState = null;
      resetPane(f);
      if (t) { t.classList.add('hidden'); resetPane(t); }
    }, SLIDE_MS + 20);
  }

  function settleThrough(dir) {
    if (!from || !to) return;
    from.style.transition = 'transform ' + SLIDE_MS + 'ms ' + EASE;
    to.style.transition = 'transform ' + SLIDE_MS + 'ms ' + EASE;
    from.style.transform = 'translateX(' + (dir < 0 ? -width : width) + 'px)';
    to.style.transform = 'translateX(0px)';
    const f = from, t = to, name = toName;
    from = null; to = null; toName = '';
    slideState = { f: f, t: t, name: name };
    slideTimer = setTimeout(() => {
      slideTimer = null;
      slideState = null;
      setTab(name);
      resetPane(f); resetPane(t);
    }, SLIDE_MS);
  }

  function finish(x, y) {
    const dt = Math.max(1, performance.now() - st);
    const dx = x - sx;
    const vx = dx / dt;

    if (mode === 'swipe') {
      const dir = (dx < 0 || vx < -SWIPE_VEL) ? -1 : 1;
      const far = Math.abs(dx) >= Math.max(60, width * SWIPE_RATIO) || Math.abs(vx) >= SWIPE_VEL;
      if (to && far) settleThrough(dir);
      else settleBack();
      return;
    }

    if (mode === 'pull') {
      const dy = y - sy;
      const vy = dy / dt;
      const fastClose = vy >= CLOSE_VEL && dy >= CLOSE_MIN;
      if (closeMode || fastClose) {
        resetPullTip();
        if (window.XY && window.XY.closePanel) window.XY.closePanel();
        else if (typeof window.__onBack === 'function') window.__onBack();
      } else if (pull >= PULL_TRIGGER) {
        runRefresh();
      } else {
        resetPullTip();
      }
      pull = 0; closeMode = false;
      return;
    }

    resetPane(from);
    if (to) { to.classList.add('hidden'); resetPane(to); }
    from = null; to = null; toName = '';
  }

  // ---------- 触摸 ----------
  // 2.9.12：设置页几乎整页都是开关/下拉/输入框/滑块，之前起点落在任意控件上就直接不起手，
  // 所以设置页「有时」左右滑完全没反应。现在只对需要横向拖动的滑块（range）和文本域让路；
  // 按钮/开关/下拉/标签仍允许起手，轻点不 preventDefault 不吞 click，横向滑够 8px 才接管切页。
  const NO_SWIPE = 'input[type="range"], textarea';
  const isSwipeBlocked = t => !!(t && t.closest && t.closest(NO_SWIPE));
  // 鼠标保持旧行为：命中可交互控件让路，避免在输入框里拖选文字时误切页。
  const MOUSE_INTERACTIVE = 'button, .sw, input, textarea, select, a, .pill, .btn, [data-act], .x, label';
  const isMouseInteractive = t => !!(t && t.closest && t.closest(MOUSE_INTERACTIVE));

  let touching = false;
  pbody.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    if (isSwipeBlocked(e.target)) return;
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
    settleBack();
    resetPullTip();
  }, { passive: true });

  // ---------- 鼠标（Windows 桌面） ----------
  let mdown = false;
  pbody.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (isMouseInteractive(e.target)) return;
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
    if (moved > 6) {
      window.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); },
        { capture: true, once: true });
    }
    finish(e.clientX, e.clientY);
  });

  const closeBtn = document.getElementById('panelClose');
  if (closeBtn) closeBtn.addEventListener('click', () => {
    resetPullTip();
    busy = false;
  });
})();

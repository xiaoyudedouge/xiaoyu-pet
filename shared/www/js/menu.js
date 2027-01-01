/* 右键 / 面板内动作菜单：级联浮层 + 面板内分组点菜，两端共用同一棵动作树。
 * 菜单树分两类叶子：
 *   action  —— 触发本项目已有入口（对话、睡觉、起床、复位位置、碎碎念）
 *   anim    —— 点播 dsh-pet webm 动画（slug）
 * 后端相关项（余额/天气/待办/笔记等）本项目暂无对应后端，不在菜单里出现。
 */
(function () {
  const ACT = () => window.PetAct;

  /* ---------- 菜单树 ---------- */
  function buildTree() {
    const groups = (ACT() && ACT().groups) || [];
    const animChildren = groups
      .map(g => ({
        label: g.label,
        children: g.pool.map(slug => ({ label: ACT().zh(slug), anim: slug })),
      }))
      .filter(g => g.children.length);

    return [
      { label: '对话', action: 'chat' },
      { label: '碎碎念', action: 'whisper' },
      { label: '睡觉', action: 'sleep' },
      { label: '起床', action: 'wake' },
      { label: '动作', children: animChildren },
      { label: '回到初始位置', action: 'home' },
    ];
  }

  /* ---------- 叶子派发 ---------- */
  function dispatch(leaf) {
    const Pet = window.Pet;
    if (leaf.anim) { ACT().play(leaf.anim, { ms: 4200 }); return; }
    switch (leaf.action) {
      case 'chat':
        if (window.XY && window.XY.openPanel) window.XY.openPanel('chat');
        else if (window.openPanel) window.openPanel('chat');
        break;
      case 'whisper': {
        const lines = ['嗯……在想什么呢。', '今天这局能不能赢？', '鱼生嘛，开心最重要。', '陪你待着就挺好。', '别太累着，歇一会儿。'];
        if (Pet) Pet.say(lines[Math.floor(Math.random() * lines.length)], 2400);
        ACT().mumble();
        break;
      }
      case 'sleep': if (Pet) Pet.sleep(); break;
      case 'wake': if (Pet) Pet.wake(true); break;
      case 'home': if (Pet && Pet.resetPos) Pet.resetPos(); break;
    }
  }

  /* ---------- 级联浮层（挂到 body，hover 展开子面板） ---------- */
  let mount = null;

  function open(x, y) {
    if (mount) { mount.remove(); mount = null; }
    const tree = buildTree();
    const root = document.createElement('div');
    root.className = 'xy-menu';
    root.addEventListener('contextmenu', e => e.preventDefault());

    const openChild = new Map();
    let closed = false;
    let leaveTimer = null;

    function hideChain(panel) {
      panel.style.display = 'none';
      const child = openChild.get(panel);
      if (child) { openChild.delete(panel); hideChain(child); }
    }

    function showPanel(panel, item) {
      const rect = item.getBoundingClientRect();
      const pr = item.parentElement.getBoundingClientRect();
      panel.style.display = 'block';
      const pw = panel.offsetWidth, ph = panel.offsetHeight;
      let left = pr.right + 6;
      if (left + pw > window.innerWidth - 4) left = pr.left - pw - 6;
      let top = rect.top;
      if (top + ph > window.innerHeight - 4) top = Math.max(4, window.innerHeight - ph - 4);
      panel.style.left = Math.max(4, left) + 'px';
      panel.style.top = top + 'px';
    }

    function buildPanel(nodes) {
      const panel = document.createElement('div');
      panel.className = 'xy-menu-col';
      panel.style.display = 'none';
      nodes.forEach(node => {
        const item = document.createElement('div');
        item.className = 'xy-menu-item';
        const label = document.createElement('span');
        label.className = 'xy-menu-label';
        label.textContent = node.label;
        item.appendChild(label);

        if (node.children) {
          item.classList.add('xy-menu-branch');
          const arrow = document.createElement('span');
          arrow.className = 'xy-menu-arrow';
          arrow.textContent = '▸';
          item.appendChild(arrow);
          const childPanel = buildPanel(node.children);
          root.appendChild(childPanel);
          item.addEventListener('mouseenter', () => {
            const prev = openChild.get(panel);
            if (prev && prev !== childPanel) hideChain(prev);
            openChild.set(panel, childPanel);
            showPanel(childPanel, item);
          });
        } else {
          item.addEventListener('mouseenter', () => {
            const prev = openChild.get(panel);
            if (prev) hideChain(prev);
          });
          item.addEventListener('click', e => {
            e.preventDefault(); e.stopPropagation();
            close();
            dispatch(node);
          });
        }
        panel.appendChild(item);
      });
      return panel;
    }

    const rootPanel = buildPanel(tree);
    rootPanel.style.display = 'block';
    root.appendChild(rootPanel);
    document.body.appendChild(root);
    mount = root;

    const rw = rootPanel.offsetWidth, rh = rootPanel.offsetHeight;
    let left = x, top = y;
    if (left + rw > window.innerWidth - 4) left = Math.max(4, window.innerWidth - rw - 4);
    if (top + rh > window.innerHeight - 4) top = Math.max(4, window.innerHeight - rh - 4);
    rootPanel.style.left = left + 'px';
    rootPanel.style.top = top + 'px';
    if (window.I18N && window.I18N.apply) window.I18N.apply();

    root.addEventListener('mouseleave', () => {
      if (leaveTimer) clearTimeout(leaveTimer);
      leaveTimer = setTimeout(close, 200);
    });
    root.addEventListener('mouseover', () => { if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; } });

    const onDocDown = e => { if (!closed && !root.contains(e.target)) close(); };
    const onDocKey = e => { if (!closed && e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDocDown, true);
    document.addEventListener('keydown', onDocKey, true);

    function close() {
      if (closed) return;
      closed = true;
      if (leaveTimer) clearTimeout(leaveTimer);
      document.removeEventListener('mousedown', onDocDown, true);
      document.removeEventListener('keydown', onDocKey, true);
      root.remove();
      mount = null;
    }
  }

  function close() { if (mount) mount.remove(); mount = null; }

  /* ---------- 面板内分组点菜（安卓 / 面板里用，不弹浮层） ---------- */
  function renderPanel() {
    const list = document.getElementById('menuActList');
    if (!list) return;
    const groups = (ACT() && ACT().groups) || [];
    list.innerHTML = '';
    groups.forEach(g => {
      const sec = document.createElement('div');
      sec.className = 'menu-grp';
      const head = document.createElement('div');
      head.className = 'menu-grp-head';
      head.textContent = g.label;
      sec.appendChild(head);
      const pills = document.createElement('div');
      pills.className = 'menu-pills';
      g.pool.forEach(slug => {
        const p = document.createElement('div');
        p.className = 'menu-pill';
        p.textContent = ACT().zh(slug);
        p.addEventListener('click', () => { ACT().play(slug, { ms: 4200 }); });
        pills.appendChild(p);
      });
      sec.appendChild(pills);
      list.appendChild(sec);
    });
    if (window.I18N && window.I18N.apply) window.I18N.apply();
  }

  /* ---------- 绑定：桌面右键；面板内分组 ---------- */
  function bind() {
    // 动作名表异步补全/切换语言后重画一次点菜面板（2.9.0：修面板只显示 click-hop 这类 slug）
    // 注意：不能监听 langchange 再 renderPanel —— i18n.apply() 自己会 emit langchange，会无限递归
    window.addEventListener('petnames', () => renderPanel());
    const wrap = document.getElementById('petWrap');
    if (wrap) {
      wrap.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        open(e.clientX, e.clientY);
      });
    }
    renderPanel();
  }

  window.XY_MENU = { open, close, renderPanel };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else setTimeout(bind, 60);
})();

/* 插件市场标签页：收集 GitHub 上的 DSH 社区插件放进 App。
 * 安装方式：安卓交给 DSHA 的 dsha://install 唤起安装；电脑交给本机 DSH 的插件命令安装。
 * 清单远端来自 dsh-plugin-market/registry/app-market.json，拉不到时用内置清单兜底。
 * 千问本地模型不在插件市场里（它是 App 自带的「本地小模型」功能）。
 */
(function () {
  const T = (s, ...a) => (window.t ? window.t(s, ...a) : s);
  const REMOTE_URLS = [
    'https://raw.githubusercontent.com/xiaoyudedouge/dsh-plugin-market/main/registry/app-market.json',
    'https://cdn.jsdelivr.net/gh/xiaoyudedouge/dsh-plugin-market@main/registry/app-market.json'
  ];
  const LS_LIST = 'xy.market.list.v1';
  const LS_USED = 'xy.market.used.v1';
  const BUILTIN = [
  {
    "id": "dsh-xiaoyu-plugin",
    "name": "小鱼陪你打游戏 · DSH 插件",
    "author": "xiaoyudedouge",
    "repo": "https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin",
    "category": "连接",
    "stars": 0,
    "version": "2.3.30",
    "pkg": "dsh-xiaoyu-plugin",
    "desc": "把「小鱼陪你打游戏」桌宠接上 DSH / DeepSeek / Ollama：固定端口、自动发现、OpenAI 兼容，也能单独 node index.js 运行。",
    "spec": "https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin/archive/03c4e86a2d86feff32c7ba48991ecb81a91f2734.tar.gz"
  },
  {
    "id": "dsh-conv-bridge",
    "name": "对话互通 · 手机 DSHA ↔ 电脑 DSH",
    "author": "xiaoyudedouge",
    "repo": "https://github.com/xiaoyudedouge/dsh-conv-bridge",
    "category": "连接",
    "stars": 0,
    "version": "1.0.2",
    "pkg": "dsh-conv-bridge",
    "desc": "安卓 DSHA 与 Windows DSH 的对话互通插件：局域网自动发现 + 配对码，互看会话、跨设备续聊、把对话搬到另一台机器继续。",
    "spec": "https://github.com/xiaoyudedouge/dsh-conv-bridge/archive/b82c972ac4dbf05141d8d25685e91d4827323b26.tar.gz"
  },
  {
    "id": "dshmarket",
    "name": "DSH 可视化插件市场",
    "author": "dsh-market",
    "repo": "https://github.com/dsh-market/dsh-market",
    "category": "插件市场",
    "stars": 15893,
    "version": "1.89.4",
    "pkg": "dshmarket",
    "desc": "在 DSH 界面里逛、搜、一键安装社区插件。",
    "spec": "https://github.com/dsh-market/dsh-market/archive/a5195371c6e05f606091b7a3d5a0323ca5bdea2f.tar.gz"
  },
  {
    "id": "dsh-tui",
    "name": "DSH TUI 终端界面",
    "author": "ccch1mneyyy",
    "repo": "https://github.com/ccch1mneyyy/dsh-TUI",
    "category": "界面",
    "stars": 10025,
    "version": "0.22.2",
    "pkg": "@deepseek-harness-tui/dsh-tui",
    "desc": "DeepSeek Harness 的交互式终端界面：在命令行里管理会话、工具和智能体。",
    "spec": "https://github.com/ccch1mneyyy/dsh-TUI/archive/8f7445c0172632c2f727988e6b74df259e6bc64c.tar.gz"
  },
  {
    "id": "dsh-wallpaper-engine",
    "name": "壁纸引擎 · 透明玻璃界面",
    "author": "elysia395",
    "repo": "https://github.com/elysia395/dsh-wallpaper-engine",
    "category": "界面",
    "stars": 11776,
    "version": "1.5.6",
    "pkg": "dsh-plugin-wallpaper-engine",
    "desc": "把本机 Wallpaper Engine 壁纸放到 DSH 网页界面背后，带可调节模糊、边框和液体玻璃风格。",
    "spec": "https://github.com/elysia395/dsh-wallpaper-engine/archive/1e01ff32bc289647f28db7a55018dd923e0a9667.tar.gz"
  },
  {
    "id": "dsh-better-sidebar",
    "name": "Better Sidebar 侧边栏工作台",
    "author": "omdsh-dev",
    "repo": "https://github.com/omdsh-dev/DSH-better-sidebar",
    "category": "界面",
    "stars": 5622,
    "version": "0.37.0",
    "pkg": "dsh-better-sidebar",
    "desc": "更顺手的侧边栏和底部工作台，支持设置里深度自定义，也能一键退回官方标签。",
    "spec": "https://github.com/omdsh-dev/DSH-better-sidebar/archive/ede7f7dc2fe9ea822af932f53b7f925e0de3c03d.tar.gz"
  },
  {
    "id": "dsh-agent-teams",
    "name": "AgentTeams 多智能体团队",
    "author": "NanmiCoder",
    "repo": "https://github.com/NanmiCoder/dsh-agent-teams",
    "category": "多智能体",
    "stars": 3546,
    "version": "0.1.34",
    "pkg": "@nanmicoder/dsh-agent-teams",
    "desc": "用自然语言组建多智能体团队：队长、成员、带依赖的任务和消息，网页里有树状监控面板。",
    "spec": "https://github.com/NanmiCoder/dsh-agent-teams/archive/770f87b6063efdc03b418e78a296046fbc6eaa63.tar.gz"
  },
  {
    "id": "dsh-mobile-plugin",
    "name": "DSH 手机端移动接口",
    "author": "WNLUO",
    "repo": "https://github.com/WNLUO/dsh-mobile-plugin",
    "category": "远程",
    "stars": 1211,
    "version": "0.5.237",
    "pkg": "dsh-mobile-plugin",
    "desc": "为 DSH 手机 App 提供 Mobile API 和转发客户端，让电脑端 DSH 可以连手机。",
    "spec": "https://github.com/WNLUO/dsh-mobile-plugin/archive/7ff8fbd1c45dd22b3ca52fc846a8934db9bfc0ab.tar.gz"
  },
  {
    "id": "dsh-whale-widget",
    "name": "余额小鲸鱼挂件",
    "author": "MeteorNOX",
    "repo": "https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget",
    "category": "界面",
    "stars": 7833,
    "version": "0.5.2",
    "pkg": "dsh-whale-widget",
    "desc": "住在 DSH 界面右下角的小鲸鱼娘，帮你盯 DeepSeek 账户余额，对话结束、提问、授权时都能提醒。",
    "spec": "https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget/archive/1cfb520646b52690c55cca4757fb40e75acb78de.tar.gz"
  },
  {
    "id": "dsh-context",
    "name": "dsh-context 上下文管理",
    "author": "bowenliang123",
    "repo": "https://github.com/bowenliang123/dsh-context",
    "category": "上下文",
    "stars": 5872,
    "version": "0.103.0",
    "pkg": "dsh-context",
    "desc": "看清上下文是怎么拼出来的、怎么变化，带上下文仪表盘和上下文命令。",
    "spec": "https://github.com/bowenliang123/dsh-context/archive/af44b2e057c33d01b365f73f08bf7be78cdfab22.tar.gz"
  },
  {
    "id": "dsh-ops",
    "name": "dsh-ops 原生文件与工具",
    "author": "T-Auto",
    "repo": "https://github.com/T-Auto/dsh-ops",
    "category": "工具",
    "stars": 6624,
    "version": "0.5.14",
    "pkg": "dsh-ops",
    "desc": "给 DSH 补上原生文件和 PTC 工具，支持 Windows x64、Linux x64 和 macOS；Windows 还带可选 PowerShell 集成。",
    "spec": "https://github.com/T-Auto/dsh-ops/archive/bcbe9f2e1744361cce7ae621d54fade180dd6627.tar.gz"
  },
  {
    "id": "answer-me-with-html",
    "name": "用一页 HTML 回答难题",
    "author": "QingYunA",
    "repo": "https://github.com/QingYunA/answer-me-with-html",
    "category": "效率",
    "stars": 7251,
    "version": "0.6.6",
    "pkg": "answer-me-with-html",
    "desc": "遇到难题让模型写成一页 HTML：短 Markdown 草稿加内置 CLI 处理模板、SVG 自动排版和受控写作检查。",
    "spec": "https://github.com/QingYunA/answer-me-with-html/archive/0cb929d89232ab64a70c96620410f026a43b087a.tar.gz"
  },
  {
    "id": "dsh-find-plugin",
    "name": "找插件 · dsh-find-plugin",
    "author": "awesome-dsh-plugin",
    "repo": "https://github.com/awesome-dsh-plugin/dsh-find-plugin",
    "category": "工具",
    "stars": 252,
    "version": "0.4.0",
    "pkg": "dsh-find-plugin",
    "desc": "在 DSH 里直接找插件：实时搜索 GitHub 上的 dsh-plugin 主题仓库并按星标排序。",
    "spec": "https://github.com/awesome-dsh-plugin/dsh-find-plugin/archive/afce1cd43f98b8a8b02e4a35cd6a65d6444de412.tar.gz"
  },
  {
    "id": "dsh-plugin-subscriptions",
    "name": "订阅接入 · ChatGPT / Claude / Copilot 等",
    "author": "V1ki",
    "repo": "https://github.com/V1ki/dsh-plugin-subscriptions",
    "category": "接入",
    "stars": 689,
    "version": "0.11.1",
    "pkg": "dsh-plugin-subscriptions",
    "desc": "把 ChatGPT（Codex）、Claude、Grok、GitHub Copilot、Kimi Code、GLM 等订阅接入 DSH 当模型提供方，支持浏览器登录。",
    "spec": "https://github.com/V1ki/dsh-plugin-subscriptions/archive/ea0354d2f1b78939d2645f1442ab3132385b7588.tar.gz"
  },
  {
    "id": "dsh-im",
    "name": "多平台 IM 接入 · 微信 / QQ / 飞书 等",
    "author": "xmanrui",
    "repo": "https://github.com/xmanrui/dsh-im",
    "category": "连接",
    "stars": 4277,
    "version": "5.16.3",
    "pkg": "@xmanrui/dsh-im",
    "desc": "把微信、飞书、企业微信、钉钉、QQ、Telegram、WhatsApp、Slack、Discord、Matrix 接入 DSH。",
    "spec": "https://github.com/xmanrui/dsh-im/archive/5befae62cccbed06c4833cca6b1f28f3eeb7cd38.tar.gz"
  },
  {
    "id": "ds-harness-remote",
    "name": "DSH 远程访问 · P2P 端到端加密",
    "author": "liguobao",
    "repo": "https://github.com/liguobao/ds-harness-remote",
    "category": "远程",
    "stars": 5470,
    "version": "0.7.0",
    "pkg": "ds-harness-remote",
    "desc": "通过 P2P 端到端加密远程访问 DeepSeek Harness 等工作区，支持网页和手机客户端。",
    "spec": "https://github.com/liguobao/ds-harness-remote/archive/d55cf8bef02139604658acee639d95439ccb8462.tar.gz"
  }
];

  let items = BUILTIN.slice();
  let q = '';
  let busy = {};
  let state = { key: '', args: [], err: false };
  let source = 'builtin';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function isExcluded(it) {
    const text = [it.id, it.name, it.desc, it.category, it.kind].join(' ');
    if (it.exclude || it.kind === 'local-model' || it.localModel) return true;
    if (/本地模型|本地部署|local[ -]?model|gguf|llama\.cpp/i.test(text)) return true;
    if (/(qwen|千问|通义).{0,16}(本地|local|gguf|llama|离线)/i.test(text)) return true;
    return false;
  }
  function clean(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = {};
    for (const r of raw) {
      if (!r || typeof r !== 'object') continue;
      const id = String(r.id || '').trim();
      const name = String(r.name || '').trim();
      const spec = String(r.spec || '').trim();
      if (!id || !name || !spec || seen[id]) continue;
      if (isExcluded(r)) continue;
      if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(archive|releases)\/[A-Za-z0-9_./-]+$/.test(spec) && !/^https:\/\/registry\.npmjs\.org\/[A-Za-z0-9_.@/-]+\/-\/[A-Za-z0-9_.-]+\.tgz$/.test(spec)) continue;
      if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(r.repo || ''))) continue;
      seen[id] = 1;
      out.push({
        id, name,
        author: String(r.author || '').trim(),
        repo: String(r.repo || '').trim(),
        category: String(r.category || '').trim(),
        stars: Number(r.stars) || 0,
        version: String(r.version || '').trim(),
        pkg: String(r.pkg || '').trim(),
        desc: String(r.desc || '').trim(),
        spec
      });
    }
    return out;
  }
  function fmtStars(n) {
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n || 0);
  }
  function readUsed() {
    try { return JSON.parse(localStorage.getItem(LS_USED) || '{}') || {}; } catch (e) { return {}; }
  }
  function markUsed(id, ok) {
    try { const u = readUsed(); u[id] = ok ? Date.now() : 0; localStorage.setItem(LS_USED, JSON.stringify(u)); } catch (e) {}
  }
  function loadCache() {
    try {
      const raw = localStorage.getItem(LS_LIST);
      if (!raw) return;
      const o = JSON.parse(raw);
      const list = clean(o && o.items);
      if (list.length) { items = list; source = 'cache'; }
    } catch (e) {}
  }
  function saveCache(o) {
    try { localStorage.setItem(LS_LIST, JSON.stringify(o)); } catch (e) {}
  }
  function dest() {
    const ab = window.AndroidBridge, nb = window.NativeBridge;
    if (ab && ab.installDshPlugin) return 'DSHA';
    if (nb && nb.dshInstallPlugin) return 'DSH';
    return '';
  }
  function setState(key, args, err) {
    state = { key: key || '', args: args || [], err: !!err };
    paintState();
  }
  function paintState() {
    const el = document.getElementById('mktState');
    if (!el) return;
    let txt = state.key ? T(state.key, ...state.args) : '';
    if (!state.key) {
      if (source === 'remote') txt = T('已从 GitHub 更新 · {0} 个插件', items.length);
      else if (source === 'cache') txt = T('已读取本机缓存 · {0} 个插件', items.length);
      else txt = T('内置清单 · {0} 个插件', items.length);
    }
    txt += ' · ' + T('插件来源：GitHub；安装由 DSH/DSHA 完成');
    el.textContent = txt;
    el.classList.toggle('mkt-err', state.err);
  }
  function btnInstallText() {
    const d = dest();
    return d ? T('安装到 {0}', d) : T('复制安装地址');
  }
  function render() {
    const box = document.getElementById('mktList');
    if (!box) return;
    const kw = q.trim().toLowerCase();
    const list = items.filter(it => {
      if (!kw) return true;
      return [it.name, it.desc, it.author, it.repo, it.category, it.id, it.pkg].join(' ').toLowerCase().includes(kw);
    });
    const used = readUsed();
    box.innerHTML = list.map(it => {
      const isBusy = !!busy[it.id];
      const label = isBusy ? T('正在安装…') : (used[it.id] && dest() ? T('再装一次') : btnInstallText());
      return '<div class="mkt-card" data-id="' + esc(it.id) + '">' +
        '<div class="mkt-head"><div class="mkt-title"><b>' + esc(it.name) + '</b>' +
          (it.category ? '<span class="mkt-cat">' + esc(it.category) + '</span>' : '') +
        '</div><span class="mkt-stars">★ ' + esc(fmtStars(it.stars)) + '</span></div>' +
        '<div class="mkt-repo">GitHub · ' + esc(it.repo.replace('https://github.com/', '')) + '</div>' +
        '<div class="mkt-desc">' + esc(it.desc) + '</div>' +
        '<div class="mkt-foot"><span class="mkt-ver">v' + esc(it.version || '') + '</span>' +
          '<span class="mkt-sp"></span>' +
          '<button class="btn ghost mkt-copy" data-act="copy"' + (isBusy ? ' disabled' : '') + '>' + esc(T('复制地址')) + '</button>' +
          '<button class="btn mkt-install" data-act="install"' + (isBusy ? ' disabled' : '') + '>' + esc(label) + '</button>' +
        '</div></div>';
    }).join('');
    if (!list.length) box.innerHTML = '<div class="hint" style="padding:14px 0">' + esc(T('没有找到匹配的插件')) + '</div>';
    paintState();
  }
  async function refresh(quiet) {
    if (!quiet) setState('正在读取插件列表…', [], false);
    let got = false;
    for (const url of REMOTE_URLS) {
      try {
        const r = await window.Bridge.http({ url: url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), method: 'GET', timeout: 12000 });
        if (!r || r.status !== 200 || !r.text) continue;
        const o = JSON.parse(r.text);
        const list = clean(o.items || (o.payload && o.payload.items));
        if (!list.length) continue;
        items = list;
        source = 'remote';
        saveCache({ schema: 1, updated: o.updated || '', items: list });
        got = true;
        break;
      } catch (e) {}
    }
    if (!got && !quiet) setState('读取远端列表失败，先显示本机清单', [], true);
    else if (got && !quiet) setState('', [], false);
    render();
  }
  async function copy(text, doneKey) {
    let ok = false;
    try {
      const b = window.Bridge;
      if (b && b.copyText) { ok = await b.copyText(text); }
      if (!ok && navigator.clipboard) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (e) {}
    setState(ok ? (doneKey || '已复制安装地址') : '复制失败，请长按链接手动复制', ok ? [] : [], !ok);
    return ok;
  }
  async function install(id) {
    const it = items.find(x => x.id === id);
    if (!it || busy[id]) return;
    busy[id] = 1;
    render();
    setState('正在交给 {0} 安装「{1}」…', [dest() || 'DSH/DSHA', it.name], false);
    let r;
    try {
      r = await window.Bridge.installDshPlugin(it.spec, it.pkg || it.id, it.version || '');
    } catch (e) {
      r = { ok: false, code: 'ERROR', msg: String(e && e.message || e) };
    }
    busy[id] = 0;
    if (r && r.ok) {
      markUsed(id, true);
      setState('已发送给 {0} 安装：{1}', [dest() || 'DSH/DSHA', it.name], false);
      render();
      return;
    }
    const code = r && r.code;
    if (code === 'NO_DSHA') setState('没检测到 DSHA，请先安装 DSHA 再点安装。', [], true);
    else if (code === 'NO_DSH') setState('没找到 dsh 命令：请确认电脑已安装 DSH 并已加入 PATH，再把 dsh 路径配好后重试。', [], true);
    else if (code === 'UNSUPPORTED') {
      busy[id] = 0;
      render();
      await copy(it.spec, '当前环境不能直接安装，已复制安装地址');
      return;
    } else if (code === 'TIMEOUT') setState('安装超时，请检查 DSH 是否在运行，或先完全退出 DSH 桌面版后再试。', [], true);
    else if (code === 'DSH_RUNNING') setState('DSH 桌面版正在运行，请先完全退出 DSH 桌面版，再回来点一次安装。', [], true);
    else setState('安装失败：{0}', [String((r && (r.msg || r.log)) || code || '未知错误').slice(-360)], true);
    render();
  }

  function init() {
    const box = document.getElementById('mktList');
    if (!box) return;
    loadCache();
    render();
    const search = document.getElementById('mktSearch');
    if (search) search.addEventListener('input', () => { q = search.value; render(); });
    const rf = document.getElementById('mktRefresh');
    if (rf) rf.onclick = () => refresh(false);
    box.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('button[data-act]');
      if (!btn) return;
      const card = btn.closest('.mkt-card');
      if (!card) return;
      const id = card.dataset.id;
      const it = items.find(x => x.id === id);
      if (!it) return;
      if (btn.dataset.act === 'copy') copy(it.spec);
      else if (btn.dataset.act === 'install') install(id);
    });
    window.addEventListener('langchange', render);
    refresh(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})();

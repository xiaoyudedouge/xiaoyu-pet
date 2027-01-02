/* 主流程：界面、对话、设置、免点击监听 */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const isOverlay = /[?&]overlay=1/.test(location.search) || /[?&#]overlay=1/.test(location.hash) || !!(window.Bridge && Bridge.isOverlay);
  const panel = $('#panel');
  const chatList = $('#chatList');

  /* ---------------- 启动 ---------------- */
  window.CONFIG.load();
  const c = window.CFG;
  if (isOverlay) { document.documentElement.classList.add('overlay'); document.body.classList.add('overlay'); }

  // 桌面端（Electron）：html+body 一起透明，否则 html 的近黑底色会铺满整窗形成「黑边」
  if (Bridge.isDesktop || Bridge.platform === 'windows') {
    document.documentElement.classList.add('desk');
    document.body.classList.add('desk');
  }

  if (!isOverlay && Bridge.platform === 'android') document.body.classList.add('app');

  document.body.classList.toggle('perf', !!c.perf);
  const isAndroid = Bridge.platform === 'android';
  if (isAndroid) document.body.classList.add('android');
  // 安卓默认不跑实时模糊（WebView 软件模糊太贵），可在动作页开「高清玻璃」
  const applyGlass = () => document.body.classList.toggle('android-lite', isAndroid && !c.glassHd);
  applyGlass();
  document.body.classList.toggle('lowfx', c.lowfx !== false);

  if (c.petSkin && c.petSkin !== 'video') { c.petSkin = 'video'; window.CONFIG.save(); }
  Pet.init(c);
  try { fitWindow(c.petSize || 220); } catch (e) {}
  Pet.onTap = () => {
    Pet.resetIdle();
    Pet.happy(2);
    const lines = ['别捏，本鱼脾气好不是好欺负。', '嗯？有事说事。', '本鱼在，说。', '捏一下要收一个饭团的。'];
    Pet.say(lines[Math.floor(Math.random() * lines.length)], 1800);
  };

  // 长按宠物 → 打开面板
  let pressTimer = null;
  ['mousedown', 'touchstart'].forEach(ev => {
    $('#petWrap').addEventListener(ev, () => {
      pressTimer = setTimeout(() => {
        if (Bridge.platform === 'android') { try { Bridge._ab.openPanel(); } catch (e) { openPanel(); } }
        else openPanel();
      }, 620);
    }, { passive: true });
  });
  ['mouseup', 'touchend', 'mouseleave', 'touchmove'].forEach(ev => {
    $('#petWrap').addEventListener(ev, () => clearTimeout(pressTimer), { passive: true });
  });

  // 2.9.12：悬浮窗只跑轻量启动：宠物本体 + 长按开 App + 方向同步；
  // 设置页/输入框绑定/无障碍轮询/手势/下雪/节日/市场/直播都不在悬浮窗里初始化。
  if (isOverlay) {
    try { setupOrientation(); } catch (e) {}
    let readySent = false;
    const sendReady = () => {
      if (readySent) return;
      readySent = true;
      try { if (Bridge._ab && Bridge._ab.overlayReady) Bridge._ab.overlayReady(); } catch (e) {}
    };
    requestAnimationFrame(() => requestAnimationFrame(sendReady));
    window.addEventListener('load', () => setTimeout(sendReady, 120), { once: true });
    setTimeout(sendReady, 900);
    return;
  }

  bindUI();
  fillForm();
  if (c.firstRun) $('#welcome').classList.remove('hidden');
  else setTimeout(() => Pet.say('本鱼回来了，这局打哪？', 2600), 900);

  if (c.autoListen && !isOverlay) startVoice();
  if (c.liveOn && !isOverlay) Live.start();
  setupOrientation();
  setupAccessUi();
  setupHitThrough();
  $('#envInfo').textContent = '平台：' + Bridge.platform + (isOverlay ? ' · 悬浮模式' : ' · 窗口模式');

  /* ---------------- 对话 ---------------- */
  async function ask(text, fromVoice) {
    text = (text || '').trim();
    if (!text) return;
    Pet.resetIdle();
    // 本地指令短路：语音/打字指令直接点播动作，不发给大模型
    const cmd = window.XY_CMD && XY_CMD.exec(text);
    if (cmd) {
      addMsg('me', text);
      try { cmd.run(); } catch (e) {}
      if (cmd.reply) { addMsg('ai', cmd.reply); Pet.say(cmd.reply); }
      return;
    }
    Pet.wake(false);
    addMsg('me', text);
    Pet.setState('talk');
    const r = await AI.chat(text);
    addMsg('ai', r.text);
    Pet.say(r.text);
    if (c.ttsOn && r.text) {
      Voice.setMuted(true);
      await speakOut(r.text, c.ttsRate);
      Voice.setMuted(false);
      Pet.setState('idle');
    }
  }

  function addMsg(kind, text) {
    const d = document.createElement('div');
    d.className = 'msg ' + kind;
    d.textContent = (kind === 'ai' ? (c.petName + '：') : '') + text;
    chatList.appendChild(d);
    chatList.parentElement.scrollTop = 1e9;
  }

  async function startVoice() {
    const r = await Voice.start(txt => ask(txt, true));
    if (!r.ok) {
      Pet.sayQuiet(r.msg || '耳朵没打开');
      $('#btnMic').style.opacity = .45;
    } else {
      $('#btnMic').style.opacity = 1;
    }
  }

  /* ---------------- 界面绑定 ---------------- */
  function bindUI() {
    bindPressFeedback();
    $('#btnMic').onclick = () => {
      if (isOverlay) { Pet.sayQuiet('悬浮模式先不占麦克风，回 App 里跟我说。'); return; }
      if (Voice.on) { Voice.stop(); Pet.sayQuiet('耳朵关了。'); }
      else { startVoice(); Pet.sayQuiet('耳朵竖起来了，说吧。'); }
    };
    $('#btnChat').onclick = () => { openPanel('chat'); $('#chatInput').focus(); };
    $('#btnSet').onclick = () => openPanel('ai');
    $('#btnAct').onclick = () => openPanel('act');
    $('#btnLive').onclick = () => openPanel('live');
    $('#btnHide').onclick = () => Bridge.minimizeToTray();
    $('#panelClose').onclick = () => closePanel();
    $('#welcomeOk').onclick = () => { $('#welcome').classList.add('hidden'); c.firstRun = false; window.CONFIG.save(); Pet.say('本鱼上线，先打一局？'); };

    $('#chatSend').onclick = sendChat;
    $('#chatInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
    function sendChat() { const v = $('#chatInput').value; $('#chatInput').value = ''; ask(v); }

    $$('.tabs button').forEach(b => b.onclick = () => {
      $$('.tabs button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      $$('.pane').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== b.dataset.tab));
    });

    // 动作药丸
    $$('[data-act]').forEach(p => p.onclick = () => {
      Pet.do(p.dataset.act);
      if (p.dataset.act === 'walk') Pet.say('溜达一下。', 1500);
    });

    // 开关
    $$('.sw').forEach(sw => {
      if (!sw.dataset.cfg) return;   // 自己单独接管的自定义开关（如只在桌面显示）不要被这里覆盖
      sw.classList.toggle('on', !!c[sw.dataset.cfg]);
      sw.onclick = () => {
        const k = sw.dataset.cfg;
        c[k] = !c[k];
        sw.classList.toggle('on', c[k]);
        window.CONFIG.save();
        if (k === 'roaming') Pet.scheduleRoam(c);
        if (k === 'autoSleep') Pet.resetIdleTimer(c);
        if (k === 'autoListen') { (c.autoListen && !isOverlay) ? startVoice() : Voice.stop(); }
        if (k === 'alwaysTop') Bridge.setAlwaysTop(c.alwaysTop);
        if (k === 'liveOn') { Live.stop(); if (c.liveOn) Live.start(); }
        if (k === 'perf') document.body.classList.toggle('perf', !!c.perf);
        if (k === 'glassHd') applyGlass();
        if (k === 'lowfx') document.body.classList.toggle('lowfx', c.lowfx !== false);
        if (k === 'agentOn') { refreshAccess(); syncEstop(); }
        if (k === 'wxOn' && window.XY_WX) window.XY_WX.toggle(c[k]);
      };
    });

    // 大小
    const sr = $('#sizeRange');
    sr.value = c.petSize;
    $('#sizeVal').textContent = c.petSize;
    let sizeTimer = null;
    sr.oninput = () => {
      const v = +sr.value;
      $('#sizeVal').textContent = v;
      Pet.applySize(v); c.petSize = v;
      try { if (Bridge._ab && Bridge._ab.setPetPx) Bridge._ab.setPetPx(v); } catch (e) {}
      clearTimeout(sizeTimer);
      sizeTimer = setTimeout(() => { window.CONFIG.save(); fitWindow(v); }, 180);
    };

    // 窗口跟着角色大小走（Windows / 安卓悬浮窗）
    Pet.fitWindow = fitWindow;
    function fitWindow(px) {
      // 安卓悬浮窗的窗口尺寸由 PetService 按 dp 自己算；这里再调 resizeWindow 会把窗口撑成 341×390dp 占满屏幕
      if (!(Bridge.isDesktop || Bridge.platform === 'windows')) return;
      const w = Math.max(320, Math.round(px * 1.55));
      const h = Math.round(px + 170);
      try { if (Bridge.setWindowSize) Bridge.setWindowSize(w, h); } catch (e) {}
    }

    // 对话选择（自绘下拉，安卓 WebView 的原生 select 太丑）
    const convListEl = $('#convList');
    function closeConv() { convListEl.classList.add('hidden'); }

    // 探活噪音：老版本「测试连接」每点一次就新建的会话，标题只有这两种
    const NOISE_TITLES = { 'ping': 1, '在吗？一句话回我': 1 };
    function noiseConv(x) {
      if (!x) return true;
      if (x.count === 0) return true;
      const t = String(x.title || '').trim();
      return !!NOISE_TITLES[t];
    }
    // 列表要干净：去掉空会话与探活残留，同名同源只留最新一条
    function cleanConvs(arr) {
      const seen = {};
      return (arr || []).filter(x => {
        if (noiseConv(x)) return false;
        const key = (x.source || '') + '|' + String(x.title || '').trim();
        if (!String(x.title || '').trim()) return true;
        if (seen[key]) return false;
        seen[key] = 1;
        return true;
      });
    }
    function renderConvs(sel) {
      const cur = sel !== undefined ? sel : (c.dshConv || '');
      // 列表要干净：隐藏一条消息都没有的空会话，同名同来源只留最新一条
      const arr = cleanConvs(c.convList);
      let html = '<div class="item' + (cur ? '' : ' on') + '" data-id="">不绑定 · 每次新开</div>';
      arr.forEach(x => {
        const tag = x.source === 'dsh' ? '<i class="src dsh">DSH</i>' : (x.source === 'plugin' ? '<i class="src own">插件</i>' : '');
        html += '<div class="item' + (x.id === cur ? ' on' : '') + '" data-id="' + x.id + '">'
          + tag + ((x.title || x.id) + '').replace(/[<>&]/g, '') + '</div>';
      });
      if (!arr.length) html += '<div class="item empty">还没有列表 · 点右边「刷新」拉一下，或在下面直接填 ID</div>';
      convListEl.innerHTML = html;
      const picked = arr.find(x => x.id === cur);
      $('#convBtn').textContent = picked ? ((picked.title || picked.id) + '').slice(0, 20)
        : (cur ? ('ID · ' + cur).slice(0, 22) : '不绑定 · 每次新开');
      convListEl.querySelectorAll('.item').forEach(it => {
        it.onclick = () => {
          c.dshConv = it.dataset.id || '';
          $('#dshConv').value = c.dshConv;
          const k = window.CONFIG.epKey(c.apiBase);
          c.convMap = c.convMap || {}; c.convMap[k] = c.dshConv;
          window.CONFIG.save();
          renderConvs(); closeConv();
          Pet.say(c.dshConv ? '好，接着那个对话聊。' : '行，开新话头。');
        };
      });
    }
    renderConvs();
    $('#convBtn').onclick = e => { e.stopPropagation(); convListEl.classList.toggle('hidden'); };
    // 点列表自己的空白处也收起来（不然铺满屏时看着像关不掉）
    convListEl.onclick = e => { if (e.target === convListEl) closeConv(); };
    document.addEventListener('click', e => { if (!e.target.closest('#convCombo')) closeConv();
      if (!e.target.closest('#epPop') && !e.target.closest('.epConvBtn')) closeEpPop(); });

    $('#convNew').onclick = () => {
      c.dshConv = ''; $('#dshConv').value = '';
      const k = window.CONFIG.epKey(c.apiBase);
      c.convMap = c.convMap || {}; c.convMap[k] = '';
      window.CONFIG.save(); renderConvs(''); closeConv();
      Pet.say('新对话，说。');
    };

    // 手填 session / conversation id → 自动识别是哪一个已有对话
    // 表单里的地址和"当前真正生效的端点"可能不是同一个（改了一半没保存），
    // 识别对话时按「表单 → 当前端点」顺序各试一次，别对着旧地址报连不上。
    const baseCands = () => {
      const out = [];
      const push = u => {
        const v = String(u || '').replace(/\/+$/, '');
        if (v && out.indexOf(v) < 0) out.push(v);
      };
      push($('#apiBase').value); push(c.apiBase);
      return out;
    };

    const bindConvId = async () => {
      const el = $('#dshConv'); if (!el) return;
      const raw = el.value.trim();
      const out = $('#convHint');
      const bases = baseCands();
      c.convMap = c.convMap || {};
      if (!raw) {
        c.dshConv = ''; c.convMap[window.CONFIG.epKey(c.apiBase)] = '';
        window.CONFIG.save(); renderConvs('');
        out.textContent = '已解绑，下一条开新对话。';
        return;
      }
      if (!bases.length) { out.textContent = '先填接口地址，才能识别这个 ID。'; return; }
      out.textContent = '正在识别 ' + raw + ' …';
      try {
        let r = { ok: false, err: '' };
        let used = bases[0];
        for (let i = 0; i < bases.length; i++) {
          r = await AI.resolveConv(bases[i], raw);
          used = bases[i];
          if (r.ok) break;
        }
        if (r.ok) {
          // 识别成功用的是"当前端点"而不是表单值时，把表单也纠正过来
          if (used !== bases[0]) { $('#apiBase').value = used; c.apiBase = used; }
          const k = window.CONFIG.epKey(c.apiBase);
          c.dshConv = r.id; el.value = r.id; c.convMap[k] = r.id;
          window.CONFIG.save(); renderConvs(r.id); closeConv();
          const moved = used !== bases[0] ? '（按当前端点 ' + used + ' 认的）' : '';
          out.textContent = '✅ 识别到对话「' + (r.title || r.id) + '」（' + r.id + '），接着它聊。' + moved;
          Pet.say('认出这个对话了：' + String(r.title || r.id).slice(0, 12));
        } else {
          const k = window.CONFIG.epKey(c.apiBase);
          c.dshConv = raw; c.convMap[k] = raw;
          window.CONFIG.save(); renderConvs(raw);
          out.textContent = '没识别到这个 ID（' + (r.err || '未知原因') + '）。已按原 ID 绑定：宿主认得就能续上，不认得就当新会话。';
        }
      } catch (e) {
        const k = window.CONFIG.epKey(c.apiBase);
        c.dshConv = raw; c.convMap[k] = raw;
        window.CONFIG.save(); renderConvs(raw);
        out.textContent = '识别出错：' + (e && e.message ? e.message : e) + '。已按原 ID 绑定。';
      }
    };
    const dshConvEl = $('#dshConv');
    if (dshConvEl) {
      dshConvEl.addEventListener('change', bindConvId);
      dshConvEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); bindConvId(); } });
    }
    $('#convRefresh').onclick = async () => {
      const bases = baseCands();
      const out = $('#convHint');
      if (!bases.length) { out.textContent = '先在上面填接口地址。'; return; }
      out.textContent = '正在拉对话列表…';
      try {
        let L = { ok: false, arr: [], err: '' };
        for (const b of bases) {
          L = await AI.convList(b, 12000);
          if (L.ok) break;
        }
        if (!L.ok) {
          out.textContent = '这个端点没有会话接口（' + L.err + '）。可以直接在下面填对话 ID，会自动识别。';
          return;
        }
        c.convList = L.arr;
        window.CONFIG.save(); renderConvs(); convListEl.classList.remove('hidden');
        const dshN = c.convList.filter(x => x.source === 'dsh').length;
        const ownN = c.convList.length - dshN;
        if (!c.convList.length) {
          out.textContent = '会话接口通了，但这台设备里还没有对话。开一条新对话后点刷新。';
        } else if (dshN) {
          out.textContent = '宿主里有 ' + dshN + ' 个已有对话' + (ownN ? '（另外 ' + ownN + ' 个是插件自己记的）' : '') + '，选一个就接着那边聊。';
        } else {
          out.textContent = '拉到 ' + c.convList.length + ' 个对话，选一个就能接着聊。';
        }
      } catch (e) {
        out.textContent = '拉列表失败：' + (e && e.message ? e.message : e) + '。可以直接在下面填对话 ID。';
      }
    };

    // 内置浏览器
    const goWeb = () => {
      const q = ($('#webQ').value || '').trim();
      const E = window.XY_ENGINE;
      const url = q ? E.searchUrl(q) : E.get().home;
      Bridge.openBrowser(url);
      if (q) { $('#webQ').value = ''; }
    };
    $('#webGo').onclick = goWeb;
    $('#webOpen').onclick = () => Bridge.openBrowser(window.XY_ENGINE.get().home);
    $('#webQ').addEventListener('keydown', e => { if (e.key === 'Enter') goWeb(); });

    // 改名
    $('#nameInput').value = c.petName;
    $('#nameSave').onclick = () => {
      const n = ($('#nameInput').value || '').trim().slice(0, 8) || '小鱼';
      c.petName = n; window.CONFIG.save(); Pet.setName(n);
      Pet.say('行，以后本鱼就叫' + n + '了。');
    };

    // 大脑：一键接入（DeepSeek 登录 / 手机 DSHA / 电脑 DSH）
    window.__syncAcct = function () {
      const el = $('#acctLine');
      if (!el) return;
      const b = (c.apiBase || '').trim();
      const tag = $('#brainTag');
      const isLocalBrain = (c.preset === 'local') || /:18082(\/|$)/.test(b) || c.apiModel === 'xiaoyu-local';
      if (isLocalBrain) {
        // 明确标注：这是本地模型，跑在本机，不联网
        const acct = (window.LocalModel && LocalModel.t) ? LocalModel.t((LocalModel.isOffline && LocalModel.isOffline()) ? 'acct_b' : 'acct') : '🧠 本地模型（本机运行 · 不联网）';
        const lmn = (window.LocalModel && LocalModel.modelName) ? LocalModel.modelName() : '本地小模型';
        el.textContent = acct + ' · ' + (b || 'http://127.0.0.1:18082/v1') + ' · 模型 ' + (c.apiModel || 'xiaoyu-local') + ' · ' + lmn + ' · llama.cpp';
        if (tag) { tag.textContent = (window.LocalModel && LocalModel.t) ? LocalModel.t('tag', lmn) : ('🧠 当前大脑：本地模型 · ' + lmn + ' · 本机运行，不联网，不用 DSH/DSHA'); tag.classList.remove('hidden'); }
        return;
      }
      if (tag) { tag.textContent = ''; tag.classList.add('hidden'); }
      if (!b) { el.textContent = '还没接大脑，现在只能离线唠嗑'; return; }
      let who = c.acctLabel || '';
      if (!who) {
        if (/api\.deepseek\.com/.test(b)) who = 'DeepSeek 官方';
        else if (/127\.0\.0\.1|localhost/.test(b)) who = '本机（手机 DSHA 或电脑上的服务）';
        else who = '局域网 / 自定义';
      }
      let extra = '';
      if (AI.acct && AI.acct.balance) extra += ' · 余额 ' + AI.acct.balance;
      // 端点通了 ≠ 背后有脑子：插件的上游状态单独标出来，否则用户看到"连上了"却只会被兜底回复
      const pb = AI.lastProbe;
      const norm = u => String(u || '').replace(/\/+$/, '');
      if (pb && pb.kind === 'plugin' && norm(pb.base) === norm(b)) {
        extra += pb.upstream_ok
          ? ' · 上游 ✅ ' + (pb.upstream || '')
          : ' · ⚠️ 这个端点背后没脑子（上游 ' + (pb.upstream || '未配置') + ' 不通）';
      }
      el.textContent = who + ' · ' + b + ' · 模型 ' + (c.apiModel || '未填') + extra;
    };

    function syncFormFromCfg() {
      $('#apiBase').value = c.apiBase || '';
      $('#apiModel').value = c.apiModel || '';
      $('#apiKey').value = c.apiKey || '';
      window.__syncAcct && window.__syncAcct();
    }

    // 接上端点后的统一处理：登记端点、刷新界面、并按"背后有没有脑子"说实话
    const epLabelOf = b => {
      const who = b.kind === 'plugin' ? '小鱼插件' : (b.kind === 'ollama' ? 'Ollama' : 'DSHA / DSH');
      return who + ' · ' + (b.host || '127.0.0.1') + ':' + b.port;
    };
    function afterConnect(best, place) {
      AI.applyEndpoint({
        base: best.base, model: best.model, key: best.token || '',
        preset: best.kind === 'plugin' ? 'dsha' : (best.kind === 'ollama' ? 'ollama' : 'dsh'),
        label: epLabelOf(best), probe: best,
      });
      syncFormFromCfg();
      const out = $('#scanOut');
      if (best.kind === 'plugin') {
        const line = best.upstream_ok
          ? '✅ 插件背后接的是 ' + (best.upstream || '上游') + (best.upstream_model ? '（模型 ' + best.upstream_model + '）' : '')
          : '⚠️ 端点通了，但插件背后没接上游（' + (best.upstream || '未配置') + '）：说话只会得到兜底回复，先改插件的 upstream_base。';
        if (out) out.textContent += '\n' + line;
        Pet.say(best.upstream_ok ? '接上' + place + '的脑子了。' : '端点通了，但插件背后没接脑子。');
        return;
      }
      Pet.say('接上' + place + '的脑子了。');
    }

    function showScan(text) {
      $('#scanBox').classList.remove('hidden');
      $('#scanOut').textContent = text;
    }

    /* 配对码：电脑端插件开隧道后把地址挂在一个短码上，这边输码查地址 */
    const pairGoBtn = $('#pairGo');
    if (pairGoBtn) {
      const doPair = async () => {
        const code = ($('#pairCode').value || '').trim().toUpperCase();
        if (code.length !== 6) { $('#pairOut').textContent = '配对码是 6 位，看看电脑上显示的那串。'; return; }
        $('#pairOut').textContent = '正在找这个码…';
        const r = await AI.pairByCode(code, m => { $('#pairOut').textContent = m; });
        if (!r.ok) { $('#pairOut').textContent = r.msg || '没找到。确认电脑上的插件开着、码没过期。'; return; }
        c.pairCode = code;
        syncFormFromCfg();
        $('#pairOut').textContent = '✅ 连上了：' + r.base;
        Pet.say('连上了，在外面也能找到家里的脑子。');
      };
      pairGoBtn.onclick = doPair;
      $('#pairCode').onkeydown = e => { if (e.key === 'Enter') doPair(); };
    }

    $$('#connPills .pill').forEach(p => p.onclick = async () => {
      const kind = p.dataset.conn;
      $$('#connPills .pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
      const lb = $('#localBox');
      if (lb) lb.classList.toggle('hidden', kind !== 'local');

      if (kind === 'local') {
        $('#dsBox').classList.add('hidden');
        $('#pairBox').classList.add('hidden');
        $('#scanBox').classList.add('hidden');
        if (window.LocalModel) LocalModel.refresh();
        return;
      }

      if (kind === 'pair') {
        $('#dsBox').classList.add('hidden');
        $('#scanBox').classList.add('hidden');
        $('#pairBox').classList.remove('hidden');
        const inp = $('#pairCode');
        inp.value = c.pairCode || '';
        inp.focus();
        return;
      }

      if (kind === 'deepseek') {
        $('#dsBox').classList.remove('hidden');
        $('#pairBox').classList.add('hidden');
        $('#scanBox').classList.add('hidden');
        if (c.apiKey && /sk-/.test(c.apiKey)) $('#dsKey').value = c.apiKey;
        $('#dsKey').focus();
        return;
      }
      $('#dsBox').classList.add('hidden');

      if (kind === 'phone') {
        showScan('正在找手机上的 DSHA（先看本机，再看同网段）…');
        let head = '';
        let r = await AI.scanLocal(lines => { $('#scanOut').textContent = head + lines.join('\n'); });
        if (!r.ok) {
          head = '本机没发现 DSHA，接着扫同网段里的手机…\n';
          r = await AI.scanLan(lines => { $('#scanOut').textContent = head + lines.join('\n'); });
        }
        if (r.ok) afterConnect(r.best, '手机上');
        return;
      }

      if (kind === 'pc') {
        $('#pairBox').classList.add('hidden');
        showScan('正在扫同一个 Wi-Fi 里的电脑 DSH…（十几秒）');
        let head = '';
        let r = await AI.scanLan(lines => { $('#scanOut').textContent = head + lines.join('\n'); });
        if (!r.ok) {
          head = '同网段没扫到，再看看本机有没有 DSH…\n';
          r = await AI.scanLocal(lines => { $('#scanOut').textContent = head + lines.join('\n'); });
        }
        if (r.ok) afterConnect(r.best, '电脑上');
        return;
      }

      if (kind === 'auto') {
        showScan('先看手机，再看电脑…');
        const r = await AI.autoConnect(lines => { $('#scanOut').textContent = lines.join('\n'); });
        if (r.ok) { syncFormFromCfg(); Pet.say('脑子通了，本鱼在。'); }
        return;
      }
    });

    // ---------- 接入端点表：每个端点各绑一个对话（手机 DSHA 也能绑） ----------
    const epPop = $('#epPop');
    const esc = v => String(v == null ? '' : v).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
    const shortConv = v => (String(v || '').length > 16 ? String(v).slice(0, 16) + '…' : String(v || ''));

    function epAll() { if (!Array.isArray(c.endpoints)) c.endpoints = []; return c.endpoints; }
    function epConvOf(key) { return (c.convMap && c.convMap[key]) || ''; }

    function epSetConv(key, cid) {
      c.convMap = c.convMap || {};
      if (cid) c.convMap[key] = cid; else delete c.convMap[key];
      const ep = epAll().find(e => e.key === key);
      if (ep) ep.conv = cid || '';
      if (window.CONFIG.epKey(c.apiBase) === key) {
        c.dshConv = cid || '';
        const f = $('#dshConv'); if (f) f.value = c.dshConv;
      }
      window.CONFIG.save();
    }

    function kindName(k) {
      return ({ deepseek: 'DeepSeek', dsha: '手机/本机', dsh: '电脑 DSH', ollama: 'Ollama', custom: '自定义' })[k] || '自定义';
    }

    function renderEps() {
      const box = $('#epList');
      if (!box) return;
      const list = epAll();
      if (!list.length) {
        box.innerHTML = '<div class="epEmpty">还没有端点。点上面的「识别手机 DSHA」或「识别电脑 DSH」，也可以下面手动加一个。</div>';
        return;
      }
      const curKey = window.CONFIG.epKey(c.apiBase);
      box.innerHTML = list.map(ep => {
        const isCur = ep.key === curKey;
        const conv = epConvOf(ep.key) || '';
        return '<div class="ep' + (isCur ? ' cur' : '') + '" data-key="' + esc(ep.key) + '">'
          + '<div class="epTop">'
          + '<span class="epName">' + esc(ep.label || ep.base) + '</span>'
          + '<span class="epTag">' + kindName(ep.kind) + '</span>'
          + (isCur ? '<span class="epTag">当前</span>' : '')
          + '</div>'
          + '<div class="epBase">' + esc(ep.base) + ' · ' + esc(ep.model || '模型未填') + '</div>'
          + '<div class="epRow">'
          + '<button class="btn ghost epConvBtn" data-act="conv">对话：' + (conv ? esc(shortConv(conv)) : '不绑定') + '</button>'
          + '<button class="btn' + (isCur ? ' ghost' : '') + '" data-act="use">' + (isCur ? '正在用' : '用这个') + '</button>'
          + '<button class="btn ghost" data-act="del">×</button>'
          + '</div></div>';
      }).join('');

      box.querySelectorAll('.ep').forEach(row => {
        const key = row.dataset.key;
        const ep = epAll().find(e => e.key === key);
        if (!ep) return;
        row.querySelector('[data-act="conv"]').onclick = e => { e.stopPropagation(); openEpConv(ep, e.currentTarget); };
        row.querySelector('[data-act="use"]').onclick = () => useEp(ep);
        row.querySelector('[data-act="del"]').onclick = () => {
          c.endpoints = epAll().filter(x => x.key !== key);
          if (c.convMap) delete c.convMap[key];
          window.CONFIG.save(); renderEps();
        };
      });
    }
    window.__renderEps = renderEps;

    function closeEpPop() { epPop.classList.add('hidden'); }

    async function fetchConvs(ep) {
      const r = await AI.convList(String(ep.base || '').replace(/\/+$/, ''), 10000);
      if (!r.ok) throw new Error(r.err || '没有会话接口');
      return r.arr;
    }

    async function openEpConv(ep, anchor) {
      const r = anchor.getBoundingClientRect();
      // 弹层最多占 62% 屏高，且整块不越出屏幕下沿（不然底部点不到、只能靠刷新退出）
      const maxH = Math.min(Math.round(window.innerHeight * 0.62), 440);
      const top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - maxH - 12));
      epPop.style.maxHeight = maxH + 'px';
      epPop.style.left = Math.max(8, Math.min(window.innerWidth - 250, r.left)) + 'px';
      epPop.style.top = top + 'px';
      epPop.classList.remove('hidden');
      epPop.innerHTML = '<div class="popHead"><b>选对话</b><button class="popX" id="epPopX">收起 ×</button></div>'
        + '<div class="item empty">正在拉 ' + esc(ep.base) + ' 的对话…</div>';
      // 拉列表期间也要能收起，否则网络卡住时弹层和一整屏都关不掉
      const xEarly = $('#epPopX');
      if (xEarly) xEarly.onclick = () => closeEpPop();

      let arr = [];
      try { arr = await fetchConvs(ep); } catch (e) { arr = null; }
      const cur = epConvOf(ep.key);
      const rawN = arr ? arr.length : 0;
      if (arr) arr = cleanConvs(arr);
      const dropN = rawN - (arr ? arr.length : 0);
      let html = '<div class="popHead"><b>选对话</b>'
        + (dropN > 0 ? '<span class="popTip">已折叠 ' + dropN + ' 条探活残留</span>' : '')
        + '<button class="popX" id="epPopX">收起 ×</button></div>'
        + '<div class="item' + (cur ? '' : ' on') + '" data-id="">不绑定 · 每次新开</div>';
      if (arr === null) {
        html += '<div class="item empty">这个端点没有会话接口（官方接口就没有这一项）。下面手填 ID，会自动识别。</div>';
      } else if (!arr.length) {
        html += '<div class="item empty">列表是空的。下面手填 ID，或者不绑。</div>';
      } else {
        arr.forEach(x => {
          const tag = x.source === 'dsh' ? '<i class="src dsh">DSH</i>' : (x.source === 'plugin' ? '<i class="src own">插件</i>' : '');
          html += '<div class="item' + (x.id === cur ? ' on' : '') + '" data-id="' + esc(x.id) + '">'
            + tag + esc(x.title || x.id) + '</div>';
        });
      }
      html += '<div class="popRow"><input id="epPopInput" placeholder="手填对话 / session ID" value="' + esc(cur) + '">'
        + '<button class="btn" id="epPopOk">绑</button></div>';
      epPop.innerHTML = html;

      const xBtn = $('#epPopX');
      if (xBtn) xBtn.onclick = () => closeEpPop();
      epPop.onclick = e => { if (e.target === epPop) closeEpPop(); };
      epPop.querySelectorAll('.item[data-id]').forEach(it => {
        it.onclick = () => {
          epSetConv(ep.key, it.dataset.id || '');
          closeEpPop(); renderEps();
          Pet.say(it.dataset.id ? '这个端点接着「' + shortConv(it.textContent) + '」聊。' : '这个端点每次新开。');
        };
      });
      const bindBtn = $('#epPopOk');
      bindBtn.onclick = async () => {
        const raw = ($('#epPopInput').value || '').trim();
        if (!raw) { epSetConv(ep.key, ''); closeEpPop(); renderEps(); return; }
        bindBtn.textContent = '识别…'; bindBtn.disabled = true;
        try {
          const r = await AI.resolveConv(String(ep.base || '').replace(/\/+$/, ''), raw);
          if (r.ok) {
            epSetConv(ep.key, r.id);
            Pet.say('识别到「' + String(r.title || r.id).slice(0, 12) + '」，这个端点接着它聊。');
          } else {
            epSetConv(ep.key, raw);
            Pet.say('没识别到，先按原 ID 绑上。');
          }
        } catch (e) {
          epSetConv(ep.key, raw);
          Pet.say('识别失败，先按原 ID 绑上。');
        }
        closeEpPop(); renderEps();
      };
      const inp = $('#epPopInput');
      if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); bindBtn.click(); } });
    }

    async function useEp(ep) {
      AI.applyEndpoint({
        base: ep.base, model: ep.model || c.apiModel || 'deepseek-chat',
        key: ep.kind === 'deepseek' ? (c.dsKey || '') : '',
        preset: ep.kind || 'custom', label: ep.label || ep.base
      });
      $('#apiBase').value = c.apiBase || '';
      $('#apiModel').value = c.apiModel || '';
      $('#apiKey').value = c.apiKey || '';
      window.__syncAcct && window.__syncAcct();
      renderEps();
      Pet.say('切到 ' + (ep.label || ep.base) + ' 了。');
      const r = await AI.chat('在吗？一句话回我', { forceLLM: true, noStore: true });
      if (r && r.error) showScan('⚠️ 切过去了，但连不上：' + AI.lastErr);
    }

    $('#epAdd').onclick = () => {
      let v = ($('#epAddInput').value || '').trim();
      if (!v) return;
      if (!/^https?:\/\//i.test(v)) v = 'http://' + v;
      if (!/\/v1$/i.test(v)) v = String(v).replace(/\/+$/, '') + '/v1';
      const key = window.CONFIG.epKey(v);
      if (!epAll().find(e => e.key === key)) {
        epAll().unshift({ key, label: '手动 · ' + key, base: v, model: c.apiModel || '', kind: 'custom', conv: '' });
        window.CONFIG.save();
      }
      $('#epAddInput').value = '';
      renderEps();
      Pet.say('加进去了，点「用这个」才切过去。');
    };

    $('#dsAccountLogin').onclick = async () => {
      const btn = $('#dsAccountLogin');
      btn.disabled = true; btn.textContent = '登录窗口开着…';
      showScan('已打开 DeepSeek 登录页。用你的账号登录，登录后停在 API keys 页面，小鱼会把 Key 带回来。');
      const w = await Bridge.dsLoginWindow();
      btn.disabled = false; btn.textContent = '打开登录窗口';
      if (!w.ok || !w.key) {
        showScan((w && w.msg ? ('⚠️ ' + w.msg) : '⚠️ 没拿到 Key。') + '\n在网页上点 Key 右边的「复制」，回到这里点「粘贴」也行。');
        return;
      }
      $('#dsKey').value = w.key;
      showScan('拿到 Key 了，正在验证…');
      const r = await AI.dsLogin(w.key);
      showScan(r.ok ? ('✅ 账号登录成功 · ' + r.msg) : ('❌ ' + r.msg));
      if (r.ok) {
        $('#apiBase').value = window.CFG.apiBase;
        $('#apiModel').value = window.CFG.apiModel;
        $('#apiKey').value = window.CFG.apiKey;
        window.__syncAcct && window.__syncAcct();
        Pet.say('登上了，本鱼用你账号。');
      }
    };

    $('#dsPaste').onclick = () => {
      const t = (Bridge.clipboardRead() || '').trim();
      if (/^sk-/.test(t)) { $('#dsKey').value = t; $('#scanBox').classList.add('hidden'); }
      else Pet.say('剪贴板里没有 sk- 开头的 Key。');
    };
    $('#dsOpen').onclick = () => Bridge.openBrowser('https://platform.deepseek.com/api_keys');
    $('#dsLoginBtn').onclick = async () => {
      const btn = $('#dsLoginBtn');
      btn.disabled = true; btn.textContent = '验证中…';
      showScan('正在向 api.deepseek.com 验证 Key…');
      const r = await AI.dsLogin($('#dsKey').value);
      btn.disabled = false; btn.textContent = '登录并验证';
      showScan(r.ok ? ('✅ ' + r.msg + '\n已切到 DeepSeek 官方（' + (window.CFG.apiBase) + '，模型 ' + window.CFG.apiModel + '）')
                    : ('❌ ' + r.msg));
      if (r.ok) {
        $('#apiKey').value = window.CFG.apiKey;
        $('#apiBase').value = window.CFG.apiBase;
        $('#apiModel').value = window.CFG.apiModel;
        window.__syncAcct && window.__syncAcct();
        Pet.say(r.available ? '登上了，本鱼用你账号。' : 'Key 是对的，但账户没钱了。');
      }
    };

    // 大脑
    $$('#presetPills .pill').forEach(p => p.onclick = () => {
      $$('#presetPills .pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
      const ps = window.CONFIG.PRESETS[p.dataset.preset];
      if (ps) {
        $('#apiBase').value = ps.base;
        $('#apiModel').value = ps.model;
        if (p.dataset.preset === 'dsh' || p.dataset.preset === 'dsha' || p.dataset.preset === 'ollama' || p.dataset.preset === 'local') $('#apiKey').value = '';
        c.apiOkUrl = '';
      }
      c.preset = p.dataset.preset;
      if (p.dataset.preset === 'local') {
        const lb = $('#localBox');
        if (lb) { lb.classList.remove('hidden'); lb.scrollIntoView && lb.scrollIntoView({ block: 'nearest' }); }
        if (window.LocalModel) LocalModel.refresh();
      }
    });
    $('#aiSave').onclick = () => {
      c.apiBase = $('#apiBase').value.trim();
      c.apiModel = $('#apiModel').value.trim();
      c.apiKey = $('#apiKey').value.trim();
      c.dshConv = $('#dshConv').value.trim();
      c.persona = $('#personaInput').value;
      window.CONFIG.save();
      $('#aiTestOut').textContent = '已保存。';
      window.__syncAcct && window.__syncAcct();
    };
    $('#aiTest').onclick = async () => {
      const out = $('#aiTestOut');
      c.apiBase = $('#apiBase').value.trim() || c.apiBase;
      c.apiModel = $('#apiModel').value.trim() || c.apiModel;
      c.apiKey = $('#apiKey').value.trim();   // 留空就是不带 Key，本地 DSH/DSHA 一般不需要
      c.apiOkUrl = '';
      window.CONFIG.save();
      out.textContent = '测试中…（几条路径同时试，最多 8 秒）';
      const lines = await AI.probe(partial => { out.textContent = partial.join('\n'); });
      const r = await AI.chat('在吗？一句话回我', { forceLLM: true, noStore: true });
      out.textContent = lines.join('\n') + '\n' + (r.error ? ('❌ ' + AI.lastErr) : ('✅ 它说：' + r.text));
    };

    $('#aiFind').onclick = async () => {
      const out = $('#aiTestOut');
      out.textContent = '正在扫本机端口…';
      const r = await AI.discover(lines => { out.textContent = lines.join('\n'); });
      $('#apiBase').value = c.apiBase || '';
      $('#apiModel').value = c.apiModel || '';
      $('#apiKey').value = c.apiKey || '';
      out.textContent = r.lines.join('\n') + (r.ok ? '\n（已自动填好并保存，直接说话就行）' : '');
      if (r.ok) { await AI.chat('在吗？一句话回我', { forceLLM: true, noStore: true }); Pet.say('脑子通了，本鱼在。'); }
    };

    // 本地小模型：下载并启用 / 停止
    const llmGoBtn = $('#llmGo');
    if (llmGoBtn) {
      llmGoBtn.onclick = async () => {
        if (!window.LocalModel) return;
        const out = $('#aiTestOut');
        llmGoBtn.disabled = true;
        const r = await LocalModel.enable(LocalModel.tierId());
        if (!r || !r.ok) {
          Pet.say(LocalModel.t ? LocalModel.t('say_fail') : '本地模型没启动成功，看看大脑页写的出错原因。');
          window.__syncAcct && window.__syncAcct();
          return;
        }
        syncFormFromCfg();
        c.preset = 'local';
        window.CONFIG.save();
        window.__syncAcct && window.__syncAcct();
        try { window.__renderEps && window.__renderEps(); } catch (e) {}
        if (out) out.textContent = '正在测试本地小模型…';
        const lines = await AI.probe(partial => { if (out) out.textContent = partial.join('\n'); });
        const cr = await AI.chat('在吗？一句话回我', { forceLLM: true, noStore: true });
        if (out) out.textContent = lines.join('\n') + '\n' + (cr.error ? ('❌ ' + AI.lastErr) : ('✅ 它说：' + cr.text));
        Pet.say(cr.error ? '本地模型起来了但说话没通，再看看。' : (LocalModel.t ? LocalModel.t('say_on', LocalModel.modelName()) : '本地小模型装好了，现在不联网也能聊。'));
      };
    }
    // 本地小模型两档切换：极速 Qwen3-0.6B / 好一点 Qwen3-1.7B（正在跑时点另一档直接下载并切换）
    document.querySelectorAll('#llmTiers .pill').forEach(p => p.onclick = async () => {
      if (!window.LocalModel) return;
      const id = p.dataset.tier;
      const wasRunning = !!(LocalModel._last && LocalModel._last.running);
      window.CFG.localTier = id; window.CONFIG.save();
      LocalModel._syncTierPills();
      if (wasRunning && (LocalModel._last.tier || '') !== id) {
        const r = await LocalModel.enable(id);
        if (r && r.ok) { window.__syncAcct && window.__syncAcct(); Pet.say(LocalModel.t('say_on', LocalModel.modelName())); }
      } else {
        await LocalModel.refresh();
      }
    });
    const llmStopBtn = $('#llmStop');
    if (llmStopBtn) {
      llmStopBtn.onclick = async () => {
        if (window.LocalModel) await LocalModel.stop();
        Pet.say('本地小模型停下了。');
      };
    }

    /* 说话的音色：本鱼原声（预录片段先开口，正文仍由引擎念）。
     * 片段是项目自带录音的截取，只做「原声开场」，不做任意文本的音色克隆。 */
    const CLIPS = 6;
    let clipVoiceAt = 0;
    let speakClipEl = null;
    function playClipOnce(limitMs = 1250) {
      return new Promise((res) => {
        let fin = false;
        const done = () => {
          if (fin) return;
          fin = true;
          try { if (speakClipEl) speakClipEl.pause(); } catch (e) {}
          speakClipEl = null;
          res();
        };
        try {
          const n = 1 + Math.floor(Math.random() * CLIPS);
          speakClipEl = new Audio('assets/voice/clips/clip' + n + '.mp3');
          speakClipEl.volume = 0.95;
          speakClipEl.onended = done;
          speakClipEl.play().catch(done);
          setTimeout(done, limitMs);
        } catch (e) { done(); }
      });
    }
    // 统一朗读出口：直播念评论、回复朗读、试听都走这里
    async function speakOut(text, rate) {
      const cfg = window.CFG || c;
      if (cfg && cfg.ttsEngine === 'clip' && Date.now() - clipVoiceAt > 6000) {
        clipVoiceAt = Date.now();
        await playClipOnce();
      }
      return Bridge.tts(text, rate);
    }
    window.xySpeak = speakOut;

    // 说话的声音：内置离线引擎（Windows）/ 系统语音
    const ttsSel = $('#ttsEngine');
    const NB = Bridge._nb;
    const hasBuiltinTts = !!(NB && NB.ttsInfo);
    if (ttsSel) {
      // 本机没有内置离线引擎（安卓就是这样）时，别让人选了再悄悄回退系统语音
      const pOpt = ttsSel.querySelector('option[value="piper"]');
      if (pOpt && !hasBuiltinTts) {
        pOpt.disabled = true;
        pOpt.textContent = '只用内置离线语音（本机没有内置引擎，不可选）';
      }
      if (!hasBuiltinTts && c.ttsEngine === 'piper') { c.ttsEngine = 'auto'; window.CONFIG.save(); }
      ttsSel.value = c.ttsEngine || 'auto';
      ttsSel.onchange = () => { c.ttsEngine = ttsSel.value; window.CONFIG.save(); refreshTtsState(); };
    }
    async function refreshTtsState() {
      const el = $('#ttsState'); if (!el) return;
      if (c.ttsEngine === 'clip') {
        el.textContent = '音色：本鱼原声。每句先用一段原声开个头，正文由' + ((NB && NB.ttsInfo) ? '内置引擎' : '系统语音') + '念；原声是预录片段，不能把任意文字逐字复刻成这条声线。';
        return;
      }
      if (!NB || !NB.ttsInfo) {
        el.textContent = (Bridge.platform === 'android')
          ? '这台设备用系统自带语音（安卓 TTS，离线不联网）：系统里装了中文语音包就能说；想更好听可在系统设置里下载离线中文语音。'
          : '这台设备用系统语音（安卓系统 TTS / 浏览器语音）。';
        return;
      }
      try {
        const r = await NB.ttsInfo();
        el.textContent = (r && r.ok)
          ? '内置离线语音已就绪：' + r.model + '，不依赖系统中文语音包。'
          : '内置语音不可用（' + ((r && r.lastError) || '安装目录里缺 tts 文件') + '），会自动回退系统语音。';
      } catch (e) { el.textContent = '内置语音检测失败，会自动回退系统语音。'; }
    }
    refreshTtsState();
    if ($('#ttsTest')) $('#ttsTest').onclick = () => speakOut('本鱼在，听见没？今天也陪你打游戏。', c.ttsRate || 1);
    if ($('#ttsStopBtn')) $('#ttsStopBtn').onclick = () => Bridge.ttsStop();

    // 语音素材：本鱼的本音，只做原声播放，不参与合成、不做音色克隆
    let clipAudio = null;
    if ($('#clipPlay')) $('#clipPlay').onclick = () => {
      try {
        if (clipAudio) { clipAudio.pause(); clipAudio = null; }
        clipAudio = new Audio('assets/voice/dafayu.mp3');
        clipAudio.volume = 0.9;
        clipAudio.onended = () => { clipAudio = null; };
        clipAudio.play().catch(() => Pet.say('这段音频没放出来，安装包可能不完整。'));
        Pet.say('♪ 本鱼来一段', 2500);
      } catch (e) {}
    };
    if ($('#clipStop')) $('#clipStop').onclick = () => { try { if (clipAudio) { clipAudio.pause(); clipAudio = null; } } catch (e) {} };
    if ($('#clipAsVoice')) $('#clipAsVoice').onclick = () => {
      c.ttsEngine = 'clip';
      if (ttsSel) ttsSel.value = 'clip';
      window.CONFIG.save();
      refreshTtsState();
      Pet.say('音色换成本鱼原声了', 2600);
    };

    // 耳朵/嘴巴
    $('#asrProvider').onchange = () => { c.asrProvider = $('#asrProvider').value; window.CONFIG.save(); };
    $('#voiceSave').onclick = () => {
      c.asrBase = $('#asrBase').value.trim();
      c.asrModel = $('#asrModel').value.trim() || 'whisper-1';
      c.asrKey = $('#asrKey').value.trim();
      c.asrProvider = $('#asrProvider').value;
      window.CONFIG.save();
      Voice.stop(); if (c.autoListen && !isOverlay) startVoice();
      $('#micOut').textContent = '已保存，耳朵按新设置重启。';
    };
    const sens = $('#sens');
    sens.value = c.sens; $('#sensVal').textContent = c.sens.toFixed(1);
    sens.oninput = () => { c.sens = +sens.value; $('#sensVal').textContent = c.sens.toFixed(1); window.CONFIG.save(); };
    $('#micTest').onclick = async () => {
      $('#micOut').textContent = '说话试试，3 秒…';
      const r = await Voice.start(txt => { $('#micOut').textContent = '听到：' + txt; });
      if (!r.ok) $('#micOut').textContent = r.msg;
      setTimeout(() => { Voice.stop(); if (c.autoListen && !isOverlay) startVoice(); }, 3000);
    };

    // 直播
    $('#liveSource').onchange = () => { c.liveSource = $('#liveSource').value; window.CONFIG.save(); };
    $('#livePort').oninput = () => { c.livePort = $('#livePort').value.trim(); window.CONFIG.save(); };
    $('#liveSave').onclick = () => { window.CONFIG.save(); Live.stop(); if (c.liveOn) Live.start(); Pet.sayQuiet('直播设置已保存。'); };
    $('#liveSend').onclick = () => {
      const v = $('#liveManual').value; $('#liveManual').value = '';
      if (v) { if (!c.liveOn) { Pet.sayQuiet('先打开直播模式开关。'); } Live.manual(v, '观众'); }
    };

    const QQ_GROUP = '477256988';
    $('#qqJoin').onclick = () => {
      Bridge.openQQGroup(QQ_GROUP);
      Pet.sayQuiet('跳到 QQ 群卡片了，点「加入」就成。');
    };
    $('#qqCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(QQ_GROUP); } catch (e) {
        try { Bridge._ab && Bridge._ab.copyText && Bridge._ab.copyText(QQ_GROUP); } catch (e2) {}
      }
      Pet.sayQuiet('群号 477256988 复制好了，去 QQ 搜。');
    };

    $('#resetAll').onclick = () => { window.CONFIG.reset(); location.reload(); };

    if (Bridge.platform === 'android' && $('#androidBox')) {
      $('#androidBox').style.display = '';
      const swOD = $('#swOnlyDesktop');
      if (swOD && Bridge.setOnlyDesktop) {
        swOD.classList.toggle('on', c.onlyDesktop !== false);
        swOD.onclick = () => {
          const on = !swOD.classList.contains('on');
          swOD.classList.toggle('on', on);
          Bridge.setOnlyDesktop(on);
          Pet.sayQuiet(on ? '行，别的 App 里我先收起，回桌面再见。' : '那我一直贴在你屏幕上。');
        };
      }
      const sw = $('#swOverlay');
      const swT = $('#swThrough');
      if (swT) {
        swT.classList.toggle('on', !!c.touchThrough);
        swT.onclick = () => {
          c.touchThrough = !c.touchThrough;
          swT.classList.toggle('on', c.touchThrough);
          window.CONFIG.save();
          Bridge.setTouchThrough(c.touchThrough);
          Pet.sayQuiet(c.touchThrough ? '点穿开了，随便点，本鱼不挡。' : '又能捏本鱼了。');
        };
      }
      const ab = Bridge._ab;
      sw.onclick = () => {
        try {
          const on = sw.classList.contains('on');
          if (!on) {
            if (ab.canOverlay && !ab.canOverlay()) {
              Pet.sayQuiet('先去系统设置里给「显示在其他应用上层」权限。');
              try { ab.openPanel(); } catch (e) {}
              return;
            }
            ab.startOverlay();
            sw.classList.add('on');
            Pet.say('本鱼下桌面了，去别的App也能看见我。');
          } else {
            ab.stopOverlay();          // 真的停掉服务、移除窗口，不是只藏起来
            sw.classList.remove('on');
            Pet.say('收回桌面了，只在这儿陪你。');
          }
        } catch (e) {}
      };
    }
  }

  /* ---------------- 横竖屏 / 设备倾斜（不用服务器） ---------------- */
  function applyOrientation(nativeDir) {
    const w = window.innerWidth, h = window.innerHeight;
    let land;
    if (isOverlay && (nativeDir === 'landscape' || nativeDir === 'portrait')) land = nativeDir === 'landscape';
    else land = w > h * 1.12;                 // 轻微偏宽也算横屏，避免来回跳
    document.body.classList.toggle('landscape', land);
    document.body.classList.toggle('portrait', !land);
    if (isOverlay) {
      // 悬浮窗整页跟着设备横过来：旋转角取系统方向角（90/270），拿不到时退回 90°
      let ang = 90;
      try {
        if (screen.orientation && typeof screen.orientation.angle === 'number') ang = screen.orientation.angle;
        else if (typeof window.orientation === 'number') ang = window.orientation;
      } catch (e) {}
      if (ang !== 90 && ang !== 270) ang = 90;
      document.documentElement.style.setProperty('--overlay-rot', ang + 'deg');
    }
    // 悬浮窗/窗口大小跟着方向走
    const px = c.petSize || 220;
    if (Bridge.setWindowSize && Bridge.platform !== 'android') {
      try {
        if (land) Bridge.setWindowSize(Math.round(px * 1.55), Math.round(px * 0.92));
        else Bridge.setWindowSize(Math.max(320, Math.round(px * 1.55)), Math.round(px + 170));
      } catch (e) {}
    }
    try { if (Bridge._ab && Bridge._ab.getOrientation) Bridge._ab.getOrientation(); } catch (e) {}
  }

  function setupOrientation() {
    applyOrientation();
    window.addEventListener('resize', applyOrientation);
    window.addEventListener('orientationchange', () => setTimeout(applyOrientation, 260));
    if (screen.orientation && screen.orientation.addEventListener) {
      screen.orientation.addEventListener('change', () => setTimeout(applyOrientation, 260));
    }
    if (Bridge.on) Bridge.on('orientation', dir => {
      applyOrientation(dir);
      if (isOverlay) { setTimeout(() => applyOrientation(dir), 150); setTimeout(() => applyOrientation(dir), 400); }
    });

    // 设备倾斜：只给角色一点歪头，节流 120ms，省电模式不做
    if (isAndroid && window.DeviceOrientationEvent) {
      let last = 0;
      window.addEventListener('deviceorientation', e => {
        if (Date.now() - last < 120) return;
        last = Date.now();
        const wrap = document.getElementById('petWrap');
        if (!wrap || c.perf) return;
        const g = Number(e.gamma || 0);           // 左右倾斜 -90..90
        const tilt = Math.max(-8, Math.min(8, g * 0.35));
        wrap.style.setProperty('--tilt', tilt.toFixed(1) + 'deg');
        wrap.classList.toggle('tilted', Math.abs(tilt) > 1.2);
      }, { passive: true });
    }
  }

  /* ---------------- 空闲冻结：没人管的时候一帧都不画 ---------------- */
  const Still = {
    t: null, testing: false, ms: 8000,
    arm() {
      if (!Pet || !Pet.pauseAll) return;
      clearTimeout(this.t);
      if (Pet.paused && !this.testing) Pet.resumeAll();
      this.t = setTimeout(() => {
        if (this.testing) return;
        const s = Pet.state;
        if (s === 'idle' || s === 'sleep') Pet.pauseAll();
      }, this.ms);
    },
    test(seconds) {
      this.testing = true;
      Pet.sayQuiet('好，我静止 ' + seconds + ' 秒，你现在滑一滑别的 App 看看还卡不卡。');
      setTimeout(() => Pet.pauseAll(), 1200);
      setTimeout(() => { this.testing = false; Pet.resumeAll(); Pet.sayQuiet('恢复动画了。'); }, 1200 + seconds * 1000);
    }
  };
  window.__stillArm = () => Still.arm();
  ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(ev =>
    document.addEventListener(ev, () => Still.arm(), { passive: true }));
  setTimeout(() => { try { Still.arm(); } catch (e) {} }, 400);

  /* ---------------- Agent 无障碍权限 ---------------- */
  function refreshAccess() {
    const box = $('#accBox');
    if (!box) return;
    if (!Bridge.canAccess()) { box.style.display = 'none'; return; }
    box.style.display = '';
    const on = Bridge.hasAccess();
    const st = $('#accState');
    st.textContent = on ? '已开启' : (window.__accWasOn ? '被系统关掉了' : '未开启');
    st.classList.toggle('ok', on);
    if (on) window.__accWasOn = true;
    if (on) window.__accNeedNow = false;
    // 2.8.8：不再每次进 App 就挂一条横幅；只有 Agent 真的要动手（点屏/导航）而没权限时才弹
    const need = !on && !!window.__accNeedNow;
    const tip = $('#accTip');
    if (tip) {
      const dismissed = sessionStorage.getItem('accTipX') === '1';
      tip.classList.toggle('show', need && !dismissed);
      syncDepth();
      if (need && window.__accWasOn) {
        const l = tip.querySelector('span');
        if (l) l.innerHTML = '无障碍权限被系统关掉了，<b>点我重开</b>，不然小鱼动不了手';
      }
    }
  }
  window.__accTipNeed = () => { window.__accNeedNow = true; refreshAccess(); };
  function setupAccessUi() {
    refreshAccess();
    const go = () => {
      if (!Bridge.openAccessSettings()) { Pet.sayQuiet('这版包还没带无障碍，装 1.6.0 的新包就能开。'); return; }
      Pet.sayQuiet('在系统设置里找到「小鱼陪你打游戏」打开就行，回来我说一声。');
    };
    if ($('#accOpen')) $('#accOpen').onclick = go;
    if ($('#accTipGo')) $('#accTipGo').onclick = go;
    if ($('#accTipX')) $('#accTipX').onclick = () => { sessionStorage.setItem('accTipX', '1'); $('#accTip').classList.remove('show'); };
    // 从系统设置切回来时刷新状态
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAccess(); });
    setInterval(refreshAccess, 5000);
    if ($('#still30')) $('#still30').onclick = () => Still.test(30);
  }

  /* 按压反馈：安卓 WebView 的 :active 偏弱，触摸时给可按压元素补 .pressed 类，松手/取消时移除 */
  function bindPressFeedback() {
    const SEL = '.btn, .pill, #bar button, .sw, .tabs button, .menu-pill, .comboBtn, .ep .btn';
    const release = () => document.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed'));
    document.addEventListener('touchstart', e => {
      const el = e.target && e.target.closest && e.target.closest(SEL);
      if (el) el.classList.add('pressed');
    }, { passive: true });
    ['touchend', 'touchcancel', 'pointerup'].forEach(ev => document.addEventListener(ev, release, { passive: true }));
  }

  function fillForm() {
    $('#apiBase').value = c.apiBase || '';
    $('#apiModel').value = c.apiModel || '';
    $('#apiKey').value = c.apiKey || '';
    $('#dshConv').value = c.dshConv || '';
    $('#personaInput').value = c.persona || '';
    $('#asrBase').value = c.asrBase || '';
    $('#asrModel').value = c.asrModel || '';
    $('#asrKey').value = c.asrKey || '';
    $('#asrProvider').value = c.asrProvider || 'auto';
    $('#liveSource').value = c.liveSource || 'clipboard';
    $('#livePort').value = c.livePort || '47653';
    if (c.preset) {
      const p = document.querySelector('#presetPills .pill[data-preset="' + c.preset + '"]');
      if (p) p.classList.add('on');
    }
    try { window.__syncAcct && window.__syncAcct(); } catch (e) {}
    try { window.__renderEps && window.__renderEps(); } catch (e) {}
    try {
      if (window.LocalModel) {
        if (LocalModel.isLocalCfg()) {
          const lb = $('#localBox');
          if (lb) lb.classList.remove('hidden');
          // 上次用的就是本地小模型：静默把本机引擎拉起来（模型已下好，不联网也能起）
          LocalModel.refresh().then(st0 => {
            if (st0 && st0.running) { LocalModel.apply(); return; }
            LocalModel.autoStart().then(st => {
              if (st && st.ok) { syncFormFromCfg(); try { window.__renderEps && window.__renderEps(); } catch (e) {} }
            });
          });
        } else {
          LocalModel.refresh();
        }
      }
    } catch (e) {}
  }

  /* ---------------- 返回键：先退 UI 层级，再退页面，最后才退应用 ---------------- */
  function uiDepthNow() {
    let d = 0;
    try {
      if (!panel.classList.contains('hidden')) d++;
      const tip = $('#accTip');
      if (tip && tip.classList.contains('show')) d++;
      if (document.querySelector('.dd.open, .menu.open, .cand.open')) d++;
    } catch (e) {}
    return d;
  }
  function syncDepth() { try { Bridge.setUiDepth(uiDepthNow()); } catch (e) {} }
  window.__syncDepth = syncDepth;

  let panelCloseTimer = null;
  const PANEL_OUT_MS = 220;   // 面板退出动画时长（比进入快，HyperOS 弱回弹）

  function closePanel() {
    if (panelCloseTimer) { clearTimeout(panelCloseTimer); panelCloseTimer = null; }
    panel.classList.remove('open');
    document.body.classList.remove('panelOpen');
    syncDepth();
    // 先播退出过渡，结束后再 display:none，避免面板先闪没
    panelCloseTimer = setTimeout(() => {
      panel.classList.add('hidden');
      panelCloseTimer = null;
    }, PANEL_OUT_MS);
  }
  window.__onBack = function () {
    try {
      if (!panel.classList.contains('hidden')) { closePanel(); return true; }
      const tip = $('#accTip');
      if (tip && tip.classList.contains('show')) { tip.classList.remove('show'); syncDepth(); return true; }
      const dd = document.querySelector('.dd.open, .menu.open, .cand.open');
      if (dd) { dd.classList.remove('open'); syncDepth(); return true; }
      // 冻结状态下按返回 = 唤醒，不算退出
      if (Pet.paused) { Pet.resumeAll(); return true; }
    } catch (e) {}
    return false;
  };

  /* ---------------- 帧率自检：卡不卡用数字说话 ---------------- */
  (function fpsMeter() {
    let frames = 0, last = 0, cur = 0, worst = 0, primed = false;
    function loop(t) {
      if (!primed) { primed = true; last = t; requestAnimationFrame(loop); return; }
      frames++;
      const dt = t - last;
      if (dt > 50 && dt < 500) worst = Math.max(worst, dt);   // 单帧 50~500ms = 卡一下（更长的窗口切后台，不算）
      if (dt >= 1000) {
        cur = Math.round(frames * 1000 / dt);
        window.__fps = cur;
        window.__worst = Math.round(worst);
        const el = document.getElementById('fpsLine');
        if (el) {
          const grade = cur >= 55 ? '顺' : cur >= 40 ? '一般' : '卡';
          el.textContent = (window.I18N && I18N.t)
            ? I18N.t('帧率 {0} fps · 最长单帧 {1}ms（{2}）', cur, Math.round(worst), I18N.tx(grade))
            : ('帧率 ' + cur + ' fps · 最长单帧 ' + Math.round(worst) + 'ms（' + grade + '）');
        }
        frames = 0; last = t; worst = 0;
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  })();

  function openPanel(tab) {
    if (panelCloseTimer) { clearTimeout(panelCloseTimer); panelCloseTimer = null; }
    panel.classList.remove('hidden');
    document.body.classList.add('panelOpen');
    syncDepth();
    // 双 rAF 等 display 生效后再加可见态，触发面板入场过渡
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('open')));
    if (tab) {
      const b = document.querySelector('.tabs button[data-tab="' + tab + '"]');
      if (b) b.click();
    }
  }

  /* ---------------- 透明区域鼠标穿透（Windows） ----------------
     旧实现：70ms 节流 + 只在精确命中元素时恢复。
     鼠标一快，恢复指令赶不上按下动作，mousedown 被系统吞掉 → 表现为「窗口拖不动」。
     新实现：热区外扩 18px + 进入立即恢复 + 离开 180ms 后才开穿透 + 按住/拖动期间绝不穿透。 */
  function setupHitThrough() {
    if (!Bridge.isDesktop || isOverlay) return;
    if (!Bridge.setIgnoreMouse) return;
    const HOT = ['#petWrap', '#bar', '#panel', '.bubble', '.chip', '#welcome', '#accTip', '#estop', '#agentAsk'];
    const PAD = 18;

    /* ================= Agent 逐次确认 + 急停 ================= */
    const estopEl = $('#estop'), estopBtn = $('#estopBtn');
    const askEl = $('#agentAsk'), askBody = $('#askBody'), askTitle = $('#askTitle'), askOut = $('#askOut');

    function syncEstop() {
      if (!estopEl || !estopBtn) return;
      estopEl.classList.toggle('hidden', !c.agentOn);
      estopEl.classList.toggle('halted', !!AI.halted);
      estopBtn.textContent = AI.halted ? '继续' : '急停';
      estopBtn.title = AI.halted ? '恢复 Agent 能力' : '立刻停手（Ctrl+Shift+Esc）';
    }

    function toggleEstop() {
      if (AI.halted) AI.resume(); else AI.halt();
      syncEstop();
    }
    if (estopBtn) estopBtn.onclick = toggleEstop;
    document.addEventListener('keydown', e => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'Escape' || e.key === 'Esc')) {
        e.preventDefault(); toggleEstop();
      }
    });

    let askPending = null;
    function closeAsk(val) {
      if (askEl) askEl.classList.add('hidden');
      const p = askPending; askPending = null;
      AI._confirmReject = null;
      if (p) p(!!val);
    }

    window.__agentConfirm = (name, args, ai) => new Promise(resolve => {
      if (!askEl) { resolve(false); return; }
      if (AI.halted) { resolve(false); return; }
      args = args || {};
      const label = ai ? ai.toolLabel(name) : name;
      let detail = '';
      if (name === 'open_url') detail = '打开网址：' + (args.url || '');
      else if (name === 'launch_app') detail = '启动程序：' + (args.name || '');
      else if (name === 'web_search') detail = '在浏览器里搜索：' + (args.query || '');
      else if (name === 'ui_tap') detail = '在手机屏幕上点「' + (args.text || '') + '」';
      else if (name === 'nav') detail = args.to === 'home' ? '按「回桌面」' : '按「返回」';
      else if (name === 'remember') detail = '记下来：' + (args.text || '');
      else if (name === 'pet_action') detail = '做个动作：' + (args.action || '');
      else { try { detail = JSON.stringify(args); } catch (e) { detail = String(args); } }

      askTitle.textContent = '本鱼想：' + label;
      askBody.textContent = detail;
      askOut.textContent = '';
      askEl.classList.remove('hidden');
      askPending = resolve;
      AI._confirmReject = () => closeAsk(false);

      const timer = setTimeout(() => { if (askPending === resolve) closeAsk(false); }, 30000);
      const wrap = v => { clearTimeout(timer); closeAsk(v); };
      $('#askYes').onclick = () => wrap(true);
      $('#askNo').onclick = () => wrap(false);
      $('#askAlways').onclick = () => {
        if (AI.sessionAllow.indexOf(name) < 0) AI.sessionAllow.push(name);
        wrap(true);
      };
      $('#askNo').focus && $('#askNo').focus();
    });

    syncEstop();

    /* Windows 走主进程守卫：窗口里的 GPU <video> 层会让 setIgnoreMouseEvents 的
       mousemove 转发失效，渲染进程判断不再可信，只负责把热区矩形报给主进程。 */
    if (Bridge.platform === 'windows') {
      const collect = () => {
        const rects = [];
        if (panel && !panel.classList.contains('hidden')) {
          rects.push({ x: 0, y: 0, w: window.innerWidth, h: window.innerHeight });
          return rects;
        }
        for (const sel of HOT) {
          const n = document.querySelector(sel);
          if (!n) continue;
          const cs = getComputedStyle(n);
          if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
          const r = n.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        }
        return rects;
      };
      if (Bridge.hitRects(collect())) {        // 宿主支持即接管，旧逻辑不再执行
        let lastKey = JSON.stringify(collect());
        const report = () => {
          const rects = collect();
          const key = JSON.stringify(rects);
          if (key === lastKey) return;
          lastKey = key;
          Bridge.hitRects(rects);
        };
        setInterval(report, 250);
        window.addEventListener('resize', report);
        document.addEventListener('transitionend', report, true);
        return;
      }
    }

    let ignoring = false;
    let offTimer = null;

    const hitTest = (x, y) => {
      if (panel && !panel.classList.contains('hidden')) return true; // 面板打开，整窗都要能点
      for (const sel of HOT) {
        const n = document.querySelector(sel);
        if (!n) continue;
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
        const r = n.getBoundingClientRect();
        if (x >= r.left - PAD && x <= r.right + PAD && y >= r.top - PAD && y <= r.bottom + PAD) return true;
      }
      return false;
    };
    const setIgnore = v => {
      if (v === ignoring) return;
      ignoring = v;
      try { Bridge.setIgnoreMouse(v); } catch (e) {}
    };
    const enter = () => { if (offTimer) { clearTimeout(offTimer); offTimer = null; } setIgnore(false); };
    const leave = () => {
      if (offTimer) return;
      offTimer = setTimeout(() => { offTimer = null; setIgnore(true); }, 180);
    };

    document.addEventListener('mousemove', e => {
      if (window.Pet && Pet.dragging) { enter(); return; }
      if (e.buttons) { enter(); return; }        // 按住鼠标期间绝不穿透
      hitTest(e.clientX, e.clientY) ? enter() : leave();
    }, true);
    document.addEventListener('pointerdown', e => { if (hitTest(e.clientX, e.clientY)) enter(); }, true);
    document.addEventListener('mouseleave', () => { if (!(window.Pet && Pet.dragging)) leave(); });
    window.addEventListener('focus', () => enter());
    enter();
  }

  // 托盘/原生事件
  if (Bridge.on) {
    Bridge.on('toast', t => { try { Pet.say(t, 7000); } catch (e) {} });
    Bridge.on('tray', d => {
      if (d === 'mic') $('#btnMic').click();
      else if (d === 'sleep') Pet.sleep();
      else if (d === 'live') { $('#liveSend'); }
      else if (d === 'panel') openPanel('chat');
    });
  }

  // 下拉刷新：给面板的每一页挂真实动作（手势在 gesture.js 里）
  if (window.XY_GESTURE && XY_GESTURE.register) {
    XY_GESTURE.register('ai', async () => {
      // 重扫一遍：先本机端口，再看同网段（和「识别手机 DSHA」同一条路）
      const pill = document.querySelector('.pill[data-conn="phone"]');
      if (pill) pill.click();
      await new Promise(r => setTimeout(r, 1600));
    });
    XY_GESTURE.register('chat', async () => {
      try { await AI.chat('在吗？报个到', { forceLLM: true, noStore: true }); } catch (e) {}
    });
    XY_GESTURE.register('live', async () => {
      try { if (window.Live && Live.running) { Live.stop(); Live.start(); } } catch (e) {}
    });
  }

  // 重力感应 + 节日皮肤：雪要跟着倾斜走，所以先起重力再起节日
  try { if (window.XY_GRAVITY) XY_GRAVITY.bind(); } catch (e) {}
  try { if (window.XY_FEST) XY_FEST.init(); } catch (e) {}

  // 流畅/轻特效切换时只刷新雪量（雪在 snow.js 内部减量），不直接关掉节日下雪
  const syncSnow = () => {
    if (window.XY_SNOW && window.XY_FEST) XY_FEST.refresh();
  };
  try { syncSnow(); } catch (e) {}

  window.XY = { ask, openPanel, closePanel, syncSnow };
})();

/* 主流程：界面、对话、设置、免点击监听 */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const isOverlay = /[?&]overlay=1/.test(location.search) || (window.Bridge && Bridge.isOverlay);
  const panel = $('#panel');
  const chatList = $('#chatList');

  /* ---------------- 启动 ---------------- */
  window.CONFIG.load();
  const c = window.CFG;
  if (isOverlay) document.body.classList.add('overlay');

  if (!isOverlay && Bridge.platform === 'android') document.body.classList.add('app');

  Pet.init(c);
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

  bindUI();
  fillForm();
  if (c.firstRun) $('#welcome').classList.remove('hidden');
  else setTimeout(() => Pet.say('本鱼回来了，这局打哪？', 2600), 900);

  if (c.autoListen) startVoice();
  if (c.liveOn) Live.start();
  setupHitThrough();
  $('#envInfo').textContent = '平台：' + Bridge.platform + (isOverlay ? ' · 悬浮模式' : ' · 窗口模式');

  /* ---------------- 对话 ---------------- */
  async function ask(text, fromVoice) {
    text = (text || '').trim();
    if (!text) return;
    Pet.resetIdle();
    Pet.wake(false);
    addMsg('me', text);
    Pet.setState('talk');
    const r = await AI.chat(text);
    addMsg('ai', r.text);
    Pet.say(r.text);
    if (c.ttsOn && r.text) {
      Voice.setMuted(true);
      await Bridge.tts(r.text, c.ttsRate);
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
    $('#btnMic').onclick = () => {
      if (Voice.on) { Voice.stop(); Pet.sayQuiet('耳朵关了。'); }
      else { startVoice(); Pet.sayQuiet('耳朵竖起来了，说吧。'); }
    };
    $('#btnChat').onclick = () => { openPanel('chat'); $('#chatInput').focus(); };
    $('#btnSet').onclick = () => openPanel('ai');
    $('#btnAct').onclick = () => openPanel('act');
    $('#btnLive').onclick = () => openPanel('live');
    $('#btnHide').onclick = () => Bridge.minimizeToTray();
    $('#panelClose').onclick = () => panel.classList.add('hidden');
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
      sw.classList.toggle('on', !!c[sw.dataset.cfg]);
      sw.onclick = () => {
        const k = sw.dataset.cfg;
        c[k] = !c[k];
        sw.classList.toggle('on', c[k]);
        window.CONFIG.save();
        if (k === 'roaming') Pet.scheduleRoam(c);
        if (k === 'autoSleep') Pet.resetIdleTimer(c);
        if (k === 'autoListen') { c.autoListen ? startVoice() : Voice.stop(); }
        if (k === 'alwaysTop') Bridge.setAlwaysTop(c.alwaysTop);
        if (k === 'liveOn') { Live.stop(); if (c.liveOn) Live.start(); }
      };
    });

    // 大小
    const sr = $('#sizeRange');
    sr.value = c.petSize; sr.oninput = () => { Pet.applySize(+sr.value); c.petSize = +sr.value; window.CONFIG.save(); };

    // 改名
    $('#nameInput').value = c.petName;
    $('#nameSave').onclick = () => {
      const n = ($('#nameInput').value || '').trim().slice(0, 8) || '小鱼';
      c.petName = n; window.CONFIG.save(); Pet.setName(n);
      Pet.say('行，以后本鱼就叫' + n + '了。');
    };

    // 大脑
    $$('#presetPills .pill').forEach(p => p.onclick = () => {
      $$('#presetPills .pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
      const ps = window.CONFIG.PRESETS[p.dataset.preset];
      if (ps) { $('#apiBase').value = ps.base; $('#apiModel').value = ps.model; }
      c.preset = p.dataset.preset;
    });
    $('#aiSave').onclick = () => {
      c.apiBase = $('#apiBase').value.trim();
      c.apiModel = $('#apiModel').value.trim();
      c.apiKey = $('#apiKey').value.trim();
      c.dshConv = $('#dshConv').value.trim();
      c.persona = $('#personaInput').value;
      window.CONFIG.save();
      $('#aiTestOut').textContent = '已保存。';
    };
    $('#aiTest').onclick = async () => {
      $('#aiTest').onclick = null;
      $('#aiTestOut').textContent = '测试中…';
      const bak = { b: c.apiBase, m: c.apiModel, k: c.apiKey };
      c.apiBase = $('#apiBase').value.trim() || c.apiBase;
      c.apiModel = $('#apiModel').value.trim() || c.apiModel;
      c.apiKey = $('#apiKey').value.trim();
      const r = await AI.chat('在吗？一句话回我', { forceLLM: true });
      $('#aiTestOut').textContent = r.error ? ('❌ ' + AI.lastErr) : ('✅ 它说：' + r.text);
      Object.assign(c, { apiBase: bak.b, apiModel: bak.m, apiKey: bak.k });
    };

    // 耳朵/嘴巴
    $('#asrProvider').onchange = () => { c.asrProvider = $('#asrProvider').value; window.CONFIG.save(); };
    $('#voiceSave').onclick = () => {
      c.asrBase = $('#asrBase').value.trim();
      c.asrModel = $('#asrModel').value.trim() || 'whisper-1';
      c.asrKey = $('#asrKey').value.trim();
      c.asrProvider = $('#asrProvider').value;
      window.CONFIG.save();
      Voice.stop(); if (c.autoListen) startVoice();
      $('#micOut').textContent = '已保存，耳朵按新设置重启。';
    };
    const sens = $('#sens');
    sens.value = c.sens; $('#sensVal').textContent = c.sens.toFixed(1);
    sens.oninput = () => { c.sens = +sens.value; $('#sensVal').textContent = c.sens.toFixed(1); window.CONFIG.save(); };
    $('#micTest').onclick = async () => {
      $('#micOut').textContent = '说话试试，3 秒…';
      const r = await Voice.start(txt => { $('#micOut').textContent = '听到：' + txt; });
      if (!r.ok) $('#micOut').textContent = r.msg;
      setTimeout(() => { Voice.stop(); if (c.autoListen) startVoice(); }, 3000);
    };

    // 直播
    $('#liveSource').onchange = () => { c.liveSource = $('#liveSource').value; window.CONFIG.save(); };
    $('#livePort').oninput = () => { c.livePort = $('#livePort').value.trim(); window.CONFIG.save(); };
    $('#liveSave').onclick = () => { window.CONFIG.save(); Live.stop(); if (c.liveOn) Live.start(); Pet.sayQuiet('直播设置已保存。'); };
    $('#liveSend').onclick = () => {
      const v = $('#liveManual').value; $('#liveManual').value = '';
      if (v) { if (!c.liveOn) { Pet.sayQuiet('先打开直播模式开关。'); } Live.manual(v, '观众'); }
    };

    $('#resetAll').onclick = () => { window.CONFIG.reset(); location.reload(); };

    if (Bridge.platform === 'android' && $('#androidBox')) {
      $('#androidBox').style.display = '';
      const sw = $('#swOverlay');
      const ab = Bridge._ab;
      sw.onclick = () => {
        try {
          if (ab && ab.startOverlay) {
            if (ab.canOverlay && !ab.canOverlay()) {
              Pet.sayQuiet('先去系统设置里给「显示在其他应用上层」权限。');
              try { ab.openPanel(); } catch (e) {}
              return;
            }
            ab.startOverlay();
            sw.classList.add('on');
            Pet.say('本鱼下桌面了，去别的App也能看见我。');
          }
        } catch (e) {}
      };
    }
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
  }

  function openPanel(tab) {
    panel.classList.remove('hidden');
    if (tab) {
      const b = document.querySelector('.tabs button[data-tab="' + tab + '"]');
      if (b) b.click();
    }
  }

  /* ---------------- 透明区域鼠标穿透（Windows） ---------------- */
  function setupHitThrough() {
    if (!Bridge.isDesktop || isOverlay) return;
    let lastIgnore = null;
    document.addEventListener('mousemove', e => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const interactive = el && (el.closest('#petWrap') || el.closest('#bar') || el.closest('#panel') ||
        el.closest('.bubble') || el.closest('.chip') || el.closest('#welcome'));
      const ignore = !interactive;
      if (ignore !== lastIgnore) {
        lastIgnore = ignore;
        Bridge.setIgnoreMouse(ignore);
      }
    });
  }

  // 托盘/原生事件
  if (Bridge.on) {
    Bridge.on('tray', d => {
      if (d === 'mic') $('#btnMic').click();
      else if (d === 'sleep') Pet.sleep();
      else if (d === 'live') { $('#liveSend'); }
      else if (d === 'panel') openPanel('chat');
    });
  }

  window.XY = { ask, openPanel };
})();

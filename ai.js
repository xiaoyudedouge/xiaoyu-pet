/* 大脑：OpenAI 兼容接口（DSH / DSHA / DeepSeek / Ollama）+ Agent 工具 + 离线人格 */
(function () {
  const AI = {
    history: [],
    lastErr: '',

    cfg() { return window.CFG; },
    ready() { const c = window.CFG; return !!(c.apiBase && c.apiModel); },

    sysPrompt() {
      const c = window.CFG;
      let p = window.CONFIG.personaText;
      p += `\n\n【环境】现在是 ${new Date().toLocaleString('zh-CN')}。你的名字：${c.petName}。用户在电脑桌面上陪打游戏（三角洲行动）。`;
      if (c.dshConv) p += `\n【会话绑定】继续对话 ID：${c.dshConv}。`;
      if (c.memory && c.memory.length) p += `\n【你记得的事】\n- ` + c.memory.slice(-20).join('\n- ');
      return p;
    },

    tools() {
      return [
        { type: 'function', function: { name: 'pet_action', description: '让桌宠做动作', parameters: { type: 'object', properties: { action: { type: 'string', enum: ['walk', 'sleep', 'wake', 'big', 'small', 'normal', 'hiss', 'dance', 'happy', 'back'] } }, required: ['action'] } } },
        { type: 'function', function: { name: 'open_url', description: '用默认浏览器打开网址', parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } } },
        { type: 'function', function: { name: 'launch_app', description: '在电脑/手机上启动一个程序', parameters: { type: 'object', properties: { name: { type: 'string', description: '程序名，比如 微信、记事本、notepad、chrome' } }, required: ['name'] } } },
        { type: 'function', function: { name: 'remember', description: '记住用户的一件事', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } } },
        { type: 'function', function: { name: 'recall', description: '回忆你记住的事', parameters: { type: 'object', properties: {} } } },
        { type: 'function', function: { name: 'web_search', description: '用内置浏览器谷歌搜索一个关键词，并把结果页显示在用户屏幕上', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } } },
        { type: 'function', function: { name: 'ui_tap', description: '在手机上按屏幕上的文字点一下（需要无障碍权限）', parameters: { type: 'object', properties: { text: { type: 'string', description: '按钮或选项上的文字' } }, required: ['text'] } } },
        { type: 'function', function: { name: 'nav', description: '手机导航：返回键或回到桌面', parameters: { type: 'object', properties: { to: { type: 'string', enum: ['back', 'home'] } }, required: ['to'] } } },
        { type: 'function', function: { name: 'get_time', description: '获取当前时间日期', parameters: { type: 'object', properties: {} } } },
        { type: 'function', function: { name: 'calc', description: '计算数学表达式', parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] } } }
      ];
    },

    async runTool(name, args) {
      try {
        switch (name) {
          case 'pet_action': window.Pet.do(args.action); return '动作已执行：' + args.action;
          case 'open_url': Bridge.openUrl(args.url); return '已打开 ' + args.url;
          case 'launch_app': { const r = Bridge.launchApp(args.name); return JSON.stringify(r || { ok: true }); }
          case 'remember': {
            if (!window.CFG.memory) window.CFG.memory = [];
            window.CFG.memory.push(args.text); config_save(); return '记住了';
          }
          case 'recall': return (window.CFG.memory || []).slice(-20).join('；') || '脑子空空的';
          case 'web_search': {
            const u = 'https://www.google.com/search?q=' + encodeURIComponent(args.query || '');
            Bridge.openBrowser(u); return '已经在内置浏览器里谷歌搜索：' + args.query;
          }
          case 'ui_tap': {
            if (!Bridge.canAccess()) return '没有无障碍权限，点不了。让用户在「设置→大脑→Agent 操控权限」里开启。';
            return String(await Bridge.tapText(args.text));
          }
          case 'nav': {
            if (!Bridge.canAccess()) return '没有无障碍权限，按不动。';
            return String(args.to === 'home' ? Bridge.navHome() : Bridge.navBack());
          }
          case 'get_time': return new Date().toLocaleString('zh-CN');
          case 'calc': return String(safeCalc(args.expression));
        }
      } catch (e) { return '工具失败：' + e.message; }
      return '未知工具';
    },

    /* 依次尝试常见的本地接口路径：DSH / DSHA / Ollama / 各种 OpenAI 兼容实现 */
    candidateUrls() {
      const c = window.CFG;
      const base = String(c.apiBase || '').replace(/\/+$/, '');
      const list = [];
      const push = u => { if (u && list.indexOf(u) < 0) list.push(u); };
      if (c.apiOkUrl) push(c.apiOkUrl);
      push(base + '/chat/completions');
      if (/\/v1$/i.test(base)) push(base.replace(/\/v1$/i, '') + '/v1/chat/completions');
      else push(base + '/v1/chat/completions');
      push(base + '/api/chat');
      return list;
    },

    async raw(messages, useTools) {
      const c = window.CFG;
      const body = { model: c.apiModel, messages: messages, temperature: 0.85, max_tokens: 400, stream: false };
      if (useTools && c.agentOn) { body.tools = this.tools(); body.tool_choice = 'auto'; }
      const headers = { 'Content-Type': 'application/json' };
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;   // 不填就不带，本地 DSH/DSHA 一般不需要
      if (c.dshConv) { headers['X-Conversation-Id'] = c.dshConv; headers['X-Session-Id'] = c.dshConv; }

      let lastErr = null;
      for (const url of this.candidateUrls()) {
        const res = await Bridge.http({ url, method: 'POST', headers, body: JSON.stringify(body), timeout: 90000 });
        if (!res || res.status === 0) { lastErr = new Error('连不上 ' + url + (res && res.error ? '（' + res.error + '）' : '')); continue; }
        if (res.status === 401 || res.status === 403) throw new Error('这个接口要 Key（' + res.status + '），把 Key 填上再试');
        const st = res.status | 0;
        if (st < 200 || st >= 300) {
          if (st === 404 || st === 405) { lastErr = new Error(url + ' 没这个接口（' + st + '）'); continue; }
          lastErr = new Error(url + ' 返回 HTTP ' + st); continue;
        }
        let data = null;
        try { data = JSON.parse(res.text); } catch (e) { lastErr = new Error(url + ' 返回的不是 JSON'); continue; }
        if (data && data.error) throw new Error((data.error && data.error.message) || JSON.stringify(data.error));
        const msg = (data.choices && data.choices[0] && data.choices[0].message)
          || (data.message && data.message.content ? data.message : null)
          || (data.response ? { role: 'assistant', content: data.response } : null)
          || (data.content ? { role: 'assistant', content: data.content } : null);
        if (!msg) { lastErr = new Error(url + ' 的返回里没找到回复'); continue; }
        c.apiOkUrl = url; try { window.CONFIG.save(); } catch (e) {}
        return msg;
      }
      throw lastErr || new Error('没有可用接口');
    },

    /* 设置里的「测试连接」：并发探所有候选路径，边出结果边显示 */
    async probe(onLine) {
      const c = window.CFG;
      const body = { model: c.apiModel || 'x', messages: [{ role: 'user', content: 'ping' }], max_tokens: 16, stream: false };
      const headers = { 'Content-Type': 'application/json' };
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;
      const base = String(c.apiBase || '').trim();
      if (!base) { const m = ['还没填接口地址：先在上面填 http://127.0.0.1:8000 这种']; if (onLine) onLine(m); return m; }
      const urls = this.candidateUrls();
      const results = new Array(urls.length).fill('');
      const flush = () => { if (onLine) onLine(results.filter(Boolean)); };
      await Promise.all(urls.map(async (url, i) => {
        let line = url + ' → ';
        const t0 = Date.now();
        try {
          const res = await Bridge.http({ url, method: 'POST', headers, body: JSON.stringify(body), timeout: 8000 });
          const ms = Date.now() - t0;
          if (!res || res.status === 0) line += '连不上（' + ((res && res.error) || '端口没开/地址不对') + '）';
          else if ((res.status | 0) === 200) {
            let ok = false;
            try { const d = JSON.parse(res.text); ok = !!(d.choices || d.message || d.response || d.content); } catch (e) {}
            line += ok ? ('✅ 通 · ' + ms + 'ms') : '200 但不是对话接口';
            if (ok) c.apiOkUrl = url;
          } else if (res.status === 401 || res.status === 403) line += '要鉴权（HTTP ' + res.status + '）';
          else line += 'HTTP ' + res.status;
        } catch (e) { line += '出错：' + e.message; }
        results[i] = line;
        flush();
      }));
      try { window.CONFIG.save(); } catch (e) {}
      return results;
    },

    /* 自动找本机大脑：先找我们自己的 DSH 插件端点 /pet/info，再退回 OpenAI 兼容 /v1/models */
    async discover(onLine) {
      const ports = [8000, 8080, 3000, 5000, 7860, 11434, 18080, 1234];
      const hosts = ['127.0.0.1', 'localhost'];
      const found = [];
      const say = m => { found.push(m); if (onLine) onLine(found.slice()); };
      say('正在扫本机端口：' + ports.join(' / '));

      const getJson = async (url, timeout) => {
        const r = await Bridge.http({ url, method: 'GET', headers: {}, timeout: timeout || 1500 });
        if (!r || r.status === 0) return null;
        if ((r.status | 0) < 200 || (r.status | 0) >= 300) return null;
        try { return JSON.parse(r.text); } catch (e) { return null; }
      };

      // 第一优先：小鱼插件 /pet/info（能直接拿到模型名和对话接口）
      const petHits = await Promise.all(ports.map(async p => {
        for (const h of hosts) {
          const j = await getJson('http://' + h + ':' + p + '/pet/info');
          if (j && (j.ok || j.name)) return { port: p, host: h, info: j };
        }
        return null;
      }));
      const pet = petHits.filter(Boolean)[0];
      if (pet) {
        const base = 'http://' + pet.host + ':' + pet.port;
        window.CFG.apiBase = (pet.info.base || base + '/v1');
        if (pet.info.model) window.CFG.apiModel = pet.info.model;
        window.CFG.apiKey = '';
        window.CFG.apiOkUrl = '';
        window.CFG.preset = 'dsh';
        try { window.CONFIG.save(); } catch (e) {}
        say('✅ 找到小鱼插件：' + base + '（模型 ' + (window.CFG.apiModel || '未知') + '）');
        return { ok: true, kind: 'plugin', base: base, lines: found };
      }

      // 第二优先：任何 OpenAI 兼容服务的 /v1/models
      const oai = await Promise.all(ports.map(async p => {
        for (const h of hosts) {
          const j = await getJson('http://' + h + ':' + p + '/v1/models');
          if (j && (j.data || j.models)) return { port: p, host: h, j };
        }
        return null;
      }));
      const o = oai.filter(Boolean)[0];
      if (o) {
        const ids = (o.j.data || o.j.models || []).map(m => m.id || m.name).filter(Boolean);
        window.CFG.apiBase = 'http://' + o.host + ':' + o.port + '/v1';
        if (ids.length) window.CFG.apiModel = ids[0];
        window.CFG.apiKey = ''; window.CFG.apiOkUrl = ''; window.CFG.preset = 'custom';
        try { window.CONFIG.save(); } catch (e) {}
        say('✅ 找到 OpenAI 兼容服务：127.0.0.1:' + o.port + '，模型 ' + (ids[0] || '需手填'));
        return { ok: true, kind: 'openai', lines: found };
      }

      // 第三优先：Ollama
      const ol = await Promise.all(ports.map(async p => {
        const j = await getJson('http://127.0.0.1:' + p + '/api/tags');
        return j && j.models ? { port: p, j } : null;
      }));
      const oll = ol.filter(Boolean)[0];
      if (oll) {
        window.CFG.apiBase = 'http://127.0.0.1:' + oll.port + '/v1';
        window.CFG.apiModel = (oll.j.models[0] && oll.j.models[0].name) || 'qwen2.5:7b';
        window.CFG.apiKey = ''; window.CFG.apiOkUrl = ''; window.CFG.preset = 'ollama';
        try { window.CONFIG.save(); } catch (e) {}
        say('✅ 找到 Ollama：' + window.CFG.apiModel);
        return { ok: true, kind: 'ollama', lines: found };
      }

      say('❌ 本机没扫到。装一下「小鱼 DSH 插件」（GitHub 上是 dsh-plugin-xiaoyu），装完它能被自动发现。');
      return { ok: false, lines: found };
    },

    /* ================= 接入：DeepSeek 账号 / 手机 DSHA / 电脑 DSH ================= */

    DEEPSEEK_API: 'https://api.deepseek.com',

    /** 各家的默认端口，按命中概率排序 */
    PORTS_LOCAL: [8000, 8080, 8001, 11434, 1234, 3001, 5000, 9000, 18080, 7860],
    PORTS_LAN: [8000, 8080, 8001],

    acct: null,   // {label, balance, currency, available, at}

    /** 统一写配置：地址、模型、Key、预设一起落盘 */
    applyEndpoint(o) {
      const c = window.CFG;
      if (o.base) c.apiBase = String(o.base).replace(/\/+$/, '');
      if (o.model) c.apiModel = o.model;
      c.apiKey = o.key || '';
      if (o.preset) c.preset = o.preset;
      c.apiOkUrl = '';
      if (o.conv !== undefined) c.dshConv = o.conv;
      try { window.CONFIG.save(); } catch (e) {}
      if (o.label) {
        this.acct = Object.assign({ at: Date.now() }, { label: o.label }, o.acct || {});
        try { c.acctLabel = o.label; c.acctInfo = JSON.stringify(this.acct); } catch (e) {}
      }
      return c.apiBase;
    },

    /* ---------- DeepSeek 账号：用 Key 认证，顺便把余额读回来当"已登录"凭证 ---------- */
    async dsLogin(rawKey) {
      const key = String(rawKey || '').trim();
      if (!key) return { ok: false, msg: '先把 Key 填上（platform.deepseek.com → API keys 里创建）' };
      if (!/^sk-[A-Za-z0-9_\-]{16,}$/.test(key)) return { ok: false, msg: 'Key 格式不对，应该以 sk- 开头' };

      const headers = { Authorization: 'Bearer ' + key, Accept: 'application/json' };
      const r = await Bridge.http({ url: this.DEEPSEEK_API + '/user/balance', method: 'GET', headers, timeout: 12000 });
      if (!r || r.status === 0) return { ok: false, msg: '连不上 api.deepseek.com（手机没网，或者被网络拦了）' };
      if (r.status === 401 || r.status === 403) return { ok: false, msg: 'Key 无效或已被删除（HTTP ' + r.status + '）' };
      if ((r.status | 0) !== 200) return { ok: false, msg: '接口返回 HTTP ' + r.status };

      let d = {};
      try { d = JSON.parse(r.text); } catch (e) {}
      const infos = d.balance_infos || [];
      const cny = infos.find(x => x.currency === 'CNY') || infos[0] || {};
      const bal = cny.total_balance != null ? cny.total_balance : null;
      const cur = cny.currency === 'USD' ? '$' : '¥';
      const avail = d.is_available !== false;

      this.applyEndpoint({
        base: this.DEEPSEEK_API + '/v1', model: 'deepseek-chat', key: key, preset: 'deepseek',
        label: 'DeepSeek 官方',
        acct: { balance: bal == null ? '' : (cur + bal), currency: cny.currency || 'CNY', available: avail }
      });

      return {
        ok: true,
        balance: bal == null ? '' : (cur + bal),
        currency: cny.currency || 'CNY',
        available: avail,
        msg: avail
          ? ('已登录 · 余额 ' + (bal == null ? '未知' : cur + bal))
          : ('Key 有效，但账户余额为 0，充点钱才能用（' + (bal == null ? '' : cur + bal) + '）')
      };
    },

    /* ---------- 验一个 host:port 到底是什么 ---------- */
    async probeEndpoint(host, port, timeout) {
      const to = timeout || 1200;
      const base = 'http://' + host + ':' + port;
      const getJson = async (u) => {
        const r = await Bridge.http({ url: u, method: 'GET', headers: {}, timeout: to });
        if (!r || r.status === 0) return null;
        if ((r.status | 0) < 200 || (r.status | 0) >= 300) return null;
        try { return JSON.parse(r.text); } catch (e) { return null; }
      };

      // 1) 小鱼插件：信息最全
      const pi = await getJson(base + '/pet/info');
      if (pi && (pi.ok || pi.name)) {
        return { ok: true, kind: 'plugin', base: (pi.base || (base + '/v1')), model: pi.model || 'deepseek-chat',
                 host, port, label: pi.name || '小鱼 DSH 插件' };
      }
      // 2) OpenAI 兼容（DSH / DSHA / LM Studio / vLLM）
      const ms = await getJson(base + '/v1/models');
      if (ms && (ms.data || ms.models)) {
        const ids = (ms.data || ms.models || []).map(m => m.id || m.name).filter(Boolean);
        return { ok: true, kind: 'openai', base: base + '/v1', model: ids[0] || 'deepseek-chat',
                 host, port, models: ids, label: 'OpenAI 兼容服务' };
      }
      // 3) Ollama
      const tg = await getJson(base + '/api/tags');
      if (tg && tg.models) {
        return { ok: true, kind: 'ollama', base: base + '/v1', model: (tg.models[0] && tg.models[0].name) || 'qwen2.5:7b',
                 host, port, label: 'Ollama' };
      }
      return { ok: false };
    },

    /* ---------- 手机本机：有没有 DSHA ---------- */
    async scanLocal(onLine) {
      const lines = [];
      const say = m => { lines.push(m); if (onLine) onLine(lines.slice()); };
      say('正在扫手机本机端口：' + this.PORTS_LOCAL.slice(0, 6).join(' / ') + ' …');

      const results = await Promise.all(this.PORTS_LOCAL.map(p => this.probeEndpoint('127.0.0.1', p, 900)));
      const hit = results.filter(r => r && r.ok);
      if (!hit.length) {
        say('❌ 手机上没发现 DSHA。装好 DSHA 并让它监听 8000 / 8080 再试。');
        return { ok: false, kind: 'local', lines };
      }
      const best = hit.sort((a, b) => (a.kind === 'plugin' ? -1 : 1) - (b.kind === 'plugin' ? -1 : 1))[0];
      say('✅ 手机上找到 ' + best.label + '：127.0.0.1:' + best.port + '（模型 ' + best.model + '）');
      return { ok: true, kind: 'local', best, all: hit, lines };
    },

    /* ---------- 电脑：局域网里有没有 DSH ---------- */
    async scanLan(onLine) {
      const lines = [];
      const say = m => { lines.push(m); if (onLine) onLine(lines.slice()); };
      const ips = await Bridge.localIps();
      if (!ips || !ips.length) {
        say('❌ 手机现在没连 Wi-Fi，扫不到电脑。先连上和电脑同一个路由器。');
        return { ok: false, kind: 'lan', lines };
      }
      say('手机 IP：' + ips.join(', ') + '，正在扫同网段的 ' + this.PORTS_LAN.join(' / ') + ' 端口…');

      const scan = await Bridge.lanScan(this.PORTS_LAN, 400);
      const hosts = (scan && scan.hosts) || [];
      if (scan && scan.timeout) {
        say('⚠️ 扫描超时了。可能是路由器挡了广播，或者开了「AP 隔离」。');
        return { ok: false, kind: 'lan', lines, timeout: true };
      }
      if (!hosts.length) {
        say('❌ 同网段里没扫到开着的 8000/8080。检查电脑上的 DSH 有没有在跑、防火墙有没有放行。');
        return { ok: false, kind: 'lan', lines };
      }
      say('发现 ' + hosts.length + ' 个开着的端口，正在确认是不是 DSH…');

      const order = hosts.slice().sort((a, b) => {
        const pa = +String(a).split(':')[1], pb = +String(b).split(':')[1];
        const rank = p => (p === 8000 ? 0 : p === 8080 ? 1 : 2);
        return rank(pa) - rank(pb);
      });
      for (let i = 0; i < order.length; i += 8) {
        const batch = order.slice(i, i + 8);
        const res = await Promise.all(batch.map(hp => {
          const [h, p] = String(hp).split(':');
          return this.probeEndpoint(h, +p, 1500);
        }));
        const good = res.filter(r => r && r.ok);
        if (good.length) {
          const best = good[0];
          say('✅ 找到电脑上的 ' + best.label + '：' + best.host + ':' + best.port + '（模型 ' + best.model + '）');
          return { ok: true, kind: 'lan', best, all: good, lines };
        }
      }
      say('❌ 有端口开着，但都不是 DSH / OpenAI 兼容服务。看看是不是别的东西占了 8000。');
      return { ok: false, kind: 'lan', lines };
    },

    /* ---------- 一键接入：手机 DSHA → 电脑 DSH → 提示 ---------- */
    async autoConnect(onLine) {
      const lines = [];
      const say = m => { lines.push(m); if (onLine) onLine(lines.slice()); };

      const local = await this.scanLocal(m => { lines.push(m); if (onLine) onLine(lines.slice()); });
      if (local.ok) {
        this.applyEndpoint({ base: local.best.base, model: local.best.model, key: '', preset: local.best.kind === 'ollama' ? 'ollama' : 'dsha',
                             label: '手机本机 · ' + local.best.label });
        say('👉 已经接到手机上，直接能用。');
        return { ok: true, where: 'phone', best: local.best, lines };
      }

      const lan = await this.scanLan(m => { lines.push(m); if (onLine) onLine(lines.slice()); });
      if (lan.ok) {
        this.applyEndpoint({ base: lan.best.base, model: lan.best.model, key: '', preset: 'dsh',
                             label: '电脑 · ' + lan.best.host + ':' + lan.best.port });
        say('👉 已经接到电脑上。手机和电脑要在同一个 Wi-Fi 才行。');
        return { ok: true, where: 'pc', best: lan.best, lines };
      }

      say('两处都没找到。要么用 DeepSeek 官方账号，要么装一下小鱼 DSH 插件。');
      return { ok: false, lines };
    },

    async chat(text, opts) {
      const c = window.CFG;
      opts = opts || {};
      // 1) 先走本地指令（动作、改名这类不用大模型）
      const local = !opts.forceLLM && this.localIntent(text);
      if (local) return { text: local, local: true };

      if (!this.ready()) return { text: this.offline(text), offline: true };

      const msgs = [{ role: 'system', content: this.sysPrompt() }]
        .concat(this.history.slice(-10))
        .concat([{ role: 'user', content: text }]);

      try {
        let msg = await this.raw(msgs, true);
        let guard = 0;
        while (msg && msg.tool_calls && msg.tool_calls.length && guard++ < 3) {
          msgs.push(msg);
          for (const tc of msg.tool_calls) {
            let args = {};
            try { args = JSON.parse(tc.function.arguments || '{}'); } catch (e) {}
            const out = await this.runTool(tc.function.name, args);
            msgs.push({ role: 'tool', tool_call_id: tc.id, content: String(out) });
          }
          msg = await this.raw(msgs, true);
        }
        let reply = (msg && msg.content || '').trim();
        if (!reply) reply = this.offline(text);
        this.history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
        if (this.history.length > 24) this.history = this.history.slice(-24);
        this.lastErr = '';
        return { text: reply };
      } catch (e) {
        this.lastErr = e.message;
        return { text: '本鱼连不上脑子了（' + e.message + '）。先去「设置 → 大脑」看看地址填对没？', error: true };
      }
    },

    /* ---------- 本地指令（不需要大模型，也不花额度） ---------- */
    localIntent(text) {
      const t = String(text).trim();
      const n = window.CFG.petName || '小鱼';
      const hit = (re) => re.test(t);
      if (hit(/变大|放大|变八倍|变大八倍/)) { Pet.do('big'); return '好嘞，变大八倍！（这样会不会挡视野啊…）'; }
      if (hit(/变小|小小鱼|缩成/)) { Pet.do('small'); return '小小鱼上线，这下不挡屏幕了吧。'; }
      if (hit(/恢复|变回去|正常大小/)) { Pet.do('normal'); return '恢复原样。'; }
      if (hit(/睡|困|躺/)) { setTimeout(() => Pet.sleep(), 300); return '本鱼先躺了，别叫。'; }
      if (hit(/起床|醒醒|别睡|起来/)) { Pet.wake(true); return '醒了醒了…'; }
      if (hit(/走两步|走一下|溜达|散步|去右边|去左边/)) { Pet.do('walk'); return '溜达就溜达。'; }
      if (hit(/哈气|凶一个|生气/)) { Pet.do('hiss'); return '哈——！(小声)'; }
      if (hit(/转圈|跳舞|卖个萌/)) { Pet.do('dance'); return '转一圈给你看。'; }
      if (hit(/躲起来|去角落|别挡/)) { Pet.do('back'); return '行行行，本鱼挪到边上，不挡你技能。'; }
      if (hit(/改名|你叫|以后叫你/)) {
        const m = t.match(/(?:改名|以后叫你|你叫)\s*[「"']?([\u4e00-\u9fa5A-Za-z0-9]{1,8})/);
        if (m) { window.CFG.petName = m[1]; config_save(); Pet.setName(m[1]); return '行，以后本鱼就叫' + m[1] + '了。'; }
      }
      if (hit(/闭嘴|安静|别说话|静音/)) { Bridge.ttsStop(); Pet.hideBubble(); return null; }
      return null;
    },

    /* ---------- 离线人格（没配大脑也能玩） ---------- */
    offline(text) {
      const t = String(text);
      const pick = a => a[Math.floor(Math.random() * a.length)];
      if (/累|困|烦|难受|不想|考|成绩|压力/.test(t)) return pick(['先别硬撑，本鱼准你歇十分钟。', '考差了就考差了，先把这局打完再说。', '深呼吸，本鱼陪你坐会儿。']);
      if (/你好|在吗|hi|hello/i.test(t)) return pick(['本鱼在，刚睡醒。', '在的在的，别喊那么大声。']);
      if (/吃|饭|饿/.test(t)) return pick(['本鱼吃白饭得等老大切那套动作库…现在吃不了。', '你先吃，本鱼看着。']);
      if (/打游戏|开黑|三角洲|带我/.test(t)) return pick(['走，本鱼给你压枪。', '这局本鱼不挡视野，真的。']);
      if (/\?|？/.test(t)) return pick(['这个…本鱼得想想，脑子还没连上。', '你先把「设置→大脑」填好，本鱼就能好好答了。']);
      return pick(['嗯嗯，本鱼听着呢。', '本鱼记下了。', '行，随你。', '这局稳了。']);
    }
  };

  function safeCalc(expr) {
    if (!/^[0-9+\-*/(). %^]+$/.test(expr)) return '算不了';
    try { return Function('"use strict";return (' + expr.replace(/\^/g, '**') + ')')(); } catch (e) { return '算不了'; }
  }
  function config_save() { try { window.CONFIG.save(); } catch (e) {} }

  try { if (window.CFG && window.CFG.acctInfo) AI.acct = JSON.parse(window.CFG.acctInfo); } catch (e) {}

  window.AI = AI;
})();

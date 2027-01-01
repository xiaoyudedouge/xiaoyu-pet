/* 大脑：OpenAI 兼容接口（DSH / DSHA / DeepSeek / Ollama）+ Agent 工具 + 离线人格 */
(function () {
  const AI = {
    history: [],
    lastErr: '',

    cfg() { return window.CFG; },
    ready() { const c = window.CFG; return !!(c.apiBase && c.apiModel); },

    /** 当前大脑是不是内置本地小模型（本机 llama.cpp + Qwen2.5-0.5B-Instruct，离线跑） */
    isLocal() {
      const c = window.CFG || {};
      return c.preset === 'local' || /:18082(\/|$)/.test(String(c.apiBase || '')) || c.apiModel === 'xiaoyu-local';
    },

    sysPrompt() {
      const c = window.CFG;
      let p = window.CONFIG.personaText;
      p += `\n\n【环境】现在是 ${new Date().toLocaleString('zh-CN')}。你的名字：${c.petName}。用户在电脑桌面上陪打游戏（三角洲行动）。`;
      if (c.dshConv) p += `\n【会话绑定】继续对话 ID：${c.dshConv}。`;
      // 界面选的语言就是回答的语言：日文界面说日文，英文界面说英文
      const lg = (window.I18N && window.I18N.code) || 'zh';
      const lgName = { zh: '简体中文', hk: '繁體中文（香港）', tw: '繁體中文（台灣）', ja: '日本語', en: 'English' }[lg] || '简体中文';
      p += `\n【语言】用户当前的界面语言是${lgName}。给用户看的每一句话都必须用${lgName}说；工具名、内部推理不受限制。`;
      if (c.memory && c.memory.length) p += `\n【你记得的事】\n- ` + c.memory.slice(-20).join('\n- ');
      // 本地小模型（0.6B/1.7B）容易被人格里的「爱睡觉/摆烂」带跑，每轮都复读「本鱼在睡觉」，只回一个字。
      // 实测 1.7B 加上这段回答规矩后，回答会切题、每轮不一样。
      if (this.isLocal()) p += '\n【回答规矩】先直接回答用户最后一句问的事，像正常聊天一样给一句或两句切题的口语；每轮回答都要跟着用户的新问题变，别照抄上一句；不知道就直说不知道。';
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

    /* ---------- 急停与逐次确认：Agent 动任何东西之前都先问人 ---------- */
    halted: false,
    TOOL_LABEL: {
      pet_action: '做个动作', open_url: '打开一个网址', launch_app: '启动一个程序',
      remember: '记住一件事', web_search: '打开浏览器搜索', ui_tap: '在手机上点一下',
      nav: '按返回 / 回桌面'
    },
    READONLY_TOOLS: ['get_time', 'calc', 'recall'],

    /** 急停：立刻停止后续工具执行，并拒掉还挂着的确认 */
    halt() {
      this.halted = true;
      if (this._confirmReject) { try { this._confirmReject(); } catch (e) {} this._confirmReject = null; }
      try { Bridge.ttsStop(); } catch (e) {}
      try { window.Voice && window.Voice.stop && window.Voice.stop(); } catch (e) {}
      try { window.Live && window.Live.stop && window.Live.stop(); } catch (e) {}
      try { if (window.Pet && Pet.sayQuiet) Pet.sayQuiet('急停，我停手了。'); } catch (e) {}
      return { ok: true };
    },

    resume() {
      this.halted = false;
      try { if (window.Pet && Pet.sayQuiet) Pet.sayQuiet('恢复了，继续。'); } catch (e) {}
      return { ok: true };
    },

    toolLabel(name) { return this.TOOL_LABEL[name] || name; },

    /** 需要人点头才能执行：只读工具放行，"这类都用"只在本次运行内有效 */
    sessionAllow: [],
    async confirmTool(name, args) {
      const c = window.CFG;
      if (this.halted) return false;
      if (this.READONLY_TOOLS.indexOf(name) >= 0) return true;
      if (c.agentConfirm === false) return true;
      if ((this.sessionAllow || []).indexOf(name) >= 0) return true;
      if (typeof window.__agentConfirm !== 'function') return false;
      return await window.__agentConfirm(name, args, this);
    },

    async runTool(name, args) {
      if (this.halted) return '已急停，未执行。';
      let ok = false;
      try { ok = await this.confirmTool(name, args); } catch (e) { ok = false; }
      if (this.halted) return '已急停，未执行。';
      if (!ok) return '用户没有批准这次操作（' + name + '）。不要重试，用文字说明你本来想做什么就行。';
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
            const u = window.XY_ENGINE.searchUrl(args.query || '');
            Bridge.openBrowser(u); return '已经在内置浏览器里搜索：' + args.query;
          }
          case 'ui_tap': {
            if (!Bridge.canAccess()) { if (window.__accTipNeed) window.__accTipNeed(); return '没有无障碍权限，点不了。让用户在「设置→大脑→Agent 操控权限」里开启。'; }
            return String(await Bridge.tapText(args.text));
          }
          case 'nav': {
            if (!Bridge.canAccess()) { if (window.__accTipNeed) window.__accTipNeed(); return '没有无障碍权限，按不动。'; }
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
      if (/\/chat\/completions$/i.test(base)) { push(base); return list; }
      const origin = base.replace(/\/v1$/i, '');
      push(base + '/chat/completions');
      push(origin + '/v1/chat/completions');
      push(origin + '/api/chat');
      return list;
    },

    /* 2.9.1：插件 2.3.23 起要求带鉴权 token。本机/同一 Wi-Fi 下（原生 HTTP 不带 Origin）插件状态页会给出 token，
       这里自动取一次存成 API Key，老配置（以前不带 Key）更新插件后也能直接聊，不用手抄 */
    async _fetchLocalToken(base) {
      try {
        const origin = String(base || '').replace(/\/+$/, '').replace(/\/v1$/i, '').replace(/\/v1\/chat\/completions$/i, '');
        const r = await Bridge.http({ url: origin + '/', method: 'GET', headers: {}, timeout: 6000 });
        if (!r || (r.status | 0) !== 200) return '';
        const m = String(r.text || '').match(/id="xyTok"[^>]*>([A-Za-z0-9_\-]{16,})</);
        return m ? m[1] : '';
      } catch (e) { return ''; }
    },
    async _adoptToken(base) {
      const c = window.CFG;
      if (c.apiKey) return false;
      const tok = await this._fetchLocalToken(base);
      if (!tok) return false;
      c.apiKey = tok;
      try { window.CONFIG.save(); } catch (e) {}
      const inp = document.getElementById('apiKey');
      if (inp) inp.value = tok;
      return true;
    },

    /* 本地小模型采样：Qwen3 官方推荐值 + 重复/存在惩罚，防止复读（见 raw() 注释） */
    LOCAL_SAMPLING: { temperature: 0.75, top_p: 0.9, top_k: 30, repeat_penalty: 1.15, presence_penalty: 1.2 },
    LOCAL_NUDGE: { temperature: 0.85, top_p: 0.95, top_k: 40, repeat_penalty: 1.2, presence_penalty: 1.5 },
    LOCAL_NUDGE_TEXT: '\n【注意】直接回应用户最后一句的具体内容，用正常的一句或两句中文口语回答，要切题、别照抄上一句。',
    _localDegenerate(reply, prev) {
      const t = String(reply == null ? '' : reply).replace(/\s+/g, '');
      if (!t) return true;
      const core = t.replace(/[。.!！?？,，、~～…]/g, '');
      if (!core) return true;
      if (prev && t === String(prev).replace(/\s+/g, '')) return true;      // 和上一句一模一样
      if (core.length <= 1) return true;                                     // 只回「一。」「嗯。」这类单字
      if (t.length <= 6 && /^(.)\1+[。.!！?？]*$/.test(t)) return true;        // 「一一一」「。。。。」
      return false;
    },

    async raw(messages, useTools, opts) {
      const c = window.CFG;
      const local = this.isLocal();
      // 本地小模型（0.6B / 1.7B）：不发 tools（它不会用还容易吐乱码），回复上限压短一点。
      // 采样必须按 Qwen3 推荐的来（temp 0.6 / top_p 0.95 / top_k 20）+ 重复惩罚，
      // 否则 2.9.4 之前只有 temp 0.75，模型会每轮复读同一句、甚至只回「一。」（实测 0.6B/1.7B 都会）。
      const body = { model: c.apiModel, messages: messages, max_tokens: local ? 160 : 400, stream: false };
      if (local) {
        Object.assign(body, (opts && opts.sampling) || this.LOCAL_SAMPLING);
        if (opts && opts.nudge) {
          // 防复读重试：把提醒追加到 system 提示末尾（Qwen 模板只认开头那一条 system）
          body.messages = (messages || []).map((m, i) => i === 0 && m && m.role === 'system'
            ? { role: 'system', content: String(m.content || '') + this.LOCAL_NUDGE_TEXT } : m);
        }
      } else {
        body.temperature = 0.85;
        if (useTools && c.agentOn) { body.tools = this.tools(); body.tool_choice = 'auto'; }
      }
      const headers = { 'Content-Type': 'application/json' };
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;   // 不填就不带，本地 DSH/DSHA 一般不需要
      if (c.dshConv) { headers['X-Conversation-Id'] = c.dshConv; headers['X-Session-Id'] = c.dshConv; }
      // 探活/测试这类请求不该在会话列表里留下垃圾对话
      if (opts && opts.noStore) headers['X-No-Store'] = '1';

      let lastErr = null;
      let triedTok = false;
      for (const url of this.candidateUrls()) {
        let res = await Bridge.http({ url, method: 'POST', headers, body: JSON.stringify(body), timeout: 90000 });
        if (!res || res.status === 0) { lastErr = new Error('连不上 ' + url + (res && res.error ? '（' + res.error + '）' : '')); continue; }
        if ((res.status === 401 || res.status === 403) && !triedTok) {
          triedTok = true;
          const tok = (c.apiKey ? '' : await this._fetchLocalToken(url));
          if (tok) {
            c.apiKey = tok; headers['Authorization'] = 'Bearer ' + tok;
            try { window.CONFIG.save(); } catch (e) {}
            const inp = document.getElementById('apiKey'); if (inp) inp.value = tok;
            res = await Bridge.http({ url, method: 'POST', headers, body: JSON.stringify(body), timeout: 90000 });
          }
        }
        if (!res || res.status === 0) { lastErr = new Error('连不上 ' + url + (res && res.error ? '（' + res.error + '）' : '')); continue; }
        if (res.status === 401 || res.status === 403) throw new Error('这个接口要 Key（' + res.status + '）：在浏览器打开 ' + String(url).replace(/\/v1.*$/i, '') + '/ 复制插件状态页上的 token，填到「大脑 → API Key」再试');
        if ((c.apiKey || '') && headers['Authorization']) { /* 带上了自动取到的 token */ }
        const st = res.status | 0;
        if (st < 200 || st >= 300) {
          if (st === 404 || st === 405) { lastErr = new Error(url + ' 没这个接口（' + st + '）'); continue; }
          lastErr = new Error(url + ' 返回 HTTP ' + st); continue;
        }
        let data = null;
        try { data = JSON.parse(res.text); } catch (e) { lastErr = new Error(url + ' 返回的不是 JSON'); continue; }
        if (data && data.error) throw new Error((data.error && data.error.message) || JSON.stringify(data.error));
        const ch = (data.choices && data.choices[0]) || null;
        const raw = ch && (ch.message || ch.delta) || data.message || {};
        // 正文可能在 content，也可能在 reasoning_content（推理模型 content 常是 null）
        let txt = raw.content ?? raw.reasoning_content ?? data.response ?? data.content ?? '';
        if (typeof txt === 'string') {
          // Qwen3 偶尔还是会漏出思考标签：整段 <think>…</think> 或开头孤零零的 </think> 都去掉
          txt = txt.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^\s*<\/think>\s*/i, '').trim();
        }
        const msg = (typeof txt === 'string' ? txt.trim() : '')
          ? { role: 'assistant', content: typeof txt === 'string' ? txt : String(txt), tool_calls: raw.tool_calls }
          : null;
        if (!msg) { lastErr = new Error(url + ' 的返回里没找到回复'); continue; }
        c.apiOkUrl = url; try { window.CONFIG.save(); } catch (e) {}
        return msg;
      }
      throw lastErr || new Error('没有可用接口');
    },

    /* 设置里的「测试连接」：并发探所有候选路径，边出结果边显示 */
    async probe(onLine) {
      const c = window.CFG;
      const TT = (x) => (window.I18N && typeof I18N.t === 'function') ? I18N.t(x) : x;
      const body = { model: c.apiModel || 'x', messages: [{ role: 'user', content: 'ping' }], max_tokens: 16, stream: false };
      const base = String(c.apiBase || '').trim();
      if (!base) { const m = ['还没填接口地址：先在上面填 http://127.0.0.1:8000 这种']; if (onLine) onLine(m); return m; }
      if (!c.apiKey) { if (await this._adoptToken(base)) onLine && onLine(['插件开了鉴权：已自动取到本机 token 存为 API Key ✓']); }
      const headers = { 'Content-Type': 'application/json' };
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;
      const urls = this.candidateUrls();
      const results = new Array(urls.length).fill('');
      const flush = () => { if (onLine) onLine(results.filter(Boolean)); };
      let anyOk = false, anyAuth = false;
      await Promise.all(urls.map(async (url, i) => {
        let line = url + ' → ';
        const t0 = Date.now();
        try {
          const res = await Bridge.http({ url, method: 'POST', headers, body: JSON.stringify(body), timeout: 8000 });
          const ms = Date.now() - t0;
          if (!res || res.status === 0) { line += TT('连不上') + '（' + ((res && res.error) || TT('端口没开/地址不对')) + '）'; }
          else {
            if ((res.status | 0) === 200) {
              let ok = false;
              try { const d = JSON.parse(res.text); ok = !!(d.choices || d.message || d.response || d.content); } catch (e) {}
              line += ok ? (TT('✅ 通 ·') + ' ' + ms + 'ms') : TT(TT('200 但不是对话接口'));
              if (ok) { c.apiOkUrl = url; anyOk = true; }
            } else if (res.status === 401 || res.status === 403) { line += TT('要鉴权') + '（HTTP ' + res.status + '）'; anyAuth = true; }
            else if (res.status === 404 || res.status === 405) line += TT('这个路径没接口（忽略就行）');
            else line += 'HTTP ' + res.status;
          }
        } catch (e) { line += TT('出错：') + e.message; }
        results[i] = line;
        flush();
      }));
      // 2.9.2：填的地址整个连不上（例如卸载重装后留下的 127.0.0.1:8080 旧预设，可插件其实在 8000），
      // 顺手扫一下本机/同网段的插件和 DSH，找到就直接切过去再测一次，别让用户自己猜端口
      if (!anyOk && !anyAuth) {
        const d = await this.discover(m => { results.push(TT('（自动找）') + m); flush(); });
        if (d && d.ok) {
          if (onLine) onLine(results.slice());
          try {
            const c2 = window.CFG;
            const h2 = { 'Content-Type': 'application/json' };
            if (c2.apiKey) h2['Authorization'] = 'Bearer ' + c2.apiKey;
            const urls2 = this.candidateUrls();
            const res2 = [];
            for (const url of urls2) {
              let line = url + ' → ';
              try {
                const res = await Bridge.http({ url, method: 'POST', headers: h2, body: JSON.stringify(body), timeout: 8000 });
                if (!res || res.status === 0) line += TT('连不上') + '（' + ((res && res.error) || TT('端口没开/地址不对')) + '）';
                else if ((res.status | 0) === 200) {
                  let ok = false;
                  try { const dd = JSON.parse(res.text); ok = !!(dd.choices || dd.message || dd.response || dd.content); } catch (e) {}
                  line += ok ? TT('✅ 通（已自动切到这个地址）') : TT('200 但不是对话接口');
                  if (ok) c2.apiOkUrl = url;
                } else if (res.status === 401 || res.status === 403) { line += TT('要鉴权') + '（HTTP ' + res.status + '）'; anyAuth = true; }
                else line += 'HTTP ' + res.status;
              } catch (e) { line += TT('出错：') + e.message; }
              res2.push(line);
            }
            results.push(...res2);
            flush();
          } catch (e) {}
        }
      }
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
        // 2.9.2：一律用「我们是从哪个 host:port 探到它的」拼地址。插件自报的 base 在局域网/0.0.0.0 时是它自己眼里的 127.0.0.1，
        // 手机照着填就变成连手机自己（就是之前「自动找 DSH 后连 127.0.0.1:8080 连不上」的坑）。
        window.CFG.apiBase = base + '/v1';
        if (pet.info.model) window.CFG.apiModel = pet.info.model;
        window.CFG.apiKey = '';
        window.CFG.apiOkUrl = '';
        window.CFG.preset = 'dsh';
        let tok = '';
        if (pet.info.auth_required) {
          const r0 = await Bridge.http({ url: base + '/', method: 'GET', headers: {}, timeout: 1500 });
          if (r0 && (r0.status | 0) === 200) { const m = String(r0.text || '').match(/id="xyTok"[^>]*>([A-Za-z0-9_\-]{16,})</); if (m) tok = m[1]; }
          if (!tok) tok = await this._fetchLocalToken(base);
          if (tok) window.CFG.apiKey = tok;
        }
        try { window.CONFIG.save(); } catch (e) {}
        say('✅ 找到小鱼插件：' + base + '（模型 ' + (window.CFG.apiModel || '未知') + (tok ? '，已带上鉴权 token' : '') + '）');
        return { ok: true, kind: 'plugin', base: base, token: tok, lines: found };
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
        const isLocalModel = o.port === 18082 || ids.indexOf('xiaoyu-local') >= 0;
        window.CFG.apiBase = 'http://' + o.host + ':' + o.port + '/v1';
        if (ids.length) window.CFG.apiModel = ids[0];
        window.CFG.apiKey = ''; window.CFG.apiOkUrl = '';
        window.CFG.preset = isLocalModel ? 'local' : 'custom';
        if (isLocalModel) {
          const _lmn = (window.LocalModel && LocalModel.modelName) ? LocalModel.modelName() : '本地小模型';
          window.CFG.acctLabel = '本地模型 · ' + _lmn + '（本机运行）';
          try { window.__renderEps && window.__renderEps(); } catch (e) {}
        }
        try { window.CONFIG.save(); } catch (e) {}
        say(isLocalModel ? ('✅ 找到本地小模型（本机运行 · 不联网）：127.0.0.1:' + o.port)
                         : ('✅ 找到 OpenAI 兼容服务：127.0.0.1:' + o.port + '，模型 ' + (ids[0] || '需手填')));
        return { ok: true, kind: isLocalModel ? 'localmodel' : 'openai', lines: found };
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

      // 第四优先：本机没有再扫同网段——电脑找手机上的 DSHA、手机找电脑上的 DSH 都走这里
      say('本机没扫到，接着扫同网段里另一台设备…');
      const lan = await this.scanLan(m => say(m));
      if (lan && lan.ok && lan.best) {
        const b = lan.best;
        window.CFG.apiBase = b.base || ('http://' + b.host + ':' + b.port + '/v1');
        window.CFG.apiModel = b.model || window.CFG.apiModel;
        window.CFG.apiKey = b.token || ''; window.CFG.apiOkUrl = '';
        window.CFG.preset = 'dsh';
        try { window.CONFIG.save(); } catch (e) {}
        say('✅ 已接上另一台设备：' + b.host + ':' + b.port + '（' + b.label + '）');
        return { ok: true, kind: 'lan', base: window.CFG.apiBase, lines: found };
      }

      say('❌ 本机和同网段都没扫到。装一下「小鱼 DSH 插件」（GitHub 上是 dsh-plugin-xiaoyu），或者直接在接口地址里填对方 IP:端口。');
      return { ok: false, lines: found };
    },

    /* ================= 接入：DeepSeek 账号 / 手机 DSHA / 电脑 DSH ================= */

    DEEPSEEK_API: 'https://api.deepseek.com',

    /** 各家的默认端口，按命中概率排序 */
    PORTS_LOCAL: [8000, 8080, 18082, 8001, 11434, 1234, 3001, 5000, 9000, 18080, 7860],
    PORTS_LAN: [8000, 8080, 8001],

    /** 会话接口的候选地址：有的端点根是 host:port，有的直接给到 /v1 */
    convUrls(base) {
      const b = String(base || '').replace(/\/+$/, '');
      if (!b) return [];
      const out = [];
      const add = u => { if (u && out.indexOf(u) < 0) out.push(u); };
      add(b + '/conversations');
      if (/\/v1$/i.test(b)) add(b.replace(/\/v1$/i, '') + '/conversations');
      else add(b + '/v1/conversations');
      return out;
    },

    /** 拉对话列表：多路径依次试，兼容电脑 DSH 插件、手机 DSHA、自建服务 */
    async convList(base, timeout) {
      const urls = this.convUrls(base);
      if (!urls.length) return { ok: false, arr: [], err: '接口地址是空的' };
      const c = window.CFG;
      const headers = {};
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;
      let lastErr = '';
      for (const u of urls) {
        const r = await Bridge.http({ url: u, method: 'GET', headers, timeout: timeout || 10000 });
        if (!r || r.status === 0) { lastErr = '连不上 ' + u; continue; }
        if ((r.status | 0) >= 400) { lastErr = 'HTTP ' + r.status; continue; }
        let j = null; try { j = JSON.parse(r.text); } catch (e) { lastErr = '返回不是 JSON'; continue; }
        const a = Array.isArray(j) ? j : (j.data || j.conversations || j.items || j.sessions || []);
        if (!Array.isArray(a)) { lastErr = '返回里没有对话数组'; continue; }
        const arr = a.map(x => ({
          id: String(x.id || x.conversation_id || x.sessionId || x.session_id || x.uuid || x.key || ''),
          title: x.title || x.name || x.summary || x.preview || '',
          source: x.source || ''
        })).filter(x => x.id);
        return { ok: true, arr, url: u, hint: (j && j.hint) || '' };
      }
      return { ok: false, arr: [], err: lastErr || '没有可用的会话接口' };
    },

    /** 手填 session / conversation id 自动识别：先列表匹配，再单条查，认出标题就算识别成功 */
    async resolveConv(base, raw) {
      const id = String(raw || '').trim();
      if (!id) return { ok: true, id: '', title: '', how: 'empty' };
      const c = window.CFG;
      const headers = {};
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;

      const hit0 = (c.convList || []).find(x => x.id === id || String(x.title || '').trim() === id);
      if (hit0) return { ok: true, id: hit0.id, title: hit0.title || hit0.id, how: 'cache' };

      const L = await this.convList(base, 8000);
      if (L.ok) {
        const f = L.arr.find(x => x.id === id || String(x.title || '').trim() === id);
        if (f) {
          c.convList = L.arr; try { window.CONFIG.save(); } catch (e) {}
          return { ok: true, id: f.id, title: f.title || f.id, how: 'list' };
        }
        if (id.length >= 6) {
          const p = L.arr.filter(x => x.id.indexOf(id) >= 0 || String(x.title || '').indexOf(id) >= 0);
          if (p.length === 1) {
            c.convList = L.arr; try { window.CONFIG.save(); } catch (e) {}
            return { ok: true, id: p[0].id, title: p[0].title || p[0].id, how: 'fuzzy' };
          }
        }
      }
      for (const u of this.convUrls(base)) {
        const r = await Bridge.http({ url: u + '/' + encodeURIComponent(id), method: 'GET', headers, timeout: 6000 });
        if (!r || r.status === 0 || (r.status | 0) >= 400) continue;
        let j = null; try { j = JSON.parse(r.text); } catch (e) { continue; }
        if (j && (j.id || j.conversation_id || j.title)) {
          return { ok: true, id: j.id || j.conversation_id || id,
                   title: j.title || j.name || j.summary || id, how: 'single' };
        }
      }
      return { ok: false, id, title: '', how: 'none', err: (L.err || '这个 ID 在当前端点里查不到') };
    },

    acct: null,   // {label, balance, currency, available, at}

    /** 统一写配置：地址、模型、Key、预设一起落盘，并把端点登记进端点表 */
    applyEndpoint(o) {
      const c = window.CFG;
      c.dsKey = c.dsKey || '';
      if (o.base) c.apiBase = String(o.base).replace(/\/+$/, '');
      if (o.model) c.apiModel = o.model;
      // DeepSeek 的 Key 单独存一份，切到本机端点再切回来不用重填
      if (/api\.deepseek\.com/i.test(c.apiBase)) {
        c.dsKey = o.key || c.dsKey || '';
        c.apiKey = c.dsKey;
      } else {
        c.apiKey = o.key || '';
      }
      if (o.preset) c.preset = o.preset;
      c.apiOkUrl = '';
      c.convMap = c.convMap || {};
      c.endpoints = c.endpoints || [];
      const k = window.CONFIG.epKey(c.apiBase);
      const ex = c.endpoints.find(e => e.key === k);
      if (ex) {
        if (o.label) ex.label = o.label;
        ex.base = c.apiBase; ex.model = c.apiModel;
        if (o.preset) ex.kind = o.preset;
      } else {
        c.endpoints.unshift({ key: k, label: o.label || c.apiBase, base: c.apiBase,
                              model: c.apiModel, kind: o.preset || '', conv: c.convMap[k] || '' });
      }
      // 切端点时换回它自己的对话绑定，不串台
      c.dshConv = o.conv !== undefined ? o.conv : (c.convMap[k] || '');
      if (o.probe) this.lastProbe = o.probe;
      try { window.CONFIG.save(); } catch (e) {}
      // 立刻重画「当前接的是谁」和端点列表，别让用户以为没接上
      try { window.__renderEps && window.__renderEps(); } catch (e) {}
      try { window.__syncAcct && window.__syncAcct(); } catch (e) {}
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
        // 注意：插件自报的 base 里的主机名是它自己看到的（局域网时会是 127.0.0.1），
        // 手机照着填就会连到手机自己身上。这里一律用"我们是从哪儿探到它的"来拼。
        let tok = '';
        if (pi.auth_required) {
          const r0 = await Bridge.http({ url: base + '/', method: 'GET', headers: {}, timeout: to });
          if (r0 && (r0.status | 0) === 200) { const m = String(r0.text || '').match(/id="xyTok"[^>]*>([A-Za-z0-9_\-]{16,})</); if (m) tok = m[1]; }
        }
        return {
          ok: true, kind: 'plugin', base: 'http://' + host + ':' + port + '/v1',
          token: tok, auth_required: !!pi.auth_required,
          model: pi.model || 'deepseek-chat', host, port, label: pi.name || '小鱼 DSH 插件',
          plugin_version: pi.version || '', client_version: pi.client_version || '',
          upstream: pi.upstream || '',
          upstream_ok: pi.upstream_ok === true,
          upstream_model: pi.upstream_model || '',
          upstream_reason: pi.upstream_reason || (pi.upstream ? '' : 'no_upstream'),
        };
      }
      // 2) OpenAI 兼容（DSH / DSHA / LM Studio / vLLM）
      const ms = await getJson(base + '/v1/models');
      if (ms && (ms.data || ms.models)) {
        const ids = (ms.data || ms.models || []).map(m => m.id || m.name).filter(Boolean);
        if (port === 18082 || ids.indexOf('xiaoyu-local') >= 0) {
          return { ok: true, kind: 'localmodel', base: base + '/v1', model: 'xiaoyu-local',
                   host, port, models: ids, label: '本地小模型（本机运行）' };
        }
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

    /* ---------- 跨网络：用 6 位配对码连家里的电脑 ----------
       电脑端插件起一条免费隧道，把公网地址挂到短码上；
       这边只要输码就能查到地址，不管在什么网络下。 */
    async pairByCode(code, onLine) {
      const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c.length !== 6) return { ok: false, msg: '配对码是 6 位' };
      const say = m => { if (onLine) onLine(m); };
      say('正在查配对码 ' + c + ' …');
      const r = await Bridge.http({
        url: 'https://ntfy.sh/xiaoyu-' + c + '/json?poll=1&since=all',
        method: 'GET', headers: {}, timeout: 12000
      });
      if (!r || r.status === 0) return { ok: false, msg: '查码失败，先看看手机有没有网' };
      if ((r.status | 0) < 200 || (r.status | 0) >= 300) return { ok: false, msg: '查询失败（HTTP ' + r.status + '）' };

      const lines = String(r.text || '').split('\n').filter(Boolean);
      let url = '', tok = '';
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const j = JSON.parse(lines[i]);
          if (j && j.event === 'message' && j.message) {
            const msg = String(j.message).trim();
            if (msg[0] === '{') { try { const o = JSON.parse(msg); if (o && o.u) { url = String(o.u).trim(); tok = String(o.t || ''); break; } } catch (e) {} }
            url = msg; break;
          }
        } catch (e) {}
      }
      if (!url) return { ok: false, msg: '这个码没找到地址。电脑上的插件没开，或者码输错了。' };
      if (!/^https?:\/\//i.test(url)) return { ok: false, msg: '码里的地址不对：' + url.slice(0, 40) };

      const base = url.replace(/\/+$/, '');
      say('找到地址：' + base + '，正在握手…');
      let model = '';
      const info = await Bridge.http({ url: base + '/pet/info', method: 'GET', headers: {}, timeout: 12000 });
      if (info && (info.status | 0) >= 200 && (info.status | 0) < 300) {
        try { const j = JSON.parse(info.text); model = j.model || ''; } catch (e) {}
        say('通道通了，模型 ' + (model || '未知'));
        if (tok) say('已自动带上这台电脑的鉴权 token');
      } else {
        say('地址找到了但连不通，电脑上的隧道可能刚断，让插件重开一下。');
        return { ok: false, msg: '地址找到了但连不通' };
      }

      // 2.3.23：配对消息里带了 token 就直接作为 API Key 存上；老插件没 token 则留空
      this.applyEndpoint({ base: base, model: model || 'deepseek-chat', key: tok, preset: 'dsh',
                           label: '外面的电脑 · 码 ' + c });
      return { ok: true, base: base, model: model };
    },

    /* ---------- 一键接入：手机 DSHA → 电脑 DSH → 提示 ---------- */
    async autoConnect(onLine) {
      const lines = [];
      const say = m => { lines.push(m); if (onLine) onLine(lines.slice()); };

      const local = await this.scanLocal(m => { lines.push(m); if (onLine) onLine(lines.slice()); });
      if (local.ok) {
        const kl = local.best.kind;
        this.applyEndpoint({ base: local.best.base, model: local.best.model, key: local.best.token || '',
                             preset: kl === 'ollama' ? 'ollama' : (kl === 'localmodel' ? 'local' : 'dsha'),
                             label: kl === 'localmodel' ? ('本地模型 · ' + ((window.LocalModel && LocalModel.modelName) ? LocalModel.modelName() : '本地小模型') + '（本机运行）') : ('手机本机 · ' + local.best.label) });
        say(kl === 'localmodel' ? '👉 已经接到本机本地小模型（离线跑，不联网）。' : '👉 已经接到手机上，直接能用。');
        return { ok: true, where: 'phone', best: local.best, lines };
      }

      const lan = await this.scanLan(m => { lines.push(m); if (onLine) onLine(lines.slice()); });
      if (lan.ok) {
        this.applyEndpoint({ base: lan.best.base, model: lan.best.model, key: lan.best.token || '', preset: 'dsh',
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

      // 本地小模型：历史里混进过复读的坏回答（比如「一。」）会把它越带越歪，发请求前先剔掉
      const historyForLocal = () => this.history.slice(-10).filter(m => !(m.role === 'assistant' && this._localDegenerate(m.content, '')));
      const hist = this.isLocal() ? historyForLocal() : this.history.slice(-10);
      const msgs = [{ role: 'system', content: this.sysPrompt() }]
        .concat(hist)
        .concat([{ role: 'user', content: text }]);

      if (this.halted) return { text: '已经急停了。点一下角落的「继续」我再动手。', halted: true };

      try {
        let msg = await this.raw(msgs, true, { noStore: !!(opts && opts.noStore) });
        let guard = 0;
        while (msg && msg.tool_calls && msg.tool_calls.length && guard++ < 3) {
          msgs.push(msg);
          for (const tc of msg.tool_calls) {
            let args = {};
            try { args = JSON.parse(tc.function.arguments || '{}'); } catch (e) {}
            const out = this.halted ? '已急停，未执行。' : await this.runTool(tc.function.name, args);
            msgs.push({ role: 'tool', tool_call_id: tc.id, content: String(out) });
          }
          if (this.halted) break;
          msg = await this.raw(msgs, true, { noStore: !!(opts && opts.noStore) });
        }
        let reply = (msg && msg.content || '').trim();
        // 本地小模型防退化：只回「一。」这种单字、或在重复上一句 → 清掉历史里的坏回答再试一次
        if (reply && this.isLocal()) {
          const prev = hist.filter(m => m.role === 'assistant').slice(-1)[0];
          const prevTxt = prev ? prev.content : '';
          if (this._localDegenerate(reply, prevTxt)) {
            try {
              const retryMsgs = [{ role: 'system', content: this.sysPrompt() }]
                .concat(historyForLocal()).concat([{ role: 'user', content: text }]);
              const m2 = await this.raw(retryMsgs, true, { noStore: !!(opts && opts.noStore), nudge: true, sampling: this.LOCAL_NUDGE });
              const r2 = (m2 && m2.content || '').trim();
              if (r2 && (!this._localDegenerate(r2, prevTxt) || r2.length > reply.length)) reply = r2;
            } catch (e2) {}
          }
        }
        if (!reply) reply = this.offline(text);
        this.history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
        if (this.history.length > 24) this.history = this.history.slice(-24);
        this.lastErr = '';
        return { text: reply };
      } catch (e) {
        // 本地小模型：App 重启后引擎还没拉起来时，自动再拉一次并重试（不劳用户去点）
        if (this.isLocal() && !opts._localRetried && window.LocalModel && window.LocalModel.autoStart) {
          try {
            const st = await window.LocalModel.autoStart();
            if (st && st.ok) return await this.chat(text, Object.assign({}, opts, { _localRetried: true }));
          } catch (e2) {}
        }
        this.lastErr = e.message;
        if (this.isLocal()) return { text: '本地模型没起来（' + e.message + '）。去「设置 → 大脑 → 本地小模型」点「启用本地小模型」试试。', error: true };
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

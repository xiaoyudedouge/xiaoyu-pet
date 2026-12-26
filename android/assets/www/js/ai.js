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
          case 'get_time': return new Date().toLocaleString('zh-CN');
          case 'calc': return String(safeCalc(args.expression));
        }
      } catch (e) { return '工具失败：' + e.message; }
      return '未知工具';
    },

    async raw(messages, useTools) {
      const c = window.CFG;
      const body = {
        model: c.apiModel,
        messages: messages,
        temperature: 0.85,
        max_tokens: 400,
        stream: false
      };
      if (useTools && c.agentOn) { body.tools = this.tools(); body.tool_choice = 'auto'; }
      const headers = { 'Content-Type': 'application/json' };
      if (c.apiKey) headers['Authorization'] = 'Bearer ' + c.apiKey;
      if (c.dshConv) { headers['X-Conversation-Id'] = c.dshConv; headers['X-Session-Id'] = c.dshConv; }
      const url = c.apiBase.replace(/\/+$/, '') + '/chat/completions';
      const res = await Bridge.http({ url, method: 'POST', headers, body: JSON.stringify(body), timeout: 90000 });
      if (!res || res.status === 0) throw new Error('连不上接口（' + (res && res.error || '网络错误') + '）');
      let data; try { data = JSON.parse(res.text); } catch (e) { throw new Error('返回不是 JSON：' + (res.text || '').slice(0, 120)); }
      if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
      const choice = data.choices && data.choices[0];
      if (!choice) throw new Error('接口没给回复');
      return choice.message;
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

  window.AI = AI;
})();

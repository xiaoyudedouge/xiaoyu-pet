/* 公益标签页：真实存在的公益主题与倡议 + 来源国家/地区标注 + 原创配图。
   文案为本项目原创表述，主题方向来自公开公益倡导；配图为 AI 原创，不复制第三方广告。 */
(function () {
  const T = (s, ...a) => (window.I18N && I18N.t) ? I18N.t(s, ...a) : s;

  const ITEMS = [
    {
      img: 'assets/gongyi/anti_fraud.png',
      title: '陌生链接别乱点，转账之前先求证',
      body: '刷单返利、冒充客服、低价卖装备，十有八九是骗局。凡是让你转账、给验证码、点陌生链接的，先停下来问一句「为什么」。',
      region: '中国',
      tag: '反诈骗 / 网络安全',
    },
    {
      img: 'assets/gongyi/anti_fraud.png',
      title: '密码别用同一个，重要账号开双重验证',
      body: '弱密码是全球账号被盗的头号原因。给邮箱、支付、游戏账号开两步验证；公共 Wi-Fi 下别登录银行和支付。',
      region: '全球',
      tag: '网络安全',
    },
    {
      img: 'assets/gongyi/eco.png',
      title: '垃圾分一分，环境美十分',
      body: '可回收、有害、厨余、其他，分开投放；随手关灯、空调别开太冷。省下的每一度电，都是给未来攒的。',
      region: '中国',
      tag: '环保 / 节能 / 垃圾分类',
    },
    {
      img: 'assets/gongyi/eco.png',
      title: '少用一次性，随手关灯省电',
      body: '自带杯、拒吸管、少点过度包装；离家随手关灯拔插头。很多国家都在推「减塑」，从今天这一杯开始。',
      region: '日本',
      tag: '环保 / 节能',
    },
    {
      img: 'assets/gongyi/fire.png',
      title: '出门查火源，通道不堵塞',
      body: '离家前检查燃气和插座；楼道、安全出口别堆杂物，电动车不进楼充电。发现火情先逃生，再报警。',
      region: '中国',
      tag: '消防 / 交通安全',
    },
    {
      img: 'assets/gongyi/elderly.png',
      title: '对老人多点耐心，对孩子多点陪伴',
      body: '教家里老人用手机防诈骗，陪弟弟妹妹一起玩。骑车戴头盔、过马路别看手机；你的一点用心，是别人一天的安心。',
      region: '全球',
      tag: '敬老 / 未成年人保护',
    },
    /* 联合国议题：附多语言提示 + 适用国家/地区提示 */
    {
      img: 'assets/gongyi/gender.png',
      title: '性别平等，从尊重开始',
      body: '联合国妇女署自 2014 年发起的「HeForShe」行动：男女并肩争取同工同酬、同校同机会、家务一起分担。遇到性别歧视，别沉默。',
      region: '联合国',
      tag: '性别平等 / 妇女权益',
      langs: '中文 · English · Français · Español · العربية · Русский',
      scope: '全球 · 193 个会员国',
    },
    {
      img: 'assets/gongyi/eco.png',
      title: '海洋没有边界，塑料也没有',
      body: '联合国环境规划署（UNEP）世界环境日主题「#BeatPlasticPollution（战胜塑料污染）」：自带水杯、拒绝过度包装、做好回收。塑料进了海，最后会回到餐桌。',
      region: '联合国',
      tag: '环保 / 海洋保护',
      langs: '中文 · English · Français · Español · العربية · Русский',
      scope: '全球 · 193 个会员国',
    },
    {
      img: 'assets/gongyi/food.png',
      title: '一粥一饭，来之不易',
      body: '联合国世界粮食计划署（WFP）推动的「零饥饿（Zero Hunger）」目标：全球仍有数亿人吃不饱。按需点餐、不浪费一口饭，就是最实在的公益。',
      region: '联合国',
      tag: '节约粮食 / 零饥饿',
      langs: '中文 · English · Français · Español · العربية · Русский',
      scope: '全球 · 193 个会员国',
    },
  ];

  let idx = 0;
  let timer = null;
  let msgKey = '';

  /* ---------- 官方公益平台跳转：链接存配置（CFG.gongyiUrl），不写死 ---------- */
  const DEFAULT_URL = 'https://gongyi.qq.com/';
  function cleanUrl(u) {
    const s = String(u || '').trim();
    if (!/^https?:\/\//i.test(s)) return '';
    try { const x = new URL(s); return x.hostname ? x.href : ''; } catch (e) { return ''; }
  }
  function getUrl() {
    const c = window.CFG || {};
    return cleanUrl(c.gongyiUrl) || DEFAULT_URL;
  }
  function hostOf(u) {
    try { return new URL(u).host; } catch (e) { return String(u || ''); }
  }
  function showMsg(key) {
    msgKey = key || '';
    const m = document.getElementById('gyUrlMsg');
    if (m) m.textContent = msgKey ? T(msgKey) : '';
  }
  function renderConfirm() {
    const box = document.getElementById('gyConfirm');
    if (!box || box.classList.contains('hidden')) return;
    const title = document.getElementById('gyConfirmTitle');
    const ask = document.getElementById('gyConfirmAsk');
    if (title) title.textContent = T('即将前往：') + hostOf(getUrl());
    if (ask) ask.textContent = T('本应用不经手任何善款，捐款直接给该平台。') + T('确认前往？');
  }

  function render() {
    const it = ITEMS[idx];
    const img = document.getElementById('gyImg');
    const tag = document.getElementById('gyTag');
    const title = document.getElementById('gyTitle');
    const body = document.getElementById('gyBody');
    const region = document.getElementById('gyRegion');
    const dots = document.getElementById('gyDots');
    if (!img) return;
    img.src = it.img;
    img.alt = T(it.title);
    tag.textContent = T(it.tag);
    title.textContent = T(it.title);
    body.textContent = T(it.body);
    const sep = (window.I18N && I18N.code === 'en') ? ': ' : '：';
    region.textContent = T('来源') + sep + T(it.region);
    const meta = document.getElementById('gyMeta');
    if (meta) {
      meta.innerHTML = '';
      if (it.langs) {
        const l = document.createElement('div');
        l.className = 'gongyi-meta-line';
        l.textContent = T('语言') + sep + it.langs;
        meta.appendChild(l);
      }
      if (it.scope) {
        const l = document.createElement('div');
        l.className = 'gongyi-meta-line';
        l.textContent = T('适用国家/地区') + sep + T(it.scope);
        meta.appendChild(l);
      }
    }
    if (dots) {
      dots.innerHTML = '';
      ITEMS.forEach((_, i) => {
        const d = document.createElement('i');
        d.className = 'dot' + (i === idx ? ' on' : '');
        d.addEventListener('click', () => { idx = i; render(); restartAuto(); });
        dots.appendChild(d);
      });
    }
  }

  function next() { idx = (idx + 1) % ITEMS.length; render(); }
  function prev() { idx = (idx - 1 + ITEMS.length) % ITEMS.length; render(); }

  function restartAuto() {
    clearInterval(timer);
    timer = setInterval(next, 6500);
  }

  function bind() {
    const p = document.getElementById('gyPrev');
    const n = document.getElementById('gyNext');
    if (p) p.addEventListener('click', () => { prev(); restartAuto(); });
    if (n) n.addEventListener('click', () => { next(); restartAuto(); });

    const go = document.getElementById('gyGo');
    const box = document.getElementById('gyConfirm');
    const ok = document.getElementById('gyOk');
    const cancel = document.getElementById('gyCancel');
    const urlInput = document.getElementById('gyUrl');
    const urlSave = document.getElementById('gyUrlSave');

    if (urlInput) {
      urlInput.value = getUrl();
      urlInput.addEventListener('input', () => { if (msgKey) showMsg(''); });
    }
    if (go && box) {
      go.addEventListener('click', () => {
        if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        renderConfirm();
      });
    }
    if (cancel && box) cancel.addEventListener('click', () => box.classList.add('hidden'));
    if (ok && box) {
      ok.addEventListener('click', () => {
        const url = getUrl();
        box.classList.add('hidden');
        try {
          if (window.Bridge && Bridge.openUrl) Bridge.openUrl(url);
          else window.open(url, '_blank');
        } catch (e) {}
      });
    }
    if (urlSave && urlInput) {
      urlSave.addEventListener('click', () => {
        const u = cleanUrl(urlInput.value);
        if (!u) { showMsg('链接无效，需以 http:// 或 https:// 开头'); return; }
        if (!window.CFG) window.CFG = {};
        window.CFG.gongyiUrl = u;
        urlInput.value = u;
        try { if (window.CONFIG && CONFIG.save) CONFIG.save(); } catch (e) {}
        showMsg('链接已保存');
      });
    }

    render();
    restartAuto();
  }

  window.XY_GONGYI = { render, next, prev, items: ITEMS, getUrl };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else setTimeout(bind, 60);

  window.addEventListener('langchange', () => { render(); renderConfirm(); showMsg(msgKey); });
})();

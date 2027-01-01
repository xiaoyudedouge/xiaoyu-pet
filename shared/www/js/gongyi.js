/* 公益标签页：真实存在的公益主题与倡议 + 来源国家/地区标注 + 原创配图。
   文案为本项目原创表述，主题方向来自公开公益倡导；配图为 AI 原创，不复制第三方广告。 */
(function () {
  const T = (s, ...a) => (window.I18N && I18N.t) ? I18N.t(s, ...a) : s;

  const BUILTIN = [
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

  let ITEMS = BUILTIN;

  let idx = 0;
  let timer = null;
  let msgKey = '';


  /* ===== 远端公益清单：Ed25519 验签 + 缓存 + 备用镜像 + 字段白名单 + min_version 防降级 =====
     拉不到 / 验不过 / 超时都退回缓存，再没有就用内置那 9 条。每天最多拉一次。 */
  // 2.9.0：版本号不再手写，由 scripts/stamp-version.mjs 从 windows/package.json 生成到 js/version.js
  const APP_VERSION = (window.XY_APP_VERSION || '0.0.0');
  const ADS_KEY = 'xiaoyu.pet.ads.v1';
  const ADS_PUB = 'MCowBQYDK2VwAyEAVjnImahu1++ifIYYE+c3AzhusCTGZgSWE3gNZ/d7Zfg=';
  const ADS_SOURCES = [
    'https://raw.githubusercontent.com/xiaoyudedouge/xiaoyu-pet/main/gongyi/ads.json',
    'https://cdn.jsdelivr.net/gh/xiaoyudedouge/xiaoyu-pet@main/gongyi/ads.json',
  ];
  const ADS_TTL = 24 * 3600 * 1000;
  const ADS_MAX = 128 * 1024;
  const ADS_TIMEOUT = 8000;
  const ADS_HOSTS = ['raw.githubusercontent.com', 'cdn.jsdelivr.net'];
  const IMG_LOCAL = /^assets\/gongyi\/[a-z0-9_-]+\.(png|jpg|jpeg)$/i;

  function canonical(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  function b64bytes(str) {
    const bin = atob(String(str || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function verifyAds(payload, sig) {
    try {
      if (!window.nacl || !nacl.sign || !nacl.sign.detached) return false;
      const sigB = b64bytes(sig);
      if (sigB.length !== 64) return false;
      const pubAll = b64bytes(ADS_PUB);
      const pub = pubAll.slice(pubAll.length - 32);
      return nacl.sign.detached.verify(new TextEncoder().encode(canonical(payload)), sigB, pub);
    } catch (e) { return false; }
  }
  function verCmp(a, b) {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
    return 0;
  }
  function cleanImg(u) {
    const s = String(u || '').trim();
    if (IMG_LOCAL.test(s)) return s;
    if (!/^https:\/\//i.test(s) || /\.svg(\?|#|$)/i.test(s)) return '';
    try { const x = new URL(s); return ADS_HOSTS.includes(x.hostname.toLowerCase()) ? x.href : ''; } catch (e) { return ''; }
  }
  function cleanItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const g = (k, n) => { const v = raw[k]; return typeof v === 'string' ? v.trim().slice(0, n) : ''; };
    const it = { img: cleanImg(raw.img), title: g('title', 80), body: g('body', 300), region: g('region', 20), tag: g('tag', 40), langs: g('langs', 160), scope: g('scope', 40) };
    if (!it.img || !it.title || !it.body || !it.tag) return null;
    return it;
  }
  function acceptPayload(p) {
    if (!p || typeof p !== 'object') return null;
    if (p.min_version && verCmp(APP_VERSION, p.min_version) < 0) return null; // 老版本拒收新格式
    const list = (Array.isArray(p.items) ? p.items : []).map(cleanItem).filter(Boolean).slice(0, 30);
    return list.length ? list : null;
  }
  function applyAds(list) {
    if (!list || !list.length) return;
    ITEMS = list;
    if (idx >= ITEMS.length) idx = 0;
    render();
  }
  function readAdsCache() {
    try {
      const j = JSON.parse(localStorage.getItem(ADS_KEY) || 'null');
      if (j && j.payload && verifyAds(j.payload, j.sig)) return j;
    } catch (e) { /* 缓存坏了当没有 */ }
    return null;
  }
  function writeAdsCache(j) { try { localStorage.setItem(ADS_KEY, JSON.stringify(j)); } catch (e) { /* 忽略 */ } }

  async function loadRemote() {
    try { if (window.Bridge && typeof Bridge.isOfficial === 'function' && !Bridge.isOfficial()) return; } catch (e) { /* 忽略 */ }
    const cache = readAdsCache();
    const now = Date.now();
    if (cache) {
      const ok = acceptPayload(cache.payload);
      if (ok) applyAds(ok);
      if (now - (cache.fetchedAt || 0) < ADS_TTL) return; // 今天已经拉过
    }
    for (const base of ADS_SOURCES) {
      let res = null;
      const ctrl = new AbortController();
      const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) { /* 忽略 */ } }, ADS_TIMEOUT);
      try {
        const headers = {};
        if (cache && cache.etag) headers['If-None-Match'] = cache.etag;
        res = await fetch(base, { headers, signal: ctrl.signal });
      } catch (e) { res = null; } finally { clearTimeout(timer); }
      if (!res) continue;
      if (res.status === 304 && cache) { cache.fetchedAt = now; writeAdsCache(cache); return; }
      if (!res.ok) continue;
      let text = '';
      try {
        const buf = await res.arrayBuffer();
        if (!buf || buf.byteLength > ADS_MAX) continue;
        text = new TextDecoder().decode(buf);
      } catch (e) { continue; }
      let j = null;
      try { j = JSON.parse(text); } catch (e) { continue; }
      if (!j || !j.payload || !verifyAds(j.payload, j.sig)) continue; // 验不过 = 当没收到
      const list = acceptPayload(j.payload);
      if (!list) continue;
      writeAdsCache({ payload: j.payload, sig: j.sig, etag: (res.headers && res.headers.get('etag')) || '', fetchedAt: now });
      applyAds(list);
      return;
    }
  }

  /* ---------- 官方公益平台跳转：链接存配置（CFG.gongyiUrl），不写死 ----------
     没手动改过链接时，按用户所在地区推荐一个官方平台：
     只看系统时区 / 浏览器语言（不申请定位权限、不采集坐标），也可在页面里手动切地区。 */
  const REGIONS = {
    cn: { name: '中国大陆', tz: ['Asia/Shanghai', 'Asia/Chongqing', 'Asia/Urumqi', 'Asia/Harbin', 'Asia/Kashgar'], lang: ['zh-cn', 'zh-hans', 'zh-sg', 'zh'],
      sites: [
        { name: '腾讯公益', url: 'https://gongyi.qq.com/' },
        { name: '支付宝公益', url: 'https://love.alipay.com/' },
        { name: '中国红十字会', url: 'https://www.redcross.org.cn/' },
        { name: '中华慈善总会', url: 'https://www.chinacharityfederation.org/' },
      ] },
    hk: { name: '中国香港', tz: ['Asia/Hong_Kong'], lang: ['zh-hk', 'zh-mo', 'zh-hant-hk'],
      sites: [
        { name: '香港公益金', url: 'https://www.commchest.org/' },
        { name: '乐施会（香港）', url: 'https://www.oxfam.org.hk/' },
        { name: '香港红十字会', url: 'https://www.redcross.org.hk/' },
      ] },
    tw: { name: '中国台湾', tz: ['Asia/Taipei'], lang: ['zh-tw', 'zh-hant', 'zh-hant-tw'],
      sites: [
        { name: '台湾世界展望会', url: 'https://www.worldvision.org.tw/' },
        { name: '家扶基金会', url: 'https://www.ccf.org.tw/' },
        { name: '伊甸基金会', url: 'https://www.eden.org.tw/' },
      ] },
    jp: { name: '日本', tz: ['Asia/Tokyo'], lang: ['ja'],
      sites: [
        { name: '日本赤十字社', url: 'https://www.jrc.or.jp/' },
        { name: '国連UNHCR協会', url: 'https://www.japanforunhcr.org/' },
      ] },
    kr: { name: '韩国', tz: ['Asia/Seoul'], lang: ['ko'],
      sites: [
        { name: '大韩红十字会', url: 'https://www.redcross.or.kr/' },
      ] },
    intl: { name: '国际 / 其他', tz: [], lang: [],
      sites: [
        { name: 'UNICEF 联合国儿童基金会', url: 'https://www.unicef.org/' },
        { name: 'UNHCR 联合国难民署', url: 'https://www.unhcr.org/' },
        { name: '世界粮食计划署 WFP', url: 'https://www.wfp.org/' },
        { name: '无国界医生 MSF', url: 'https://www.doctorswithoutborders.org/' },
        { name: '红十字会与红新月会国际联合会 IFRC', url: 'https://www.ifrc.org/' },
        { name: 'GiveWell', url: 'https://www.givewell.org/' },
        { name: 'GlobalGiving', url: 'https://www.globalgiving.org/' },
      ] },
  };

  function detectRegion() {
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* 忽略 */ }
    const langs = [];
    try { if (navigator.languages) for (const l of navigator.languages) langs.push(String(l).toLowerCase().replace(/_/g, '-')); } catch (e) {}
    try { if (navigator.language) langs.push(String(navigator.language).toLowerCase().replace(/_/g, '-')); } catch (e) {}
    if (tz) {
      for (const code of Object.keys(REGIONS)) {
        if (REGIONS[code].tz.indexOf(tz) >= 0) return code;
      }
    }
    for (const l of langs) {
      // 繁体先判（zh-hant-hk → hk / zh-hant → tw），免得被 zh 吃掉
      if (l.indexOf('zh-hant-hk') === 0 || l === 'zh-hk' || l === 'zh-mo') return 'hk';
      if (l.indexOf('zh-hant') === 0 || l === 'zh-tw') return 'tw';
      for (const code of Object.keys(REGIONS)) {
        if (REGIONS[code].lang.indexOf(l) >= 0) return code;
      }
      for (const code of Object.keys(REGIONS)) {
        if (REGIONS[code].lang.some(x => x.length > 2 && l.indexOf(x) === 0)) return code;
      }
    }
    return 'intl';
  }
  /* 粗略的坐标 → 地区（只分到国家/地区级，够选公益平台用） */
  function geoCode(lat, lon) {
    lat = Number(lat); lon = Number(lon);
    if (!isFinite(lat) || !isFinite(lon)) return '';
    if (lat >= 22.15 && lat <= 22.57 && lon >= 113.83 && lon <= 114.45) return 'hk';
    if (lat >= 21.85 && lat <= 25.35 && lon >= 119.9 && lon <= 122.1) return 'tw';
    // 韩国先判：纬度 33–38.7、经度 124–129.7（济州、釜山都在内，不含对马岛以东的日本）
    if (lat >= 33 && lat <= 38.7 && lon >= 124 && lon <= 129.7) return 'kr';
    if (lat >= 24 && lat <= 46 && lon >= 130 && lon <= 146.5) return 'jp';
    // 中国大陆大致范围，抠掉蒙古国那一片，免得误判
    if (lat >= 18 && lat <= 54 && lon >= 73 && lon <= 135.2) {
      if (lat >= 41.6 && lat <= 52.2 && lon <= 119.9) return 'intl';
      return 'cn';
    }
    return 'intl';
  }
  const GEO_TTL = 30 * 86400 * 1000;
  function geoFresh() {
    const g = (window.CFG || {}).gyGeo;
    if (!g || !g.code || !REGIONS[g.code]) return null;
    if (g.ts && Date.now() - g.ts > GEO_TTL) return null;
    return g.code;
  }
  function regionCode() {
    const c = window.CFG || {};
    if (c.gyRegion && REGIONS[c.gyRegion]) return c.gyRegion;
    return geoFresh() || detectRegion();
  }
  function regionSource() {
    const c = window.CFG || {};
    if (c.gyRegion && REGIONS[c.gyRegion]) return 'manual';
    return geoFresh() ? 'geo' : 'auto';
  }
  /* 向用户申请定位权限（点了按钮才问），成功就按坐标换算地区并记住 30 天 */
  function askGeo() {
    return new Promise(resolve => {
      let done = false;
      const fin = (r) => { if (!done) { done = true; resolve(r); } };
      if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
        showLocMsg('这个设备/环境拿不到定位，已按系统时区与语言判断。'); fin({ ok: false, reason: 'unsupported' }); return;
      }
      try {
        navigator.geolocation.getCurrentPosition(pos => {
          const lat = pos && pos.coords ? pos.coords.latitude : NaN;
          const lon = pos && pos.coords ? pos.coords.longitude : NaN;
          const code = geoCode(lat, lon) || 'intl';
          if (!window.CFG) window.CFG = {};
          // 只存地区代码与时间，不存坐标
          window.CFG.gyGeo = { code: code, ts: Date.now() };
          if (window.CFG.gyRegion) delete window.CFG.gyRegion; // 定位优先于手选
          delete window.CFG.gongyiUrl;
          window.CFG.gyPicked = false;
          try { if (window.CONFIG && CONFIG.save) CONFIG.save(); } catch (e) {}
          const ui = document.getElementById('gyUrl');
          if (ui) ui.value = getUrl();
          showLocMsg('已按定位推荐：' + T(REGIONS[code].name));
          renderLoc(); renderConfirm();
          fin({ ok: true, code: code });
        }, err => {
          const why = (err && err.code === 1) ? '你拒绝了定位权限，已按系统时区与语言判断（可在系统设置里再打开）。'
            : '没拿到定位（定位关闭或超时），已按系统时区与语言判断。';
          showLocMsg(why); fin({ ok: false, reason: (err && err.code === 1) ? 'denied' : 'failed' });
        }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 86400000 });
      } catch (e) { showLocMsg('这个环境用不了定位，已按系统时区与语言判断。'); fin({ ok: false, reason: 'error' }); }
    });
  }
  let locMsgKey = '';
  function showLocMsg(s) {
    locMsgKey = s || '';
    const el = document.getElementById('gyLocMsg');
    if (el) el.textContent = locMsgKey ? T(locMsgKey) : '';
  }

  function cleanUrl(u) {
    const s = String(u || '').trim();
    if (!/^https?:\/\//i.test(s)) return '';
    try { const x = new URL(s); return x.hostname ? x.href : ''; } catch (e) { return ''; }
  }
  const LEGACY_DEFAULT = 'https://gongyi.qq.com/';
  function customUrl() {
    const c = window.CFG || {};
    const u = cleanUrl(c.gongyiUrl);
    if (!u) return '';
    // 旧版默认值不是用户手动钉的，当作没设，交给地区推荐
    if (u === LEGACY_DEFAULT && !c.gyPicked && !c.gyRegion) return '';
    return u;
  }
  function getUrl() {
    const custom = customUrl();
    if (custom) return custom;
    return REGIONS[regionCode()].sites[0].url;
  }
  function hostOf(u) {
    try { return new URL(u).host; } catch (e) { return String(u || ''); }
  }
  function showMsg(key) {
    msgKey = key || '';
    const m = document.getElementById('gyUrlMsg');
    if (m) m.textContent = msgKey ? T(msgKey) : '';
  }
  function renderLoc() {
    const sel = document.getElementById('gyLoc');
    const now = document.getElementById('gyLocNow');
    const list = document.getElementById('gyLocList');
    const rcode = regionCode();
    const auto = detectRegion();
    const r = REGIONS[rcode];
    if (sel) {
      if (!sel.options.length) {
        Object.keys(REGIONS).forEach(code => {
          const o = document.createElement('option');
          o.value = code;
          sel.appendChild(o);
        });
      }
      Array.prototype.forEach.call(sel.options, o => {
        o.textContent = T(REGIONS[o.value].name) + (o.value === auto ? '（' + T('自动识别') + '）' : '');
      });
      sel.value = rcode;
    }
    const used = getUrl();
    const cur = r.sites.filter(x => x.url === used)[0];
    const host = hostOf(used);
    if (now) {
      const src = regionSource();
      const srcTxt = src === 'geo' ? T('按定位识别') : src === 'manual' ? T('手动选择') : T('按系统时区/语言识别');
      now.textContent = T('所在地区') + '：' + T(r.name) + '（' + srcTxt + '）'
        + ' · ' + T('当前使用') + '：' + (cur ? cur.name : host);
    }
    if (list) {
      list.innerHTML = '';
      r.sites.forEach(site => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'gy-loc-chip' + (site.url === used ? ' on' : '');
        b.textContent = (site.url === used ? '✓ ' : '') + site.name;
        b.addEventListener('click', () => {
          if (!window.CFG) window.CFG = {};
          window.CFG.gongyiUrl = site.url;
          window.CFG.gyPicked = true;
          const ui = document.getElementById('gyUrl');
          if (ui) ui.value = site.url;
          try { if (window.CONFIG && CONFIG.save) CONFIG.save(); } catch (e) {}
          showMsg('已切换到推荐平台');
          renderLoc();
          renderConfirm();
        });
        list.appendChild(b);
      });
    }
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

    const locBtn = document.getElementById('gyLocBtn');
    if (locBtn) locBtn.addEventListener('click', () => { showLocMsg(''); askGeo(); });
    const locSel = document.getElementById('gyLoc');
    if (locSel) {
      locSel.addEventListener('change', () => {
        const code = locSel.value;
        if (!REGIONS[code]) return;
        if (!window.CFG) window.CFG = {};
        window.CFG.gyRegion = code;
        // 换地区 → 清掉手动钉住的链接与旧定位缓存，改用该地区推荐平台（之后仍可手动改）
        delete window.CFG.gongyiUrl;
        delete window.CFG.gyGeo;
        window.CFG.gyPicked = false;
        const ui = document.getElementById('gyUrl');
        if (ui) ui.value = getUrl();
        try { if (window.CONFIG && CONFIG.save) CONFIG.save(); } catch (e) {}
        showMsg('已切换到推荐平台');
        renderLoc();
        renderConfirm();
      });
    }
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
        window.CFG.gyPicked = true;
        urlInput.value = u;
        try { if (window.CONFIG && CONFIG.save) CONFIG.save(); } catch (e) {}
        showMsg('链接已保存');
        renderLoc();
      });
    }

    render();
    renderLoc();
    restartAuto();
    try { loadRemote(); } catch (e) { /* 忽略 */ }
  }

  window.XY_GONGYI = { render, next, prev, items: ITEMS, getUrl, renderLoc, _regions: REGIONS, _region: regionCode, _detect: detectRegion, _geoCode: geoCode, _askGeo: askGeo, _src: regionSource, _verify: verifyAds, _accept: acceptPayload, _apply(list) { idx = 0; applyAds(list); }, _load: loadRemote };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else setTimeout(bind, 60);

  window.addEventListener('langchange', () => { render(); renderLoc(); renderConfirm(); showMsg(msgKey); });
})();

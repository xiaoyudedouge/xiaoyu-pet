/* 节日限定界面：一张表管所有节日，换的只有底色、角落装饰和要不要下雪，界面结构一点不动。
   日期来源两路：
   1) 手机日历（安卓 CalendarContract，按事件标题里有没有节日名认），准，也能吃到调休；
   2) 本地农历表（lunar.js），桌面端、没装日历、没给权限都用这条兜底。 */
(function () {
  const LUNAR = window.XY_LUNAR;

  /* 每个节日只配三样：色调（三个 RGB 串，喂给 #bg 的三个光斑）、装饰字、下不下雪；
     acc 是叠在桌宠头顶的节日小道具（emoji 头饰，不改角色造型） */
  const FESTIVALS = [
    { id: 'newyear',   name: '元旦',   solar: [1, 1],    tone: ['255,206,92', '255,132,120', '122,196,255'], deco: '🎉', acc: '🎊', snow: true },
    { id: 'spring',    name: '春节',   lunar: [1, 1],    tone: ['255,120,96', '255,190,100', '255,96,140'],  deco: '🧧', acc: '🏮', snow: true },
    { id: 'lantern',   name: '元宵',   lunar: [1, 15],   tone: ['255,170,90', '255,120,120', '255,220,140'], deco: '🏮', acc: '🥟', snow: true },
    { id: 'valentine', name: '情人节', solar: [2, 14],   tone: ['255,150,180', '255,110,150', '200,150,255'], deco: '💗', acc: '💗' },
    { id: 'qingming',  name: '清明',   solar: [4, 4],    tone: ['150,200,170', '130,180,160', '170,210,190'], deco: '🌿', acc: '🌿' },
    { id: 'labour',    name: '劳动节', solar: [5, 1],    tone: ['255,170,90', '255,140,110', '255,210,120'], deco: '🔧', acc: '🌟' },
    { id: 'dragon',    name: '端午',   lunar: [5, 5],    tone: ['120,200,150', '110,170,210', '150,220,170'], deco: '🎏', acc: '🐉' },
    { id: 'child',     name: '儿童节', solar: [6, 1],    tone: ['255,190,100', '255,140,170', '130,210,255'], deco: '🎈', acc: '🎈' },
    { id: 'qixi',      name: '七夕',   lunar: [7, 7],    tone: ['190,160,255', '255,150,200', '150,170,255'], deco: '🪡', acc: '🕊️' },
    { id: 'midautumn', name: '中秋',   lunar: [8, 15],   tone: ['255,200,110', '255,160,90', '160,180,255'], deco: '🥮', acc: '🌙' },
    { id: 'national',  name: '国庆',   solar: [10, 1],   tone: ['255,110,110', '255,180,90', '255,130,130'], deco: '🎆', acc: '🚩' },
    { id: 'halloween', name: '万圣夜', solar: [10, 31],  tone: ['255,160,60', '170,120,240', '255,120,60'],  deco: '🎃', acc: '🎃' },
    { id: 'christmas', name: '圣诞',   solar: [12, 25],  tone: ['120,220,160', '255,120,120', '150,210,255'], deco: '🎄', acc: '🎅', snow: true }
  ];

  const LEAD = 3;      // 提前几天换装，免得节日一闪就过
  const KEEP = 1;      // 过完还留一天

  /* 节日 → 对应时节动作池（dsh-pet webm slug）。每个节日配 2~4 个相关动作轮着放，
     2.9.0：不再每个节日只有一个动作反复播；池子里第一个当皮肤动画，其余在休息间隔后轮换。 */
  const SEASON_POOL = {
    newyear:   ['anim-057', 'anim-055', 'anim-012', 'anim-025'],   // 放烟花 / 放孔明灯 / 写福字 / 吃年糕
    spring:    ['anim-068', 'anim-038', 'anim-054', 'anim-012'],   // 舞狮头 / 吃饺子 / 收红包 / 写福字
    lantern:   ['anim-028', 'anim-056', 'anim-055'],               // 吃汤圆 / 放河灯 / 放孔明灯
    valentine: ['anim-013', 'anim-004', 'anim-020'],               // 凭空生花 / 女仆舞 / 宅舞
    qingming:  ['anim-035', 'anim-074'],                           // 吃青团 / 被落叶淹没
    labour:    ['anim-079', 'anim-052'],                           // 轻快记录 / 待机小动作
    dragon:    ['anim-029', 'anim-056'],                           // 吃粽子 / 放河灯
    child:     ['anim-039', 'anim-001', 'anim-015', 'anim-020'],   // 吹气球 / 三球抛接 / 玩魔方 / 宅舞
    qixi:      ['anim-067', 'anim-013', 'anim-055'],               // 穿针乞巧 / 凭空生花 / 放孔明灯
    midautumn: ['anim-003', 'anim-056', 'anim-055'],               // 赏月吃月饼 / 放河灯 / 放孔明灯
    national:  ['anim-055', 'anim-057', 'anim-004'],               // 放孔明灯 / 放烟花 / 女仆舞
    halloween: ['anim-076', 'anim-070'],                           // 讨糖南瓜灯 / 萌化小幽灵
    christmas: ['anim-075', 'anim-041'],                           // 装点圣诞树 / 堆雪人
  };
  const SEASON_ANIM = {}; for (const k in SEASON_POOL) SEASON_ANIM[k] = SEASON_POOL[k][0];
  /* 节日限定皮肤：从 dsh-pet 同时节动作里截的定格帧（透明 PNG，640×360，与 idle.png 同一画布/站位），
     过节那几天桌宠的待机形象直接换成它；文件缺失时自动退回 idle.png + emoji 头饰 */
  const SKIN_DIR = 'assets/fest/';
  const HAS_SKIN = { newyear: 1, spring: 1, lantern: 1, valentine: 1, qingming: 1, labour: 1, dragon: 1, child: 1, qixi: 1, midautumn: 1, national: 1, halloween: 1, christmas: 1 };
  const skinUrl = f => (f && HAS_SKIN[f.id]) ? (SKIN_DIR + f.id + '.png') : '';
  /* 节日限定皮肤动画：优先循环播放 dsh-pet 原时节动画（webm），PNG 定格帧只做兜底 */
  const skinAnimOf = f => (f && HAS_SKIN[f.id] && SEASON_POOL[f.id]) ? SEASON_POOL[f.id][0] : '';
  const skinPoolOf = f => (f && HAS_SKIN[f.id] && SEASON_POOL[f.id]) ? SEASON_POOL[f.id].slice() : [];
  let lastFestAnim = '';

  const deco = document.createElement('div');
  deco.id = 'festDeco';

  let cal = null;          // { [festId]: Date } 手机日历里认出来的
  let cur = null, curDate = null, curFrom = '';

  const t = key => (window.I18N && I18N.t) ? I18N.t(key) : key;
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const diff = (a, b) => Math.round((a - b) / 86400000);
  const dayEq = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  /* 这个节日离 from 最近的那一次落在哪天（公历 / 农历 / 日历三路候选，取最近的） */
  function nearest(f, from) {
    const cands = [];
    const y = from.getFullYear();
    if (f.solar) {
      for (const yy of [y - 1, y, y + 1]) cands.push(new Date(yy, f.solar[0] - 1, f.solar[1]));
    } else if (f.lunar && LUNAR) {
      const l = LUNAR.solarToLunar(y, from.getMonth() + 1, from.getDate());
      const ly = l ? l.year : y;
      for (const yy of [ly - 1, ly, ly + 1]) {
        const d = LUNAR.lunarToSolar(yy, f.lunar[0], f.lunar[1], 0);
        if (d) cands.push(d);
      }
    }
    if (cal && cal[f.id]) cands.push(cal[f.id]);
    if (!cands.length) return null;
    let best = cands[0];
    for (const c of cands) if (Math.abs(c - from) < Math.abs(best - from)) best = c;
    return best;
  }

  function pick(from) {
    let best = null;
    for (const f of FESTIVALS) {
      const d = nearest(f, from);
      if (!d) continue;
      const gap = diff(d, from);
      if (gap < -KEEP || gap > LEAD) continue;
      if (!best || Math.abs(gap) < Math.abs(diff(best.date, from))) best = { f: f, date: d };
    }
    return best;
  }

  let curSkin = '';
  function applySkin(fest, url) {
    const img = document.getElementById('pet');
    if (!img) return;
    if (!img.dataset.baseSrc) img.dataset.baseSrc = img.getAttribute('src') || 'assets/dshpet/idle.png';
    if (!url) {
      if (curSkin) {
        curSkin = ''; delete img.dataset.festSkin; img.src = img.dataset.baseSrc;
        try { window.PetAct && PetAct.idle && PetAct.idle(); } catch (e) {}
      }
      return;
    }
    if (curSkin === url) return;
    const probe = new Image();
    probe.onload = () => {
      if (skinUrl(cur) !== url) return; // 期间切节了
      curSkin = url;
      img.dataset.festSkin = fest.id;
      img.src = url;
      // 让待机视频让位给皮肤定格图（正在播的动作不打断，播完自然回到皮肤）
      try { window.PetAct && PetAct.idle && PetAct.idle(); } catch (e) {}
    };
    probe.onerror = () => {
      // 这张皮肤图缺了：保留 idle.png，把 emoji 头饰补回来
      if (cur !== fest) return;
      const acc = document.getElementById('petAcc');
      if (acc && fest.acc) { acc.textContent = fest.acc; acc.classList.add('on'); }
    };
    probe.src = url;
  }

  function apply(fest, date, src) {
    cur = fest; curDate = date || null; curFrom = src || '';
    document.body.dataset.fest = fest ? fest.id : '';
    const root = document.documentElement;
    if (fest) {
      root.style.setProperty('--f1', fest.tone[0]);
      root.style.setProperty('--f2', fest.tone[1]);
      root.style.setProperty('--f3', fest.tone[2]);
    } else {
      ['--f1', '--f2', '--f3'].forEach(k => root.style.removeProperty(k));
    }
    const skin = skinUrl(fest);
    // 有节日皮肤时右下角不再挂 emoji 贴纸（跟皮肤撞了）
    deco.textContent = fest ? fest.deco : '';
    deco.classList.toggle('on', !!fest && !skin);
    const acc = document.getElementById('petAcc');
    if (acc) {
      // 有真皮肤就不再叠 emoji 头饰，免得头顶两层
      acc.textContent = (fest && !skin) ? (fest.acc || '') : '';
      acc.classList.toggle('on', !!(fest && !skin && fest.acc));
    }
    applySkin(fest, skin);
    // 雪粒子很轻：节日该飘就飘，流畅/轻特效模式只在 snow.js 内部减量，不直接关掉
    if (window.XY_SNOW) window.XY_SNOW.set(!!(fest && fest.snow));
    // 换节当天自动播一段对应时节动作；同一节日不重复播
    const anim = fest ? SEASON_ANIM[fest.id] : null;
    // 有节日皮肤动画的节日不用再单独触发一遍同时节动作（2.8.9：皮肤本身就按节奏在放，别重复起播）
    if (anim && anim !== lastFestAnim && !skinAnimOf(fest)) {
      lastFestAnim = anim;
      setTimeout(() => { try { window.PetAct && window.PetAct.season(anim); } catch (e) {} }, 1200);
    } else if (!fest) lastFestAnim = '';
    renderBox();
  }

  /* ---------- 设置区（动作页底部一块，不新开 tab） ---------- */
  let box = null;
  const fmtDate = d => d ? t('{0}月{1}日').replace('{0}', d.getMonth() + 1).replace('{1}', d.getDate()) : '';

  function renderBox() {
    if (!box) return;
    const on = !window.CFG || window.CFG.festOn !== false;
    const sw = box.querySelector('.sw');
    if (sw) sw.classList.toggle('on', on);
    const txt = box.querySelector('#festNow');
    if (!txt) return;
    if (!on) { txt.textContent = t('节日皮肤已关掉，界面用默认配色。'); return; }
    if (!cur) { txt.textContent = t('这几天没有节日，界面用默认配色。'); return; }
    const days = diff(curDate, today());
    const when = days > 0 ? t('还有 {0} 天').replace('{0}', days)
      : days < 0 ? t('刚过 {0} 天').replace('{0}', -days) : t('就是今天');
    txt.textContent = t('{0} · {1}（{2}）· {3}')
      .replace('{0}', t(cur.name)).replace('{1}', fmtDate(curDate)).replace('{2}', when)
      .replace('{3}', curFrom === 'calendar' ? t('日期取自手机日历') : t('日期按农历表推算'));
  }

  function mountBox() {
    box = document.getElementById('festBox');
    if (!box) return;
    const sw = box.querySelector('.sw');
    if (sw) sw.addEventListener('click', () => {
      const cfg = window.CFG || {};
      cfg.festOn = !(cfg.festOn !== false);
      try { window.CONFIG.save(); } catch (e) {}
      if (cfg.festOn) refresh(); else apply(null);
    });
    const btnCal = box.querySelector('#festCal');
    if (btnCal) {
      if (!(window.Bridge && Bridge.platform === 'android')) btnCal.style.display = 'none';
      else btnCal.addEventListener('click', () => readCalendar(true));
    }
    const btnRe = box.querySelector('#festRe');
    if (btnRe) btnRe.addEventListener('click', () => refresh(true));
  }

  /* ---------- 读手机日历 ---------- */
  async function readCalendar(loud) {
    const B = window.Bridge;
    if (!B || B.platform !== 'android' || typeof B.calendarAsync !== 'function') {
      if (loud && window.Pet) Pet.say(t('这个端读不了手机日历，我按农历表自己算。'));
      return;
    }
    let json = null;
    try { json = await B.calendarAsync(); } catch (e) {}
    const got = parseCalendar(json);
    const n = Object.keys(got).length;
    if (n) {
      cal = got;
      if (loud && window.Pet) Pet.say(t('日历里认出了 {0} 个节日，按你的日历换装。').replace('{0}', n));
    } else {
      cal = null;
      if (loud && window.Pet) Pet.say(t('日历里没翻到节日，或者没给读取权限——我按农历表算。'));
    }
    refresh();
  }

  /* 事件标题里出现节日名就算——比猜日期靠谱，尤其农历和调休 */
  function parseCalendar(json) {
    const out = {};
    let arr = [];
    try { arr = typeof json === 'string' ? JSON.parse(json) : (json || []); } catch (e) { return out; }
    if (arr && !Array.isArray(arr) && Array.isArray(arr.events)) arr = arr.events;
    if (!Array.isArray(arr)) return out;
    const now = Date.now();
    const names = {};
    FESTIVALS.forEach(f => { names[f.name] = f.id; });
    const alias = { '除夕': 'spring', '小年': 'spring', '正月十五': 'lantern', '八月十五': 'midautumn', '五月五': 'dragon', '新年': 'newyear', '平安夜': 'christmas' };
    for (const it of arr) {
      const title = String((it && (it.title || it.t)) || '');
      if (!title) continue;
      let id = null;
      for (const n in names) if (title.indexOf(n) >= 0) { id = names[n]; break; }
      if (!id) for (const a in alias) if (title.indexOf(a) >= 0) { id = alias[a]; break; }
      if (!id) continue;
      const ts = Number(it.start || it.s || 0);
      if (!ts || ts < now - 45 * 86400000 || ts > now + 400 * 86400000) continue;
      const d = new Date(ts);
      const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      if (!out[id] || Math.abs(day - now) < Math.abs(out[id] - now)) out[id] = day;
    }
    return out;
  }

  /* ---------- 对外 ---------- */
  function refresh() {
    const cfg = window.CFG || {};
    if (cfg.festOn === false) { apply(null); return null; }
    const from = today();
    const hit = pick(from);
    if (!hit) { apply(null); return null; }
    const fromCal = !!(cal && cal[hit.f.id] && dayEq(cal[hit.f.id], hit.date));
    apply(hit.f, hit.date, fromCal ? 'calendar' : 'lunar');
    return cur;
  }

  const Fest = {
    list: FESTIVALS,
    current: () => (cur ? { id: cur.id, name: cur.name, date: curDate, source: curFrom, skin: skinUrl(cur) || '' } : null),
    skin: () => curSkin || '',
    skinAnim: () => skinAnimOf(cur) || '',
    skinPool: () => skinPoolOf(cur),
    nameOf: slug => (window.XY_PET_NAMES && window.XY_PET_NAMES[slug]) || slug,
    refresh: refresh,
    readCalendar: readCalendar,
    parseCalendar: parseCalendar,
    cal: () => cal,
    /** 灌一份日历结果（{festId: Date}），主要给测试和手动注入用 */
    setCal(obj) { cal = (obj && typeof obj === 'object') ? obj : null; refresh(); return cal; },
    nearest: nearest,
    pick: pick,

    init() {
      document.body.appendChild(deco);
      mountBox();
      refresh();
      readCalendar(false);
      setInterval(() => { if (!document.hidden) refresh(); }, 10 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
      // 换语言要重画这块（「还有 3 天」是拼出来的，扫 DOM 扫不回来）
      window.addEventListener('langchange', () => renderBox());
    }
  };

  window.XY_FEST = Fest;
})();

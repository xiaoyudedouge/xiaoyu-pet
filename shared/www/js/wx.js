/* 天气特效（2.9.0）：直接读实时天气预报，按天气在背景里下雨 / 下雪 / 起雾 / 飘云 / 打雷。
   - 数据源：Open-Meteo 免费公开接口（https://open-meteo.com，无需 API Key、可商用），
     每次取「当前温度/天气代码/风速 + 今日最高最低 + 是否白天」，约 30 分钟更新一次，缓存进 CFG.wxData。
   - 位置：优先用系统定位权限（只存两位小数的经纬度 7 天，不存精确坐标）；拒绝/失败就退到 ipwho.is 的粗略归属地。
   - 开关：设置→动作 里的「天气特效」开关（CFG.wxOn），关了立即停动画、清画布。
   - 读不到天气（没网/没定位）就安静地什么都不画，不打扰桌宠。 */
(function () {
  const CFG = () => (window.CFG || (window.CFG = {}));
  const MIME = {};
  const WMO = {
    0: ['晴', 'clear'], 1: ['晴间多云', 'partly'], 2: ['多云', 'cloudy'], 3: ['阴', 'cloudy'],
    45: ['雾', 'fog'], 48: ['雾凇', 'fog'],
    51: ['小毛毛雨', 'rain'], 53: ['毛毛雨', 'rain'], 55: ['大毛毛雨', 'rain'],
    56: ['冻毛毛雨', 'rain'], 57: ['冻毛毛雨', 'rain'],
    61: ['小雨', 'rain'], 63: ['中雨', 'rain'], 65: ['大雨', 'rain'],
    66: ['冻雨', 'rain'], 67: ['冻雨', 'rain'],
    71: ['小雪', 'snow'], 73: ['中雪', 'snow'], 75: ['大雪', 'snow'], 77: ['雪粒', 'snow'],
    80: ['阵雨', 'rain'], 81: ['阵雨', 'rain'], 82: ['强阵雨', 'rain'],
    85: ['阵雪', 'snow'], 86: ['强阵雪', 'snow'],
    95: ['雷阵雨', 'thunder'], 96: ['雷阵雨伴冰雹', 'thunder'], 99: ['强雷阵雨伴冰雹', 'thunder'],
  };
  const wmo = (c, isDay) => {
    const it = WMO[c] || ['多云', 'cloudy'];
    let label = it[0];
    if (c === 0 && isDay === 0) label = '晴夜';
    return { label, kind: it[1] };
  };

  let layer = null, cv = null, ctx = null, raf = 0, last = 0, w = 0, h = 0, dpr = 1;
  let kind = '', timer = null, busy = false;
  let drops = [], flakes = [], clouds = [], bands = [], flash = 0;

  function ensureLayer() {
    if (layer) return;
    layer = document.createElement('div');
    layer.id = 'wxLayer';
    cv = document.createElement('canvas');
    cv.id = 'wxCanvas';
    layer.appendChild(cv);
    document.body.appendChild(layer);
    ctx = cv.getContext('2d');
    resize();
  }
  function resize() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const PERF = () => !!(CFG().perf || CFG().lowfx);
  const rnd = (a, b) => a + Math.random() * (b - a);

  function seed() {
    drops = []; flakes = []; clouds = []; bands = [];
    const k = PERF() ? 0.55 : 1;
    if (kind === 'rain' || kind === 'thunder') {
      const n = Math.round(Math.max(40, Math.min(140, w * h / 5200)) * k);
      for (let i = 0; i < n; i++) drops.push({ x: rnd(-80, w + 40), y: rnd(0, h), len: rnd(10, 26), v: rnd(520, 900), a: rnd(0.18, 0.5), sw: rnd(-90, -40) });
    } else if (kind === 'snow') {
      const n = Math.round(Math.max(24, Math.min(90, w * h / 9000)) * k);
      for (let i = 0; i < n; i++) flakes.push({ x: rnd(0, w), y: rnd(0, h), r: rnd(1.2, 3.2), v: rnd(18, 46), a: rnd(0.45, 0.9), ph: rnd(0, 6.28), amp: rnd(8, 26) });
    } else if (kind === 'cloudy' || kind === 'partly') {
      const n = kind === 'cloudy' ? 6 : 3;
      for (let i = 0; i < n; i++) clouds.push({ x: rnd(-0.2, 1) * w, y: rnd(0.04, 0.5) * h, s: rnd(120, 240), v: rnd(3, 10), a: rnd(0.08, 0.2) });
    } else if (kind === 'fog') {
      for (let i = 0; i < 7; i++) bands.push({ y: rnd(0.1, 0.9) * h, h: rnd(40, 110), x: rnd(-w, w), v: rnd(6, 22), a: rnd(0.06, 0.16) });
    }
  }

  function drawCloud(x, y, s, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.42, 0, 0, 6.2832);
    ctx.ellipse(x + s * 0.7, y + s * 0.12, s * 0.7, s * 0.3, 0, 0, 6.2832);
    ctx.ellipse(x - s * 0.75, y + s * 0.16, s * 0.6, s * 0.26, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!kind) return;
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);

    if (kind === 'rain' || kind === 'thunder') {
      ctx.lineCap = 'round';
      for (const d of drops) {
        d.y += d.v * dt; d.x += d.sw * dt;
        if (d.y > h + 20) { d.y = -20; d.x = rnd(-20, w + 40); }
        if (d.x < -60) d.x = w + 30;
        ctx.strokeStyle = 'rgba(196,222,255,' + d.a.toFixed(2) + ')';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.sw * 0.03, d.y + d.len);
        ctx.stroke();
      }
      if (kind === 'thunder') {
        flash -= dt;
        if (flash < -rnd(1.5, 5)) flash = 0.16;
        if (flash > 0) {
          ctx.fillStyle = 'rgba(220,235,255,' + (flash * 2.2).toFixed(2) + ')';
          ctx.fillRect(0, 0, w, h);
          if (flash < 0.05) flash = -rnd(2, 6);
        }
      }
    } else if (kind === 'snow') {
      for (const f of flakes) {
        f.ph += dt * 1.6;
        f.y += f.v * dt;
        f.x += Math.sin(f.ph) * f.amp * dt;
        if (f.y > h + 6) { f.y = -6; f.x = rnd(0, w); }
        if (f.x < -8) f.x = w + 4; else if (f.x > w + 8) f.x = -4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
        ctx.fillStyle = 'rgba(255,255,255,' + f.a.toFixed(2) + ')';
        ctx.fill();
      }
    } else if (kind === 'cloudy' || kind === 'partly') {
      for (const c of clouds) {
        c.x += c.v * dt;
        if (c.x - c.s * 2 > w) { c.x = -c.s * 2; c.y = rnd(0.04, 0.5) * h; }
        drawCloud(c.x, c.y, c.s, c.a);
      }
    } else if (kind === 'fog') {
      for (const b of bands) {
        b.x += b.v * dt;
        if (b.x > w) b.x = -w;
        const g = ctx.createLinearGradient(b.x, 0, b.x + w, 0);
        g.addColorStop(0, 'rgba(235,242,250,0)');
        g.addColorStop(0.5, 'rgba(235,242,250,' + b.a.toFixed(2) + ')');
        g.addColorStop(1, 'rgba(235,242,250,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, b.y - b.h / 2, w, b.h);
      }
    } else if (kind === 'clear') {
      // 晴天：右下角一片很淡的暖光，不做粒子
      const g = ctx.createRadialGradient(w * 0.86, h * 0.1, 0, w * 0.86, h * 0.1, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(255,225,150,0.16)');
      g.addColorStop(1, 'rgba(255,225,150,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function stopFx() {
    kind = '';
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (layer) layer.className = '';
    if (ctx) ctx.clearRect(0, 0, w, h);
  }

  function startFx(k) {
    ensureLayer();
    if (k === kind) return;
    kind = k;
    layer.className = 'on wx-' + kind;
    seed();
    last = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function render(d, on) {
    const box = document.getElementById('wxNow');
    const c = CFG();
    if (!on || c.wxOn === false) {
      stopFx();
      if (box) box.textContent = '天气特效已关闭。';
      return;
    }
    if (!d) { stopFx(); if (box) box.textContent = '还没拿到天气（需要网络；定位被拒时按网络归属地粗略估算）。'; return; }
    startFx(d.kind);
    if (box) {
      const hi = (d.hi != null ? Math.round(d.hi) + '°' : '--');
      const lo = (d.lo != null ? Math.round(d.lo) + '°' : '--');
      box.textContent = d.label + ' · ' + Math.round(d.temp) + '°C（今日 ' + lo + ' ~ ' + hi + '）· 风 ' + Math.round(d.wind || 0) + ' km/h · ' + (d.by === 'geo' ? '按定位' : '按网络');
    }
  }

  function getPos() {
    const c = CFG();
    const g = c.wxGeo;
    if (g && g.lat != null && Date.now() - (g.ts || 0) < 7 * 86400000) return Promise.resolve({ lat: g.lat, lon: g.lon, by: 'geo' });
    return new Promise((resolve) => {
      const fallbackIp = () => {
        fetch('https://ipwho.is/').then(r => r.json()).then(j => {
          if (j && j.success !== false && j.latitude != null) resolve({ lat: +j.latitude, lon: +j.longitude, by: 'ip' });
          else resolve(null);
        }).catch(() => resolve(null));
      };
      if (!navigator.geolocation) { fallbackIp(); return; }
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const lat = +p.coords.latitude.toFixed(2), lon = +p.coords.longitude.toFixed(2);
          c.wxGeo = { lat, lon, ts: Date.now() };
          try { window.CONFIG && CONFIG.save(); } catch (e) {}
          resolve({ lat, lon, by: 'geo' });
        },
        () => fallbackIp(),
        { timeout: 8000, maximumAge: 3600000, enableHighAccuracy: false }
      );
    });
  }

  async function refresh(force) {
    const c = CFG();
    if (c.wxOn === false) { render(null, false); return null; }
    if (busy) return c.wxData || null;
    if (!force && c.wxData && Date.now() - (c.wxData.ts || 0) < 30 * 60000) { render(c.wxData, true); return c.wxData; }
    busy = true;
    try {
      const pos = await getPos();
      if (!pos) { render(null, true); return null; }
      const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + pos.lat + '&longitude=' + pos.lon +
        '&current=temperature_2m,weather_code,is_day,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min' +
        '&timezone=auto&forecast_days=1';
      const r = await fetch(u);
      const j = await r.json();
      if (!j || !j.current) { render(c.wxData || null, true); return c.wxData || null; }
      const cur = j.current;
      const wv = wmo(+cur.weather_code || 0, +cur.is_day);
      const d = {
        ts: Date.now(), code: +cur.weather_code || 0, kind: wv.kind, label: wv.label,
        temp: +cur.temperature_2m || 0, wind: +cur.wind_speed_10m || 0,
        hi: j.daily && j.daily.temperature_2m_max ? +j.daily.temperature_2m_max[0] : null,
        lo: j.daily && j.daily.temperature_2m_min ? +j.daily.temperature_2m_min[0] : null,
        by: pos.by === 'geo' ? 'geo' : 'ip',
      };
      c.wxData = d;
      try { window.CONFIG && CONFIG.save(); } catch (e) {}
      render(d, true);
      return d;
    } catch (e) {
      render(c.wxData || null, true);
      return c.wxData || null;
    } finally { busy = false; }
  }

  const Wx = {
    kind: () => kind,
    refresh,
    toggle(on) { if (on) refresh(false); else render(null, false); },
    /** 测试/手动注入一份天气数据 */
    inject(d) { if (d) { CFG().wxData = Object.assign({ ts: Date.now() }, d); } render(CFG().wxData || null, CFG().wxOn !== false); return kind; },
    wmo, resize() { resize(); if (kind) seed(); },
    init() {
      const btn = document.getElementById('wxNowBtn');
      if (btn) btn.addEventListener('click', () => refresh(true));
      window.addEventListener('resize', () => Wx.resize());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(false); });
      setInterval(() => { if (!document.hidden) refresh(false); }, 20 * 60000);
      refresh(false);
    },
  };
  window.XY_WX = Wx;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { try { Wx.init(); } catch (e) {} });
  else setTimeout(() => { try { Wx.init(); } catch (e) {} }, 600);
})();

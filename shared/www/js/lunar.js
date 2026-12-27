/* 农历换算：吃 lunar-data.js 里那张 1900–2098 的表，不依赖 Intl 的中国历
   （实测 ICU 在 2027 年把正月初一算晚一天，不能用）。
   对外三件事：solarToLunar / lunarToSolar / nextLunar（找未来最近一次「农历 m 月 d 日」）。 */
(function () {
  const T = window.XY_LUNAR_TABLE;
  if (!T) return;
  const Y0 = T.from, Y1 = T.to, E = T.data;
  const BASE = Date.UTC(1900, 0, 31);          // 1900 正月初一
  const DAY = 86400000;

  // 每年在 E 里的起点与解析结果都缓存，启动只算一次
  const cache = {};
  function yearInfo(y) {
    if (cache[y]) return cache[y];
    if (y < Y0 || y > Y1) return null;
    let i = (y - Y0) * 14;
    const leap = parseInt(E.charAt(i), 16);
    const n = leap ? 13 : 12;
    const days = [];
    for (let k = 0; k < n; k++) days.push(E.charAt(i + 1 + k) === '1' ? 30 : 29);
    const seq = [];
    for (let m = 1; m <= 12; m++) {
      seq.push([m, 0]);
      if (leap === m) seq.push([m, 1]);
    }
    const info = { leap: leap, days: days, seq: seq, len: days.reduce((a, b) => a + b, 0) };
    cache[y] = info;
    return info;
  }

  const toUTC = (y, m, d) => Date.UTC(y, m - 1, d);
  const fromUTC = t => { const d = new Date(t); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

  /* 公历 → 农历；超出表范围返回 null */
  function solarToLunar(y, m, d) {
    let off = 0;
    const t = Math.round((toUTC(y, m, d) - BASE) / DAY);
    if (t < 0) return null;
    for (let yy = Y0; yy <= Y1; yy++) {
      const info = yearInfo(yy);
      if (!info) return null;
      if (t < off + info.len) {
        let rest = t - off;
        for (let k = 0; k < info.seq.length; k++) {
          const n = info.days[k];
          if (rest < n) return { year: yy, m: info.seq[k][0], d: rest + 1, leap: info.seq[k][1] };
          rest -= n;
        }
        return null;
      }
      off += info.len;
    }
    return null;
  }

  /* 农历 → 公历；leap 表示闰月。日期不存在（小月三十）返回 null */
  function lunarToSolar(y, m, d, leap) {
    const info = yearInfo(y);
    if (!info) return null;
    let off = 0;
    for (let yy = Y0; yy < y; yy++) off += yearInfo(yy).len;
    for (let k = 0; k < info.seq.length; k++) {
      if (info.seq[k][0] === m && info.seq[k][1] === (leap ? 1 : 0)) {
        if (d < 1 || d > info.days[k]) return null;
        return fromUTC(BASE + (off + d - 1) * DAY);
      }
      off += info.days[k];
    }
    return null;
  }

  /* 从 from 起，未来 span 天里第一个「农历 mn 月 md 日」（不认闰月） */
  function nextLunar(mn, md, from, span) {
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const startLunar = solarToLunar(base.getFullYear(), base.getMonth() + 1, base.getDate());
    if (!startLunar) return null;
    for (let y = startLunar.year; y <= startLunar.year + 2; y++) {
      const t = lunarToSolar(y, mn, md, 0);
      if (!t) continue;
      if (t >= base) return t;
    }
    return null;
  }

  const dayKey = date => date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate();

  window.XY_LUNAR = {
    solarToLunar: solarToLunar,
    lunarToSolar: lunarToSolar,
    nextLunar: nextLunar,
    dayKey: dayKey,
    supported: () => true
  };
})();

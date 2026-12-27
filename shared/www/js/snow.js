/* 雪：只在节日表里标了 snow 的那几天开（元旦 / 春节 / 元宵 / 圣诞）。
   细、慢、少，飘在桌宠后面（canvas 放在 #bg 里，z-index 低于 #stage）。
   重力感应开着时，整片雪会随手机倾斜往低处偏，停手后慢慢回正。 */
(function () {
  const bg = document.getElementById('bg');
  if (!bg) return;

  const cv = document.createElement('canvas');
  cv.id = 'snow';
  bg.appendChild(cv);
  const ctx = cv.getContext('2d');

  const PERF = () => !!(window.CFG && (window.CFG.perf || window.CFG.lowfx));
  let on = false, raf = 0, w = 0, h = 0, dpr = 1;
  let flakes = [];
  let last = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function count() {
    if (!w) return 0;
    // 面积换算，手机上不至于糊成一片；流畅模式再减半
    let n = Math.round((w * h) / 26000);
    n = Math.max(10, Math.min(46, n));
    return PERF() ? Math.round(n / 2) : n;
  }

  function spawn(all) {
    const n = count();
    if (!all && flakes.length >= n) return;
    flakes = [];
    for (let i = 0; i < n; i++) {
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.9 + Math.random() * 1.7,          // 细
        vy: 6 + Math.random() * 12,            // 慢（px/s）
        vx: 0,
        sway: Math.random() * Math.PI * 2,
        swayAmp: 4 + Math.random() * 9,
        a: 0.28 + Math.random() * 0.4
      });
    }
  }

  function tilt() {
    // XY_TILT: -1..1，屏幕上「下」的方向
    const g = window.XY_TILT || { x: 0, y: 0 };
    return g;
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!on) return;
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const g = tilt();
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      // 倾斜让雪整体往低处偏，再叠一点自己的摆
      f.vx += (g.x * 46 - f.vx) * Math.min(1, dt * 3.2);
      f.sway += dt * 1.4;
      const dx = f.vx * dt + Math.sin(f.sway) * f.swayAmp * dt;
      f.y += (f.vy + Math.abs(g.y) * 6) * dt;
      f.x += dx;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      if (f.x < -6) f.x = w + 4;
      if (f.x > w + 6) f.x = -4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.2832);
      ctx.fillStyle = 'rgba(255,255,255,' + f.a.toFixed(2) + ')';
      ctx.fill();
    }
  }

  const Snow = {
    set(flag) {
      flag = !!flag;
      if (flag === on) return;
      on = flag;
      cv.classList.toggle('on', on);
      bg.classList.toggle('snowing', on);
      if (on) {
        resize(); spawn(true); last = 0;
        if (!raf) raf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
        flakes = [];
      }
    },
    isOn: () => on,
    resize: () => { if (on) { resize(); spawn(true); } }
  };

  window.addEventListener('resize', () => { Snow.resize(); });
  if (window.XY_TILT_HOOK) window.XY_TILT_HOOK(() => {});
  window.XY_SNOW = Snow;
})();

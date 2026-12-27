/* 重力感应：手机往哪边歪，雪就往哪边偏、人也往哪边滑一点。
   两个坑提前处理掉：
   1) 横屏竖屏的轴会换——安卓的 beta/gamma 是相对设备坐标的，得按 screen.orientation.angle 旋一下，
      不然横着拿时雪往天上飘；
   2) 别太灵敏——原始角速度抖得厉害，先做死区再做一阶低通，最后限幅，晃一下不会满屏乱飞。 */
(function () {
  const DEAD = 0.05;        // 死区：摆得太轻当没动
  const ALPHA = 0.14;       // 低通系数（越小越钝）
  const MAX = 0.62;         // 限幅：最大只当 62% 的倾斜，别满屏飞
  const TILT_DEG = 26;      // 歪到多少度算「满」
  const PARALLAX = 9;       // 桌宠随倾斜平移多少 px

  const st = { x: 0, y: 0 };           // 平滑后的值，-1..1
  const raw = { x: 0, y: 0 };
  let stage = null, running = false, last = 0, curX = 0, curY = 0;

  const clamp = (v, a) => v < -a ? -a : (v > a ? a : v);

  function screenAngle() {
    try {
      if (window.screen && screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle | 0;
    } catch (e) {}
    const o = window.orientation;
    return (typeof o === 'number') ? (o | 0) : 0;
  }

  /* 把设备坐标的倾斜旋到「屏幕坐标」 */
  function toScreen(dfx, dfy) {
    const a = ((screenAngle() % 360) + 360) % 360;
    if (a === 90) return { x: dfy, y: -dfx };
    if (a === 180) return { x: -dfx, y: -dfy };
    if (a === 270) return { x: -dfy, y: dfx };
    return { x: dfx, y: dfy };
  }

  function feed(x, y) {
    if (!isFinite(x) || !isFinite(y)) return;
    const s = toScreen(x, y);
    raw.x = s.x; raw.y = s.y;
    if (!running) start();
  }

  function onOrient(e) {
    // gamma: 左右歪；beta: 前后倾。竖屏时这是对的，横屏交给 toScreen 旋
    if (e.gamma == null && e.beta == null) return;
    const g = (e.gamma || 0) / TILT_DEG;
    const b = ((e.beta || 0) - 35) / TILT_DEG;   // 拿着手机自然前倾约 35°，先扣掉
    feed(g, b);
  }

  function onMotion(e) {
    // 有些机型不给 deviceorientation，只有加速度：x 左右、y 前后
    if (window.__xyOrientSeen) return;
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a) return;
    feed((a.x || 0) / 6.5, (a.y || 0) / 6.5);
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    requestAnimationFrame(loop);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    let tx = raw.x, ty = raw.y;
    if (Math.abs(tx) < DEAD) tx = 0;
    if (Math.abs(ty) < DEAD) ty = 0;
    tx = clamp(tx, MAX); ty = clamp(ty, MAX);

    const k = Math.min(1, dt * (ALPHA * 60 / 8) * 8);   // 跟帧率无关的低通
    st.x += (tx - st.x) * k;
    st.y += (ty - st.y) * k;
    if (Math.abs(st.x) < 0.004) st.x = 0;
    if (Math.abs(st.y) < 0.004) st.y = 0;
    window.XY_TILT = { x: st.x, y: st.y };

    // 桌宠轻微视差：只动 #stage 的位移，不碰 #petWrap 的拖拽 transform
    if (stage) {
      const px = st.x * PARALLAX, py = st.y * PARALLAX * 0.6;
      if (Math.abs(px - curX) > 0.15 || Math.abs(py - curY) > 0.15) {
        curX = px; curY = py;
        stage.style.transform = (px || py) ? 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)' : '';
      }
    }
  }

  function bind() {
    stage = document.getElementById('stage');
    const passive = { passive: true };
    window.addEventListener('deviceorientation', e => { window.__xyOrientSeen = true; onOrient(e); }, passive);
    window.addEventListener('devicemotion', onMotion, passive);
    window.addEventListener('orientationchange', () => { raw.x = raw.y = 0; }, passive);
    // 鼠标端没有传感器：保持 0，雪照常慢慢落
    window.XY_TILT = { x: 0, y: 0 };
  }

  window.XY_GRAVITY = {
    bind: bind,
    /* iOS 13+ / 部分安卓 WebView 要用户手势后才能拿到传感器 */
    needPermission: () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function',
    requestPermission: async function () {
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          const r = await DeviceOrientationEvent.requestPermission();
          return r === 'granted';
        }
      } catch (e) {}
      return true;
    },
    value: () => ({ x: st.x, y: st.y })
  };
})();

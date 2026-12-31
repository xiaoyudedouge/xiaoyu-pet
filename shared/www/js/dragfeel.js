/* 拖拽手感：与 dsh-pet 同源的物理参数与曲线（过阻尼弹簧跟手、甩抛、落地 Q 弹、飞行倾斜）。
   纯函数只算数；PetFeel 只写 #pet/#petB/#petV 的 transform，不碰位移与布局。 */
(function () {
  const P = {
    K: 200, C: 30,                    // 拖拽弹簧：过阻尼，ζ≈1.06，跟手但不 overshoot
    GRAVITY: 1400,                    // 抛掷重力 px/s²
    RESTITUTION: 0.78,                // 碰边保留 78% 速度
    FRICTION: 2.5,                    // 接触面切向摩擦 /s
    AIR_DRAG: 0.8,                    // 空气阻尼：不接触任何面时水平速度也慢慢收，别在两面墙之间弹个没完
    MAX_THROW_SPEED: 3600,            // 甩出速度软上限
    DEAD_ZONE: 500,                   // 低于此速度不抛，原地放下
    THROW_ANCHOR: 1200,               // 一倍力度的初速
    SQ_SQUASH: 0.55,                  // 默认压到 55%
    SQ_DURATION: 220,                 // 一次挤压 220ms
    SQ_SOFT: 300,                     // 轻落基准
    SQ_HARD: 1500,                    // 吃满下压的冲击速度
    SQ_MAX: 0.55,
    TRAIL_KEEP: 200, RELEASE_WINDOW: 150, RELEASE_STALE: 150,
    MIN_SPAN: 20, SEG_MIN_DT: 8,
    PEAK_WEIGHT: 0.5, ACCEL_REF: 8000, ACCEL_GAIN_MAX: 0.6,
    TILT_HZ: 18, MAX_DT: 0.05, REST_SPEED: 45
  };

  /** 过阻尼弹簧单轴速度步进：调用方随后 x += v*dt。 */
  function springStep(v, x, target, dt, power) {
    const p = power == null ? 1 : power;
    return v + ((target - x) * P.K - v * P.C) * p * dt;
  }

  /** 软钳速：任意速度单调可区分、渐近不超过 cap。 */
  function softClampSpeed(speed) {
    if (speed <= 0) return 0;
    return P.MAX_THROW_SPEED * (1 - Math.exp(-speed / P.MAX_THROW_SPEED));
  }

  /** Q 弹挤压曲线：下压段 ease-in，回弹段 easeOutBack 带回约 4% 过冲。 */
  function squashScale(u, squash) {
    const sq = squash == null ? P.SQ_SQUASH : squash;
    if (u < 0.45) {
      const p = u / 0.45;
      return 1 - (1 - sq) * p * p;
    }
    const p = (u - 0.45) / 0.55;
    const c1 = 1.70158, c3 = c1 + 1;
    const f = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    return Math.min(1.12, sq + (1 - sq) * Math.max(f, 0));
  }

  /** 落地冲击速度 → 下压幅度。 */
  function landingSquash(impactSpeed) {
    const t = Math.min(Math.max((Math.abs(impactSpeed) - P.SQ_SOFT) / (P.SQ_HARD - P.SQ_SOFT), 0), 1);
    return Math.min(0.8, 1 - t * (1 - P.SQ_MAX));
  }

  /** 头朝速度向量的身体角度（°）：直立 0，顺时针为正。 */
  function flightTiltDeg(vx, vy) {
    if (vx === 0 && vy === 0) return 0;
    let deg = (Math.atan2(vy, vx) * 180) / Math.PI + 90;
    while (deg > 180) deg -= 360;
    while (deg <= -180) deg += 360;
    return deg;
  }

  /** 回正用的指数平滑（只用于落定后）。 */
  function easeTiltDeg(cur, target, dt) {
    const a = 1 - Math.exp(-P.TILT_HZ * Math.max(0, dt));
    const next = cur + (target - cur) * a;
    return Math.abs(next - target) < 0.05 ? target : next;
  }

  /** 由拖拽轨迹估算松手初速 (vx, vy)，px/s；null = 温柔放下。 */
  function estimateReleaseVelocity(trail, now, throwPower) {
    const power = throwPower == null ? 1 : throwPower;
    if (!trail || !trail.length) return null;
    const last = trail[trail.length - 1];
    if (now - last.t > P.RELEASE_STALE) return null;
    const win = trail.filter((s) => now - s.t <= P.RELEASE_WINDOW);
    if (win.length < 2) return null;
    const t0 = win[0].t, x0 = win[0].x, y0 = win[0].y;
    const t1 = win[win.length - 1].t, x1 = win[win.length - 1].x, y1 = win[win.length - 1].y;
    const span = t1 - t0;
    if (span < P.MIN_SPAN) return null;
    const bvx = ((x1 - x0) / span) * 1000;
    const bvy = ((y1 - y0) / span) * 1000;
    const bs = Math.hypot(bvx, bvy);
    if (bs < 1e-6) return null;
    const segs = [];
    let px = x0, py = y0, pt = t0;
    for (let i = 1; i < win.length; i++) {
      const s = win[i], dt = s.t - pt;
      if (dt >= P.SEG_MIN_DT) {
        segs.push({ speed: (Math.hypot(s.x - px, s.y - py) / dt) * 1000, tEnd: s.t });
        px = s.x; py = s.y; pt = s.t;
      }
    }
    const peak = segs.length ? Math.max.apply(null, segs.map((v) => v.speed)) : bs;
    let accel = 0;
    if (segs.length >= 2) {
      const a = segs[segs.length - 1], b = segs[0];
      accel = (a.speed - b.speed) / Math.max((a.tEnd - b.tEnd) / 1000, P.MIN_SPAN / 1000);
    }
    const before = ((1 - P.PEAK_WEIGHT) * bs + P.PEAK_WEIGHT * peak) *
      (1 + Math.min(Math.max(accel, 0) / P.ACCEL_REF, 1) * P.ACCEL_GAIN_MAX);
    const speed = softClampSpeed(before) * power;
    if (speed < P.DEAD_ZONE) return null;
    return { vx: (bvx / bs) * speed, vy: (bvy / bs) * speed };
  }

  function trimTrail(trail, now) {
    const cut = now - P.TRAIL_KEEP;
    let i = 0;
    while (i < trail.length && trail[i].t < cut) i++;
    return i === 0 ? trail : trail.slice(i);
  }

  /** 屏幕边界反弹一步（盒模型：左上角 + 宽高）。返回 {vx, vy, impact}。 */
  function bounceStep(box, vel, dt, bounds) {
    let vx = vel.vx, vy = vel.vy;
    vy += P.GRAVITY * dt;
    vx *= Math.max(0, 1 - P.AIR_DRAG * dt);
    if (vy < 0) vy *= Math.max(0, 1 - P.AIR_DRAG * 0.5 * dt);
    box.x += vx * dt;
    box.y += vy * dt;
    let impact = 0;
    const right = bounds.x + bounds.w, bottom = bounds.y + bounds.h;
    if (box.y + box.h > bottom) {
      box.y = bottom - box.h;
      if (vy > 0) { impact = Math.max(impact, vy); vy = -vy * P.RESTITUTION; vx *= Math.max(0, 1 - P.FRICTION * dt); }
    }
    if (box.y < bounds.y) {
      box.y = bounds.y;
      if (vy < 0) vy = -vy * P.RESTITUTION;
    }
    if (box.x < bounds.x) {
      box.x = bounds.x;
      if (vx < 0) { impact = Math.max(impact, Math.abs(vx) * 0.6); vx = -vx * P.RESTITUTION; }
    }
    if (box.x + box.w > right) {
      box.x = right - box.w;
      if (vx > 0) { impact = Math.max(impact, Math.abs(vx) * 0.6); vx = -vx * P.RESTITUTION; }
    }
    // 贴底静止：法向速度太小就别再弹，直接贴住，否则重力每帧压向同一面会抖
    const onGround = Math.abs(box.y + box.h - bottom) < 0.8;
    if (onGround) {
      vx *= Math.max(0, 1 - P.FRICTION * dt);   // 地上滚动的持续摩擦
      if (Math.abs(vy) < 40) vy = 0;
    }
    if (Math.abs(box.x - bounds.x) < 0.8 && Math.abs(vx) < 15) vx = 0;
    if (Math.abs(box.x + box.w - right) < 0.8 && Math.abs(vx) < 15) vx = 0;
    return { vx: vx, vy: vy, impact: impact };
  }

  /* ---------------- 视觉驱动：倾斜 + 挤压 ----------------
     支点固定在元素底部中心，压扁用 translateY 补偿，与 dsh-pet 的 petTransform 同一口径。 */
  const PetFeel = {
    tiltDeg: 0,
    token: 0,
    sqFrame: null,
    tiltFrame: null,
    lastTiltMs: 0,

    targets() {
      const out = [];
      for (const id of ['pet', 'petB']) {
        const el = document.getElementById(id);
        if (el) out.push(el);
      }
      document.querySelectorAll('.petV').forEach(el => out.push(el));
      return out;
    },
    write(tilt, scaleY) {
      const parts = [];
      if (tilt && Math.abs(tilt) > 0.01) parts.push('rotate(' + tilt.toFixed(2) + 'deg)');
      if (scaleY != null) {
        if (scaleY !== 1) parts.push('translateY(' + ((1 - scaleY) * 50).toFixed(2) + '%)');
        parts.push('scaleY(' + scaleY.toFixed(4) + ')');
      }
      const v = parts.join(' ');
      for (const el of this.targets()) el.style.transform = v;
    },
    /** 进入"飞行/被拎起"姿态：停掉自身摆动动画，交给本驱动写 transform。 */
    hold(on) {
      const wrap = document.getElementById('petWrap');
      if (wrap) wrap.classList.toggle('felt', !!on);
      if (!on) {
        this.tiltDeg = 0;
        this.write(0, null);
      }
    },
    tilt(vx, vy) {
      if (vx === 0 && vy === 0) return;
      // 鱼身不适合作 90° 头朝下，保留方向感但限幅 ±40°
      let d = flightTiltDeg(vx, vy);
      if (d > 180) d -= 360;
      if (d > 40) d = 40;
      else if (d < -40) d = -40;
      this.tiltDeg = d;
      this.write(this.tiltDeg, null);
    },
    /** 落地/撞墙挤压一次；depth 缺省 0.55，按冲击速度可更深。 */
    impact(impactSpeed) {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const depth = landingSquash(impactSpeed || 600);
      this.token += 1;
      const own = this.token;
      if (this.sqFrame != null) cancelAnimationFrame(this.sqFrame);
      const t0 = performance.now();
      const step = () => {
        if (this.token !== own) return;
        const u = Math.min((performance.now() - t0) / P.SQ_DURATION, 1);
        this.write(this.tiltDeg, squashScale(u, depth));
        if (u < 1) { this.sqFrame = requestAnimationFrame(step); return; }
        this.sqFrame = null;
        this.write(this.tiltDeg, null);
      };
      this.sqFrame = requestAnimationFrame(step);
    },
    /** 落定：平滑回正到直立，并复位挤压。 */
    rest() {
      this.token += 1;
      if (this.sqFrame != null) { cancelAnimationFrame(this.sqFrame); this.sqFrame = null; }
      if (this.tiltFrame != null) cancelAnimationFrame(this.tiltFrame);
      const own = ++this.token;
      this.lastTiltMs = performance.now();
      const step = () => {
        if (this.token !== own) return;
        const now = performance.now();
        const dt = Math.min(P.MAX_DT, Math.max(0, (now - this.lastTiltMs) / 1000));
        this.lastTiltMs = now;
        this.tiltDeg = easeTiltDeg(this.tiltDeg, 0, dt);
        this.write(this.tiltDeg, null);
        if (this.tiltDeg === 0) { this.tiltFrame = null; this.hold(false); return; }
        this.tiltFrame = requestAnimationFrame(step);
      };
      if (Math.abs(this.tiltDeg) < 0.05) { this.tiltDeg = 0; this.write(0, null); this.hold(false); return; }
      this.tiltFrame = requestAnimationFrame(step);
    },
    /** 缩放中的轻微形变（拖大小手柄时用），s 为大小时的长宽比。 */
    stretch(scaleY) {
      this.write(this.tiltDeg, scaleY);
    }
  };

  window.DRAGFEEL = {
    P, springStep, softClampSpeed, squashScale, landingSquash,
    flightTiltDeg, easeTiltDeg, estimateReleaseVelocity, trimTrail, bounceStep,
    PetFeel
  };
})();

/* 背景：星云、视差星尘、入场粒子汇聚 */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const C = (LA.canvas = {});

  let canvas, ctx, W = 0, H = 0, dpr = 1;
  let stars = [];
  let neb = null, nebW = 0, nebH = 0;
  let pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let intro = null;
  let started = false;

  const reduced = () => document.body.classList.contains('rm');

  function buildNebula() {
    nebW = Math.max(320, Math.round(W * 0.5));
    nebH = Math.max(240, Math.round(H * 0.5));
    neb = document.createElement('canvas');
    neb.width = nebW; neb.height = nebH;
    const c = neb.getContext('2d');
    c.clearRect(0, 0, nebW, nebH);
    c.globalCompositeOperation = 'lighter';
    const blobs = [
      [0.24, 0.30, 0.40, '107,78,255', 0.30],
      [0.72, 0.24, 0.34, '55,230,255', 0.12],
      [0.64, 0.76, 0.42, '126,70,255', 0.18],
      [0.16, 0.80, 0.32, '40,180,255', 0.10],
      [0.50, 0.12, 0.22, '180,120,255', 0.10]
    ];
    blobs.forEach(([bx, by, br, rgb, a]) => {
      const x = bx * nebW, y = by * nebH, r = br * Math.max(nebW, nebH);
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      g.addColorStop(0.45, 'rgba(' + rgb + ',' + (a * 0.35) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    });
  }

  function buildStars() {
    const mobile = U.isMobile();
    const n = reduced() ? 0 : mobile ? 74 : 210;
    stars = [];
    for (let i = 0; i < n; i++) {
      const depth = Math.random();
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.35 + Math.random() * 1.25 * (0.5 + depth),
        depth: 0.25 + depth * 0.75,
        phase: Math.random() * Math.PI * 2,
        sp: 0.5 + Math.random() * 1.6,
        tint: Math.random() < 0.18 ? '150,230,255' : Math.random() < 0.22 ? '190,170,255' : '235,242,255'
      });
    }
  }

  function draw(now) {
    if (!ctx) return;
    const t = (now || performance.now()) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, W, H);

    pointer.x = U.lerp(pointer.x, pointer.tx, 0.045);
    pointer.y = U.lerp(pointer.y, pointer.ty, 0.045);

    if (neb) {
      const sc = 1.08;
      const dw = W * sc, dh = H * sc;
      ctx.globalAlpha = 1;
      ctx.drawImage(neb, (W - dw) / 2 + pointer.x * 10, (H - dh) / 2 + pointer.y * 8, dw, dh);
    }

    if (!reduced()) {
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const px = pointer.x * 14 * s.depth;
        const py = pointer.y * 12 * s.depth;
        const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.phase);
        ctx.globalAlpha = (0.25 + 0.6 * s.depth) * tw;
        ctx.fillStyle = 'rgba(' + s.tint + ',1)';
        ctx.beginPath();
        ctx.arc(s.x + px + Math.sin(t * 0.06 + s.phase) * 1.6, s.y + py, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.r > 1.35) {
          ctx.globalAlpha = 0.16 * tw;
          ctx.beginPath(); ctx.arc(s.x + px, s.y + py, s.r * 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    if (intro) drawIntro(t);
  }

  function drawIntro(t) {
    const p = U.clamp((performance.now() - intro.t0) / intro.dur, 0, 1);
    const e = U.easeInOutCubic(p);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < intro.parts.length; i++) {
      const q = intro.parts[i];
      const k = U.clamp((e - q.delay) / (1 - q.delay), 0, 1);
      const ke = U.easeOutCubic(k);
      const x = U.lerp(q.sx, q.tx, ke);
      const y = U.lerp(q.sy, q.ty, ke);
      const a = k < 0.15 ? k / 0.15 : 1 - Math.pow(k, 3) * 0.85;
      ctx.globalAlpha = Math.max(0, a) * q.a;
      ctx.fillStyle = q.color;
      const r = q.r * (1 - 0.45 * ke);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      if (k < 0.98) {
        ctx.globalAlpha *= 0.25;
        ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (p >= 1) intro = null;
  }

  C.init = function () {
    canvas = document.getElementById('bg');
    if (!canvas) return;
    ctx = canvas.getContext('2d', { alpha: false });
    C.resize();
    window.addEventListener('resize', U.debounce(C.resize, 160));
    window.addEventListener('mousemove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
    if (!started) {
      started = true;
      LA.ticker.add((t) => draw(performance.now()));
    }
  };

  C.resize = function () {
    if (!canvas) return;
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    buildStars();
    buildNebula();
    if (reduced()) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    }
  };

  C.isEmpty = () => W === 0;

  /* 入场：粒子向星系坐标汇聚 */
  C.intro = function (targets, dur) {
    if (U.instant) return;
    const parts = [];
    const n = U.isMobile() ? 150 : 300;
    for (let i = 0; i < n; i++) {
      const tg = targets[i % Math.max(1, targets.length)];
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.max(W, H) * (0.35 + Math.random() * 0.55);
      parts.push({
        sx: W / 2 + Math.cos(ang) * rad,
        sy: H / 2 + Math.sin(ang) * rad,
        tx: tg.x + (Math.random() - 0.5) * 14,
        ty: tg.y + (Math.random() - 0.5) * 14,
        delay: Math.random() * 0.45,
        a: 0.35 + Math.random() * 0.6,
        r: 0.7 + Math.random() * 1.5,
        color: Math.random() < 0.35 ? 'rgba(120,220,255,1)' : Math.random() < 0.2 ? 'rgba(190,150,255,1)' : 'rgba(235,245,255,1)'
      });
    }
    intro = { parts, t0: performance.now(), dur: dur || 1700 };
  };
})();

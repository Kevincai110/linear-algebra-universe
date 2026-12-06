/* 场景层：三层布局（螺旋 / 放射 / 环形）、节点、镜头、展开与聚焦 */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const D = LA.data;
  const NS = 'http://www.w3.org/2000/svg';

  const S = (LA.scenes = { current: null, spec: null });

  function reduced() { return document.body.classList.contains('rm'); }

  /* ---------- 基础 ---------- */
  function setCam(scene, s, tx, ty, opacity) {
    scene.cam.s = s; scene.cam.tx = tx; scene.cam.ty = ty;
    scene.el.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
    if (opacity != null) scene.el.style.opacity = opacity.toFixed(3);
  }

  function makeSvg(w, h) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'edge-layer');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', 'translate(' + (w / 2) + ',' + (h / 2) + ')');
    svg.appendChild(g);
    return { svg, g };
  }

  function addRing(scene, r, cls) {
    const d = U.el('div', 'ring' + (cls ? ' ' + cls : ''));
    d.style.width = d.style.height = (r * 2) + 'px';
    scene.ringLayer.appendChild(d);
  }

  function nodeEl(o) {
    const n = U.el('div', 'node n-' + o.kind + (o.stub ? ' is-stub' : ''));
    n.dataset.id = o.id;
    n.tabIndex = 0;
    n.setAttribute('role', 'button');
    n.setAttribute('aria-label', o.aria || o.name);
    n.style.transform = 'translate3d(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px,0)';
    if (o.d) n.style.setProperty('--d', o.d + 'px');
    const body = U.el('div', 'node-body');
    if (o.kind === 'concept') {
      body.innerHTML = '<span class="glyph">' + U.esc(o.glyph || '') + '</span>';
    } else if (o.kind === 'galaxy' && o.short) {
      body.innerHTML = '<span class="short">' + U.esc(o.short) + '</span>';
    }
    const label = U.el('div', 'node-label',
      '<b>' + U.esc(o.name) + '</b>' + (o.sub ? '<i>' + U.esc(o.sub) + '</i>' : ''));
    n.appendChild(body);
    n.appendChild(label);
    if (o.sub2) n.insertAdjacentHTML('beforeend', o.sub2);
    return n;
  }

  function tipHtmlFor(o) {
    const title = o.kind === 'galaxy' ? '星系' : o.kind === 'system' ? '恒星系' : '恒星 · 知识点';
    return '<div class="tt">' + title + '</div><div class="tn">' + U.esc(o.name) + '</div>' +
      (o.tipText ? '<div class="tw">' + U.esc(o.tipText) + '</div>' : '') +
      '<div class="te">点击打开完整内容 →</div>';
  }

  function bindNode(scene, nodeObj, o) {
    const n = nodeObj.el;
    const link = () => { if (LA.edges && LA.edges.link) LA.edges.link(scene, o.id); };
    const unlink = () => { if (LA.edges && LA.edges.link) LA.edges.link(scene, null); };
    n.addEventListener('mouseenter', (ev) => {
      if (document.body.classList.contains('nav-busy')) return;
      link();
      LA.tip.show(tipHtmlFor(o), ev.clientX, ev.clientY - 8);
    });
    n.addEventListener('mouseleave', unlink);
    n.addEventListener('mousemove', (ev) => LA.tip.move(ev.clientX, ev.clientY - 8));
    n.addEventListener('mouseleave', () => LA.tip.hide());
    n.addEventListener('focus', () => {
      link();
      const r = n.getBoundingClientRect();
      LA.tip.show(tipHtmlFor(o), r.left + r.width / 2, r.top);
    });
    n.addEventListener('blur', () => { unlink(); LA.tip.hide(); });
    const go = () => {
      if (document.body.classList.contains('nav-busy')) return;
      LA.tip.hide();
      if (o.kind === 'concept') LA.nav.focusConcept(o.id);
      else if (o.kind === 'system') LA.nav.toSystem(o.id);
      else if (o.coreNav === 'universe') LA.nav.toUniverse();
      else LA.nav.toGalaxy(o.id);
    };
    n.addEventListener('click', go);
    n.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
    });
  }

  /* ---------- 布局 ---------- */
  function layoutUniverse(scene, w, h) {
    const gs = D.galaxies;
    const base = Math.min(w, h);
    const R = Math.min(base * 0.40, 352) * (U.isMobile() ? 0.92 : 1);
    const d = U.clamp(base * 0.062 * (U.isMobile() ? 1.22 : 1), 62, 96);
    const n = gs.length;
    const cx = w / 2, cy = h / 2;
    addRing(scene, R * 0.52, 'dashed');
    addRing(scene, R * 0.98, '');
    addRing(scene, R * 1.22, 'dashed');
    const core = U.el('div', 'ring-core');
    scene.ringLayer.appendChild(core);

    gs.forEach((g, i) => {
      const ang = -Math.PI / 2 + i * 2.399963 + 0.35;
      const rr = R * (0.40 + 0.60 * Math.sqrt(i / Math.max(1, n - 1)));
      const o = {
        id: g.id, kind: 'galaxy', name: g.name, sub: g.question, x: Math.cos(ang) * rr, y: Math.sin(ang) * rr,
        d: d, stub: !!g.stub, short: g.name.replace(/星系$/, ''),
        aria: g.name + '，' + g.question,
        tipText: g.intro ? U.lead(g.intro, 150) : ''
      };
      const nEl = nodeEl(o);
      scene.nodeLayer.appendChild(nEl);
      const obj = { id: g.id, kind: 'galaxy', x: o.x, y: o.y, r: d / 2, el: nEl, data: g };
      scene.nodes.set(g.id, obj);
      bindNode(scene, obj, o);
    });
    scene.baseAngle = 0;
    scene.rot = (t) => {
      if (reduced() || U.instant) return;
      const th = t * 0.018;
      scene.nodes.forEach((it) => {
        if (it.kind !== 'galaxy') return;
        const a0 = it.a0;
        it.x = Math.cos(a0 + th) * it.r0;
        it.y = Math.sin(a0 + th) * it.r0;
        it.el.style.transform = 'translate3d(' + it.x.toFixed(1) + 'px,' + it.y.toFixed(1) + 'px,0)';
      });
      LA.edges.update(scene);
    };
    scene.nodes.forEach((it) => {
      it.r0 = Math.hypot(it.x, it.y);
      it.a0 = Math.atan2(it.y, it.x);
    });
    /* 关键：建场时立刻按"当前时刻"摆一次角度。
       否则转场这 720ms 里画的是初始角度（0°），而转场一结束 tick 会把累计角度
       （t*0.018 弧度，几十秒就转了几十度）一次性套上 —— 肉眼就是「画面突然弹一下」。 */
    if (!reduced() && !U.instant) scene.rot(performance.now() / 1000);
    LA.edges.render(scene, D.edgesFor(0));
  }

  function layoutGalaxy(scene, w, h) {
    const g = D.galaxyMap[scene.spec.g];
    if (!g) return;
    const k = U.isMobile() ? 0.74 : 1;
    const n = (g.systems || []).length;
    const R = (n <= 3 ? 150 : n <= 4 ? 176 : n <= 5 ? 196 : 214) * k;
    const coreD = U.clamp(Math.min(w, h) * 0.075, 62, 84);
    addRing(scene, R * 0.55, 'dashed');
    addRing(scene, R, '');
    const core = U.el('div', 'ring-core');
    scene.ringLayer.appendChild(core);

    const coreO = {
      id: g.id, kind: 'galaxy', name: g.name, sub: '', x: 0, y: 0, d: coreD,
      coreNav: 'universe', aria: g.name + '，返回宇宙',
      tipText: g.intro ? U.lead(g.intro, 150) : ''
    };
    const coreEl = nodeEl(coreO);
    coreEl.classList.add('core');
    scene.nodeLayer.appendChild(coreEl);
    const coreObj = { id: g.id, kind: 'galaxy', x: 0, y: 0, r: coreD / 2, el: coreEl, data: g, isCore: true };
    scene.nodes.set(g.id, coreObj);
    bindNode(scene, coreObj, coreO);

    (g.systems || []).forEach((s, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n);
      const o = {
        id: s.id, kind: 'system', name: s.name, sub: '', x: Math.cos(ang) * R, y: Math.sin(ang) * R,
        d: U.clamp(R * 0.2, 46, 66), stub: !!s.stub,
        aria: s.name, tipText: s.chainNote || ''
      };
      const el = nodeEl(o);
      scene.nodeLayer.appendChild(el);
      const obj = { id: s.id, kind: 'system', x: o.x, y: o.y, r: o.d / 2, el, data: s };
      scene.nodes.set(s.id, obj);
      bindNode(scene, obj, o);
    });
    LA.edges.render(scene, D.edgesFor(1, g.id));
  }

  function layoutSystem(scene, w, h) {
    const s = D.systemMap[scene.spec.s];
    if (!s) return;
    const k = U.isMobile() ? 0.78 : 1;
    const cs = s.concepts || [];
    const n = cs.length;
    const R = (n <= 2 ? 152 : n <= 4 ? 190 : 214) * k;
    const coreD = U.clamp(Math.min(w, h) * 0.07, 54, 68);
    addRing(scene, R * 0.3, 'dashed');
    addRing(scene, R * 0.62, 'dashed');
    addRing(scene, R, 'bright');
    const core = U.el('div', 'ring-core');
    core.style.width = core.style.height = (R * 1.4) + 'px';
    scene.ringLayer.appendChild(core);

    const coreO = {
      id: s.id, kind: 'system', name: s.name, sub: '', x: 0, y: 0, d: coreD,
      aria: s.name + '，返回星系', tipText: s.chainNote || ''
    };
    const coreEl = nodeEl(coreO);
    scene.nodeLayer.appendChild(coreEl);
    const coreObj = { id: s.id, kind: 'system', x: 0, y: 0, r: coreD / 2, el: coreEl, data: s };
    scene.nodes.set(s.id, coreObj);
    // 中心节点：回到星系视角
    coreEl.addEventListener('click', (e) => { e.stopPropagation(); LA.nav.toGalaxy(s.galaxyId); });

    cs.forEach((c, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n);
      const o = {
        id: c.id, kind: 'concept', name: c.name, glyph: c.glyph || '', x: Math.cos(ang) * R, y: Math.sin(ang) * R,
        d: U.clamp(R * 0.29, 42, 54), stub: !!c.stub, aria: c.name,
        tipText: c.what ? U.lead(c.what, 130) : (c.stub ? '这一步的内容将在第二步补齐' : '')
      };
      if (c.glyph) o.sub2 = '';
      const el = nodeEl(o);
      // 行星（定理）
      const thms = c.theorems || [];
      if (thms.length) {
        const orbit = U.el('div', 'orbit');
        const period = 84 + thms.length * 8;
        orbit.style.setProperty('--pd', period + 's');
        if (reduced()) orbit.style.animation = 'none';
        thms.forEach((t, kk) => {
          const p = U.el('div', 'planet');
          p.style.setProperty('--a', ((kk * 360) / thms.length + i * 27) + 'deg');
          p.style.setProperty('--pr', (28 + kk * 12) + 'px');
          p.title = (t.title || '定理') + ' · 点击查看证明';
          p.setAttribute('aria-label', (t.title || '定理') + '，点击查看证明');
          p.addEventListener('mouseenter', () => { if (LA.edges && LA.edges.link) LA.edges.link(scene, c.id); });
          p.addEventListener('mouseleave', () => { if (LA.edges && LA.edges.link) LA.edges.link(scene, null); });
          p.addEventListener('click', (ev) => {
            ev.stopPropagation();
            LA.tip.hide();
            LA.nav.focusConcept(c.id, { theoremId: t.id });
          });
          orbit.appendChild(p);
        });
        el.appendChild(orbit);
      }
      scene.nodeLayer.appendChild(el);
      const obj = { id: c.id, kind: 'concept', x: o.x, y: o.y, r: o.d / 2, el, data: c };
      scene.nodes.set(c.id, obj);
      bindNode(scene, obj, o);
    });
    LA.edges.render(scene, D.edgesFor(2, s.id));
  }

  function build(spec) {
    const w = window.innerWidth, h = window.innerHeight;
    const el = U.el('div', 'scene');
    el.dataset.level = spec.level;
    const ringLayer = U.el('div', 'ring-layer');
    const nodeLayer = U.el('div', 'node-layer');
    const { svg, g } = makeSvg(w, h);
    el.appendChild(ringLayer);
    el.appendChild(svg);
    el.appendChild(nodeLayer);
    const scene = { el, svg, gEl: g, ringLayer, nodeLayer, spec, nodes: new Map(), cam: { s: 1, tx: 0, ty: 0 }, edgeItems: [] };
    if (spec.level === 0) layoutUniverse(scene, w, h);
    else if (spec.level === 1) layoutGalaxy(scene, w, h);
    else layoutSystem(scene, w, h);
    return scene;
  }

  /* ---------- 切换 ---------- */
  S.build = build;

  S.show = async function (spec, mode, origin) {
    // 面板淡出没走完就先等它走完：两段动画叠在一起会像画面被弹一下
    if (LA.panel && LA.panel.settled) await LA.panel.settled();
    const prev = S.current;
    const next = build(spec);
    next.el.classList.add('is-busy');
    next.el.style.pointerEvents = 'none';
    const stage = document.getElementById('stage');

    /* 入场缩放系数：实测「入场场景边缩放边淡入」时，9 个星系会在飞行中扫过一大片区域，
       逐帧变化量是纯淡入的 3~4 倍，看起来就是「忽然弹出来一大片」。
       所以入场场景直接以最终比例出现，缩放只交给退场场景（它同时淡出，看不清栅格变化）。 */
    const FS = (S.fromScale = S.fromScale || { down: 1, up: 1, jump: 1 });
    let from = { s: FS.down, tx: 0, ty: 0 };
    if (mode === 'up') from = { s: FS.up, tx: 0, ty: 0 };
    else if (mode === 'jump') from = { s: FS.jump, tx: 0, ty: 0 };
    else if (!prev || mode === 'boot') from = { s: 1, tx: 0, ty: 0 };

    /* 必须以 opacity:0 入场：下面会先等一帧让新场景落进合成层，
       若此刻是 1，浏览器会先把「两个场景叠加」的完整画面画出来，紧接着动画又把它按到 0，
       看起来就是「先显示一个画面，然后突然弹到另一个画面」。 */
    setCam(next, from.s, from.tx, from.ty, 0);
    stage.appendChild(next.el);

    if (!prev) {
      setCam(next, 1, 0, 0, 1);
      next.el.classList.add('is-live');
      next.el.classList.remove('is-busy');
      next.el.style.pointerEvents = '';
      S.current = next; S.spec = spec;
      return next;
    }

    const prevStart = { ...prev.cam };
    let out = { s: 0.45, tx: 0, ty: 0 };
    if (mode === 'down' && origin) out = { s: 2.45, tx: -origin.x * 2.45, ty: -origin.y * 2.45 };
    else if (mode === 'jump') out = { s: 0.94, tx: 0, ty: 0 };

    const dur = mode === 'jump' ? 520 : 720;
    prev.el.classList.add('is-busy');
    document.body.classList.add('nav-fly');
    try {
      await new Promise((r) => requestAnimationFrame(r));   // 让新场景先落进合成层，再开始动
      await U.animate(dur, (e) => {
        /* 两幕错开淡入淡出：旧场景先退场，新场景后进场，
           避免两个星图同时半透明叠在一起（看起来像双重渲染） */
        const outOp = 1 - U.clamp(e / 0.46, 0, 1);
        const inT = U.clamp((e - 0.30) / 0.70, 0, 1);
        const inOp = inT * inT * (3 - 2 * inT);                 // smoothstep
        setCam(prev, U.lerp(prevStart.s, out.s, e), U.lerp(prevStart.tx, out.tx, e), U.lerp(prevStart.ty, out.ty, e), outOp);
        setCam(next, U.lerp(from.s, 1, e), U.lerp(from.tx, 0, e), U.lerp(from.ty, 0, e), inOp);
        /* 入场场景若有自转（宇宙层），飞行途中也要跟着转：
           否则它整段停在建场相位，落地瞬间 tick 补上这 0.7 秒的角度，整张星图会「挪一下」 */
        if (next.rot) next.rot(performance.now() / 1000);
      }, U.easeInOutCubic);
    } finally {
      document.body.classList.remove('nav-fly');
    }
    prev.el.remove();
    prev.nodes.clear();
    next.el.classList.add('is-live');
    next.el.classList.remove('is-busy');
    next.el.style.pointerEvents = '';
    next.el.style.opacity = '1';
    setCam(next, 1, 0, 0, 1);
    S.current = next; S.spec = spec;
    return next;
  };

  /* ---------- 聚焦 / 退出 ----------
     详情面板改为舞台中央浮层后，聚焦不再移动镜头：
     否则等于把镜头飞向一块被面板盖住的位置。层级切换仍有 720ms 飞行。 */
  S.focus = async function (cid) {
    const sc = S.current;
    if (!sc || sc.spec.level !== 2) return;
    const n = sc.nodes.get(cid);
    if (!n) return;
    sc.el.classList.add('is-focused');
    sc.nodes.forEach((it) => it.el.classList.remove('is-focus'));
    n.el.classList.add('is-focus');
    n.el.style.zIndex = 5;
    sc.focusId = cid;
  };

  S.unfocus = async function () {
    const sc = S.current;
    if (!sc) return;
    sc.el.classList.remove('is-focused');
    sc.nodes.forEach((it) => { it.el.classList.remove('is-focus'); it.el.style.zIndex = ''; });
    sc.focusId = null;
  };

  /* 小地图悬停：让大图里对应的节点亮起来 */
  S.peek = function (id) {
    const sc = S.current;
    if (!sc) return;
    sc.nodes.forEach((n) => n.el.classList.toggle('is-peek', !!id && n.id === id));
    if (LA.edges && LA.edges.link) LA.edges.link(sc, id || null);
  };

  S.nodePos = function (id) {
    const sc = S.current;
    if (!sc) return null;
    const n = sc.nodes.get(id);
    if (!n) return null;
    return { x: n.x * sc.cam.s + sc.cam.tx, y: n.y * sc.cam.s + sc.cam.ty };
  };

  /* ---------- 入场揭示 ---------- */
  S.reveal = function (scene) {
    if (U.instant) {
      scene.nodes.forEach((n) => { n.el.style.opacity = '1'; });
      scene.gEl.style.opacity = '1';
      return;
    }
    let i = 0;
    scene.nodes.forEach((n) => {
      const delay = 60 + i * 52;
      i += 1;
      n.el.style.opacity = '0';
      setTimeout(() => {
        n.el.style.transition = 'opacity .6s ease';
        n.el.style.opacity = '1';
        const body = n.el.querySelector('.node-body');
        if (body) {
          body.classList.add('pop');
          body.addEventListener('animationend', () => body.classList.remove('pop'), { once: true });
        }
      }, delay);
    });
    scene.gEl.style.opacity = '0';
    setTimeout(() => {
      scene.gEl.style.transition = 'opacity 1s ease';
      scene.gEl.style.opacity = '1';
    }, 380);
  };

  /* ---------- 每帧 ---------- */
  S.tick = function (t) {
    const sc = S.current;
    if (!sc) return;
    if (sc.spec.level === 0 && sc.rot) sc.rot(t);
  };

  /* ---------- 尺寸变化重建 ---------- */
  S.rebuild = function () {
    const sc = S.current;
    if (!sc) return;
    const next = build(sc.spec);
    next.el.classList.add('is-live');
    next.el.style.opacity = '1';
    setCam(next, 1, 0, 0, 1);
    if (sc.focusId) {
      const n = next.nodes.get(sc.focusId);
      if (n) {
        next.el.classList.add('is-focused');
        n.el.classList.add('is-focus');
        next.focusId = sc.focusId;
      }
    }
    const stage = document.getElementById('stage');
    sc.el.remove();
    stage.appendChild(next.el);
    S.current = next;
  };
})();

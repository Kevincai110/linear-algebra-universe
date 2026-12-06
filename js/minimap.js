/* 小地图（星图导航）：当前层缩略图，可拖拽、可折叠、可键盘操作
   只读取 LA.scenes.current / LA.nav.state，写操作统一走 LA.nav.* */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const D = LA.data;

  const MM = (LA.minimap = {});
  const VB = { w: 210, h: 138, pad: 15 };

  let box = null, svg = null, head = null, foldBtn = null, bodyEl = null, titleEl = null;
  let items = [];          // [{ id, kind, name, x, y, r, g }]
  let byId = new Map();
  let activeIdx = -1;
  let sceneKey = '';
  let dragging = false, dragged = false;

  const isMobile = () => U.isMobile();

  /* ---------- 折叠 / 位置 ---------- */
  function setFold(v, silent) {
    if (!box) return;
    box.classList.toggle('collapsed', !!v);
    foldBtn.setAttribute('aria-expanded', String(!v));
    foldBtn.textContent = v ? '+' : '–';
    foldBtn.title = v ? '展开星图' : '收起星图';
    if (svg) svg.tabIndex = v ? -1 : 0;
    if (!silent) U.store.set('mm.fold', !!v);
  }

  function clampPos(x, y) {
    const r = box.getBoundingClientRect();
    return {
      x: U.clamp(x, 8, Math.max(8, window.innerWidth - r.width - 8)),
      y: U.clamp(y, 8, Math.max(8, window.innerHeight - r.height - 8))
    };
  }

  function applyPos(x, y) {
    const p = clampPos(x, y);
    box.style.left = p.x + 'px';
    box.style.top = p.y + 'px';
    box.style.right = 'auto';
    box.style.bottom = 'auto';
  }

  function onDown(ev) {
    if (ev.target.closest('button')) return;
    if (ev.button != null && ev.button !== 0) return;
    const r = box.getBoundingClientRect();
    const start = { x: ev.clientX, y: ev.clientY, left: r.left, top: r.top };
    dragging = true; dragged = false;
    try { head.setPointerCapture(ev.pointerId); } catch (e) {}
    const move = (e) => {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!dragged && Math.hypot(dx, dy) < 4) return;
      dragged = true;
      applyPos(start.left + dx, start.top + dy);
    };
    const up = () => {
      dragging = false;
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      if (dragged) {
        const r2 = box.getBoundingClientRect();
        U.store.set('mm.pos', { x: Math.round(r2.left), y: Math.round(r2.top) });
      }
      setTimeout(() => { dragged = false; }, 0);
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  }

  /* ---------- 画图 ---------- */
  function project(nodes) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.x - n.r); maxX = Math.max(maxX, n.x + n.r);
      minY = Math.min(minY, n.y - n.r); maxY = Math.max(maxY, n.y + n.r);
    });
    if (!isFinite(minX)) { minX = -1; minY = -1; maxX = 1; maxY = 1; }
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    const k = Math.min((VB.w - VB.pad * 2) / bw, (VB.h - VB.pad * 2) / bh);
    const ox = (VB.w - bw * k) / 2 - minX * k;
    const oy = (VB.h - bh * k) / 2 - minY * k;
    return (x, y) => ({ x: x * k + ox, y: y * k + oy });
  }

  function readScene() {
    const sc = LA.scenes && LA.scenes.current;
    if (!sc) return null;
    const list = [];
    sc.nodes.forEach((n) => {
      const d = n.data || {};
      list.push({
        id: n.id, kind: n.kind, name: d.name || n.id,
        x: n.x, y: n.y, r: n.r || 6,
        isCore: !!n.isCore || (sc.spec.level === 2 && n.kind === 'system')
      });
    });
    return { sc, list };
  }

  function levelTitle(sc) {
    if (!sc) return '星图 · 宇宙';
    if (sc.spec.level === 0) return '星图 · 宇宙';
    if (sc.spec.level === 1) { const g = D.galaxyMap[sc.spec.g]; return '星图 · ' + (g ? g.name : ''); }
    const s = D.systemMap[sc.spec.s]; return '星图 · ' + (s ? s.name : '');
  }

  function curId() {
    const st = LA.nav && LA.nav.state;
    if (!st) return null;
    if (st.c) return st.c;
    if (st.level === 2) return st.s;
    if (st.level === 1) return st.g;
    return null;
  }

  function paintCur() {
    const id = curId();
    items.forEach((it) => { if (it.g) it.g.classList.toggle('is-cur', it.id === id); });
  }

  function setActive(i) {
    if (!items.length) return;
    activeIdx = (i + items.length) % items.length;
    items.forEach((it, k) => { if (it.g) it.g.classList.toggle('is-active', k === activeIdx); });
    const it = items[activeIdx];
    if (it && it.g) svg.setAttribute('aria-activedescendant', 'mm-n-' + it.id);
    if (it && it.g && svg.focus) { try { svg.focus({ preventScroll: true }); } catch (e) {} }
  }

  function go(id) {
    const st = (LA.nav && LA.nav.state) || {};
    if (D.conceptMap[id]) { LA.nav.focusConcept(id); return; }
    if (D.systemMap[id]) {
      if (st.level === 2 && st.s === id) LA.nav.toGalaxy(D.systemMap[id].galaxyId);
      else LA.nav.toSystem(id);
      return;
    }
    if (D.galaxyMap[id]) {
      if (st.level === 1 && st.g === id) LA.nav.toUniverse();
      else LA.nav.toGalaxy(id);
      return;
    }
  }

  function render() {
    if (!svg) return;
    const got = readScene();
    if (!got) return;
    const { sc, list } = got;
    const key = sc.spec.level + '|' + (sc.spec.g || '') + '|' + (sc.spec.s || '');
    items = list;
    byId = new Map(list.map((it) => [it.id, it]));
    sceneKey = key;
    titleEl.textContent = levelTitle(sc);

    const pos = project(list);
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    // 连线
    const linkFrag = document.createDocumentFragment();
    (sc.edgeItems || []).forEach((e) => {
      const a = byId.get(e.spec.from), b = byId.get(e.spec.to);
      if (!a || !b) return;
      const pa = pos(a.x, a.y), pb = pos(b.x, b.y);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'mm-link');
      line.setAttribute('x1', pa.x.toFixed(1)); line.setAttribute('y1', pa.y.toFixed(1));
      line.setAttribute('x2', pb.x.toFixed(1)); line.setAttribute('y2', pb.y.toFixed(1));
      linkFrag.appendChild(line);
    });
    svg.appendChild(linkFrag);

    const cur = curId();
    list.forEach((it, i) => {
      const p = pos(it.x, it.y);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'mm-node' + (it.id === cur ? ' is-cur' : ''));
      g.setAttribute('data-id', it.id);
      g.setAttribute('id', 'mm-n-' + it.id);
      g.setAttribute('role', 'option');
      g.setAttribute('aria-label', (it.kind === 'galaxy' ? '星系 ' : it.kind === 'system' ? '恒星系 ' : '知识点 ') + it.name);
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', p.x.toFixed(1));
      c.setAttribute('cy', p.y.toFixed(1));
      c.setAttribute('r', (it.kind === 'galaxy' ? 5 : it.kind === 'system' ? 4.2 : 3.4).toFixed(1));
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      t.textContent = it.name;
      g.appendChild(c); g.appendChild(t);
      svg.appendChild(g);
      it.g = g; it.circle = c; it.px = p.x; it.py = p.y;
    });
    activeIdx = -1;
    if (svg.getAttribute('aria-activedescendant')) svg.removeAttribute('aria-activedescendant');
    paintCur();
  }

  /* 宇宙层公转：只改坐标，不重建 DOM */
  function syncPositions() {
    if (!items.length || !LA.scenes || !LA.scenes.current) return;
    if (LA.scenes.current.spec.level !== 0) return;
    const nodes = LA.scenes.current.nodes;
    items.forEach((it) => { const n = nodes.get(it.id); if (n) { it.x = n.x; it.y = n.y; } });
    const pos = project(items);
    items.forEach((it) => {
      if (!it.circle) return;
      const p = pos(it.x, it.y);
      it.circle.setAttribute('cx', p.x.toFixed(1));
      it.circle.setAttribute('cy', p.y.toFixed(1));
      it.px = p.x; it.py = p.y;
    });
  }

  /* ---------- 对外 ---------- */
  MM.refresh = function () {
    if (!box) return;
    render();
    // 位置若越界（窗口变小）重新钳制
    const r = box.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) {
      applyPos(r.left, r.top);
    }
  };

  MM.init = function () {
    box = document.getElementById('minimap');
    svg = document.getElementById('mm-svg');
    head = document.getElementById('mm-head');
    foldBtn = document.getElementById('mm-fold');
    bodyEl = document.getElementById('mm-body');
    titleEl = document.getElementById('mm-level');
    if (!box || !svg || !head || !foldBtn) return;

    setFold(U.store.get('mm.fold', isMobile()), true);
    const pos = U.store.get('mm.pos', null);
    if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') applyPos(pos.x, pos.y);

    foldBtn.addEventListener('click', (e) => { e.stopPropagation(); setFold(!box.classList.contains('collapsed')); });
    head.addEventListener('pointerdown', onDown);
    head.addEventListener('keydown', (e) => { if (e.key === 'Enter') setFold(!box.classList.contains('collapsed')); });

    svg.addEventListener('mouseover', (e) => {
      const g = e.target.closest ? e.target.closest('.mm-node') : null;
      if (!g) return;
      const it = byId.get(g.dataset.id);
      if (!it) return;
      const kind = it.kind === 'galaxy' ? '星系' : it.kind === 'system' ? '恒星系' : '知识点';
      let extra = '';
      if (it.kind === 'system' && D.systemMap[it.id]) extra = D.systemMap[it.id].chainNote || '';
      else if (it.kind === 'galaxy' && D.galaxyMap[it.id]) extra = D.galaxyMap[it.id].question || '';
      else if (it.kind === 'concept' && D.conceptMap[it.id]) extra = D.conceptMap[it.id].stub ? '骨架节点，第二步补齐' : U.lead(D.conceptMap[it.id].what || '', 60);
      let path = '';
      if (D.pathOf && (it.kind === 'system' || it.kind === 'concept')) {
        const p = D.pathOf(it.id);
        if (p) path = [p.g && p.g.name, p.s && p.s.name].filter(Boolean).join(' › ');
      }
      const html = '<div class="tt">' + kind + (path ? ' · ' + U.esc(path) : '') + '</div>' +
        '<div class="tn">' + U.esc(it.name) + '</div>' +
        (extra ? '<div class="tw">' + U.esc(extra) + '</div>' : '') +
        '<div class="te">点击飞过去 →</div>';
      const r = g.getBoundingClientRect();
      LA.tip.show(html, r.left + r.width / 2, r.top);
      if (LA.scenes && LA.scenes.peek) LA.scenes.peek(it.id);
    });
    svg.addEventListener('mouseout', (e) => {
      const g = e.target.closest ? e.target.closest('.mm-node') : null;
      if (g) {
        LA.tip.hide();
        if (LA.scenes && LA.scenes.peek) LA.scenes.peek(null);
      }
    });

    svg.addEventListener('click', (e) => {
      const g = e.target.closest ? e.target.closest('.mm-node') : null;
      if (!g || dragged) return;
      go(g.dataset.id);
    });
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIdx + 1 < 0 ? 0 : activeIdx + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIdx <= 0 ? items.length - 1 : activeIdx - 1); }
      else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
      else if (e.key === 'End') { e.preventDefault(); setActive(items.length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const it = items[activeIdx];
        if (it) go(it.id);
      }
    });
    svg.addEventListener('focus', () => { if (activeIdx < 0) setActive(0); });
    svg.addEventListener('blur', () => {
      items.forEach((it) => { if (it.g) it.g.classList.remove('is-active'); });
      activeIdx = -1;
      svg.removeAttribute('aria-activedescendant');
    });
    svg.addEventListener('mousemove', (e) => {
      const g = e.target.closest ? e.target.closest('.mm-node') : null;
      if (!g) return;
      const i = items.findIndex((it) => it.id === g.dataset.id);
      if (i >= 0 && i !== activeIdx) {
        activeIdx = i;
        items.forEach((it, k) => { if (it.g) it.g.classList.toggle('is-active', k === i); });
      }
    });

    if (LA.nav && LA.nav.onChange) LA.nav.onChange(() => MM.refresh());

    // 宇宙层公转时同步缩略位置（约 8fps）
    let last = 0;
    if (LA.ticker) {
      LA.ticker.add((dt, now) => {
        if (!items.length || (LA.scenes.current && LA.scenes.current.spec.level !== 0)) return;
        if (now - last < 120) return;
        last = now;
        syncPositions();
      });
    }
    MM.refresh();
  };

  MM.setFold = setFold;
  MM.isOpen = () => !!box && !box.classList.contains('collapsed');
})();

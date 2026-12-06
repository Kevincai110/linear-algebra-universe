/* 启动、控件、快捷键、转场编排 */
(function () {
  const LA = window.LA;
  const U = LA.util;

  /* ---------- 错误兜底 ---------- */
  function showErr(msg) {
    const e = document.getElementById('err');
    if (!e) return;
    e.hidden = false;
    e.textContent = '⚠ ' + msg;
  }
  window.addEventListener('error', (ev) => showErr(ev.message || '脚本错误'));
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason;
    showErr((r && r.message) || '异步错误');
  });

  /* ---------- 减少动画 ---------- */
  const prefers = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DIAG = /[?&]diag(=1)?(&|$)/.test(location.search);
  const stored = U.store.get('rm', null);
  const rm = stored == null ? prefers : !!stored;
  if (rm) document.body.classList.add('rm');

  function flashCrumbs() {
    const c = document.getElementById('crumbs');
    if (!c) return;
    const bs = U.qsa('button', c);
    bs.forEach((b, i) => {
      b.style.animation = 'none';
      void b.offsetWidth;
      b.style.animation = 'crumbPulse .55s ease ' + (i * 110) + 'ms both';
    });
  }
  LA.flashCrumbs = flashCrumbs;

  /* ---------- 入场 ---------- */
  async function boot() {
    if (U.instant || /[?&]diag=1/.test(location.search)) document.body.classList.add('nofx');
    const meta = LA.data.raw.meta || {};
    const tag = document.getElementById('load-tagline');
    if (tag) tag.textContent = meta.tagline || '';

    LA.panel.init();
    LA.search.init();
    LA.canvas.init();

    const ks = await LA.katex.ensure();
    const sc = await LA.scenes.show({ level: 0 }, 'boot');

    const targets = LA.data.galaxies.map((g) => {
      const n = sc.nodes.get(g.id);
      return n ? { x: window.innerWidth / 2 + n.x, y: window.innerHeight / 2 + n.y } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    });

    sc.nodes.forEach((n) => { n.el.style.opacity = '0'; });
    sc.gEl.style.opacity = '0';

    LA.ticker.add((t) => LA.scenes.tick(t));

    const loading = document.getElementById('loading');
    if (loading) loading.classList.add('done');
    const splash = document.getElementById('boot-splash');
    if (splash) setTimeout(() => splash.remove(), 60);

    setTimeout(() => {
      LA.canvas.intro(targets, 1650);
      LA.scenes.reveal(sc);
    }, 240);

    if (LA.minimap) LA.minimap.init();
    if (LA.anno) LA.anno.init();
    if (LA.mindmap) LA.mindmap.init();
    setTimeout(() => {
      try { LA.nav.applyHash(); } catch (e) { console.error(e); }
      if (DIAG) setTimeout(runDiag, 900);
    }, U.instant ? 120 : 3000);


    if (ks !== 'ready') {
      setTimeout(() => LA.toast('公式库未加载（可能离线）：先以 TeX 原文显示，联网刷新即可恢复。', 5200), 3200);
    }

    /* 窗口尺寸变化：重建当前场景 */
    window.addEventListener('resize', U.debounce(() => {
      LA.scenes.rebuild();
      if (LA.minimap) LA.minimap.refresh();
    }, 240));
  }


  /* ---------- 开发自检：?diag=1 输出布局诊断 JSON ---------- */
  function rect(o) { return { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) }; }
  function runDiag() {
    const out = document.getElementById('diag');
    if (!out || !DIAG) return;
    const scene = document.querySelector('#stage .scene.is-live') || document.querySelector('#stage .scene');
    if (!scene) return;
    const nodes = Array.from(scene.querySelectorAll('.node'));
    const rows = nodes.map((n) => {
      const b = n.querySelector('.node-body');
      const l = n.querySelector('.node-label');
      return { id: n.dataset.id, kind: (n.className.match(/n-(\w+)/) || [])[1], body: rect(b.getBoundingClientRect()), label: rect(l.getBoundingClientRect()) };
    });
    const inter = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    const labelOverlaps = [];
    const bodyOverlaps = [];
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        if (inter(rows[i].label, rows[j].label)) labelOverlaps.push([rows[i].id, rows[j].id]);
        if (inter(rows[i].body, rows[j].body)) bodyOverlaps.push([rows[i].id, rows[j].id]);
      }
    }
    const vw = window.innerWidth, vh = window.innerHeight;
    const outOfView = rows.filter((r) => r.body.x + r.body.w < 0 || r.body.y + r.body.h < 40 || r.body.x > vw || r.body.y > vh).map((r) => r.id);
    const outLabels = rows.filter((r) => r.label.w > 0 && (r.label.x < 2 || r.label.y < 40 || r.label.x + r.label.w > vw - 2 || r.label.y + r.label.h > vh - 2)).map((r) => r.id);
    const panelEl = document.getElementById('panel');
    const pbody = panelEl.querySelector('.p-body');
    const rep = {
      level: scene.dataset.level,
      vw, vh,
      nodeCount: rows.length,
      kinds: rows.reduce((m, r) => { m[r.kind] = (m[r.kind] || 0) + 1; return m; }, {}),
      edges: scene.querySelectorAll('.edge').length,
      katex: document.querySelectorAll('.katex').length,
      fallback: document.querySelectorAll('.tex-fallback').length,
      labelOverlaps: labelOverlaps.slice(0, 12),
      bodyOverlaps: bodyOverlaps.slice(0, 8),
      outOfView,
      outLabels,
      labelW: Math.round(rows.reduce((a, r) => a + r.label.w, 0) / Math.max(1, rows.length)),
      panel: pbody ? { open: document.body.classList.contains('panel-open'), w: Math.round(panelEl.getBoundingClientRect().width), h: Math.round(panelEl.getBoundingClientRect().height), scrollH: pbody.scrollHeight, clientH: pbody.clientHeight, overflowX: pbody.scrollWidth > pbody.clientWidth + 2 } : null,
      scroll: { docH: document.documentElement.scrollHeight, docW: document.documentElement.scrollWidth },
      rows: rows.map((r) => ({ id: r.id, kind: r.kind, body: r.body, label: r.label })),
      panelTitle: (document.querySelector('.p-title') || {}).textContent || '',
      openThms: Array.from(document.querySelectorAll('.thm.open')).map((t) => t.dataset.thm),
      proofH: Array.from(document.querySelectorAll('.thm.open .proof')).map((p) => Math.round(p.getBoundingClientRect().height)),
      secTexts: Array.from(document.querySelectorAll('.sec p.lead')).map((p) => p.textContent.slice(0, 24)),
      errText: (document.getElementById('err').textContent || '').slice(0, 120)
    };
    out.textContent = 'DIAG ' + JSON.stringify(rep);
    out.hidden = false;
  }
  LA.runDiag = runDiag;

  /* ---------- 控件 ---------- */
  function wire() {
    const btnRm = document.getElementById('btn-rm');
    if (btnRm) {
      btnRm.setAttribute('aria-pressed', String(document.body.classList.contains('rm')));
      btnRm.addEventListener('click', () => {
        const on = !document.body.classList.contains('rm');
        document.body.classList.toggle('rm', on);
        U.store.set('rm', on);
        btnRm.setAttribute('aria-pressed', String(on));
        if (on) {
          LA.scenes.rebuild();
          LA.toast('已减少动画：不再有公转、流动光点与逐行展开。');
        } else {
          LA.scenes.rebuild();
        }
      });
    }

    const home = document.getElementById('btn-home');
    if (home) home.addEventListener('click', () => LA.nav.toUniverse());

    const brand = document.getElementById('crumb-home');
    if (brand) brand.addEventListener('click', () => {
      if (LA.mindmap) LA.mindmap.toggle();
    });

    const backdrop = document.getElementById('backdrop');
    if (backdrop) backdrop.addEventListener('click', () => { if (LA.panel.isOpen()) LA.nav.exitFocus(); });

    const help = document.getElementById('help');
    const openHelp = () => { if (help) { help.hidden = false; } };
    const closeHelp = () => { if (help) { help.hidden = true; } };
    const btnHelp = document.getElementById('btn-help');
    if (btnHelp) btnHelp.addEventListener('click', openHelp);
    const hc = document.getElementById('help-close');
    if (hc) hc.addEventListener('click', closeHelp);
    if (help) help.addEventListener('click', (e) => { if (e.target === help) closeHelp(); });
    LA.openHelp = openHelp;

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (help && !help.hidden) { closeHelp(); return; }
        if (LA.search && LA.search.isOpen()) { LA.search.close(); return; }
        if (LA.anno && LA.anno.isBusy && LA.anno.isBusy()) { LA.anno.escape(); return; }
        if (LA.panel && LA.panel.isOpen()) { LA.nav.exitFocus(); return; }
        if (LA.mindmap && LA.mindmap.isOpen()) { LA.mindmap.close(); return; }
        const ae = document.activeElement;
        if (ae && ae.id === 'search') { ae.blur(); return; }
        LA.nav.back();
        return;
      }
      if (e.key === '/' && (LA.panel && LA.panel.isOpen())) return;
      if (e.key === '?' && !/input|textarea/i.test((document.activeElement || {}).tagName || '')) {
        e.preventDefault();
        if (help && help.hidden) openHelp(); else closeHelp();
      }
    });
  }

  /* 启动 */
  function start() {
    wire();
    boot().catch((e) => {
      console.error(e);
      showErr('启动失败：' + (e && e.message ? e.message : e));
      const loading = document.getElementById('loading');
      if (loading) loading.classList.add('done');
      const splash = document.getElementById('boot-splash');
      if (splash) splash.remove();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* 数据索引 + 导航状态机（镜头飞行队列、面包屑、返回原处、深链） */
(function () {
  const LA = window.LA;
  const U = LA.util;

  /* ============ 数据索引 ============ */
  const D = (LA.data = {});
  const raw = window.LA_UNIVERSE || { galaxies: [], edges: [] };

  D.raw = raw;
  D.plain = (s) => U.plain(s);
  D.galaxies = [];
  D.systems = [];
  D.concepts = [];
  D.theorems = [];
  D.galaxyMap = {};
  D.systemMap = {};
  D.conceptMap = {};
  D.theoremMap = {};
  D.conceptIdsBySystem = {};

  (raw.galaxies || []).forEach((g, gi) => {
    g.index = gi;
    g.kind = 'galaxy';
    D.galaxies.push(g);
    D.galaxyMap[g.id] = g;
    (g.systems || []).forEach((s) => {
      s.kind = 'system';
      s.galaxyId = g.id;
      s.index = D.systems.length;
      D.systems.push(s);
      D.systemMap[s.id] = s;
      D.conceptIdsBySystem[s.id] = [];
      (s.concepts || []).forEach((c) => {
        c.kind = 'concept';
        c.galaxyId = g.id;
        c.systemId = s.id;
        c.index = D.concepts.length;
        D.concepts.push(c);
        D.conceptMap[c.id] = c;
        D.conceptIdsBySystem[s.id].push(c.id);
        (c.theorems || []).forEach((t) => {
          t.conceptId = c.id;
          D.theoremMap[t.id] = t;
          D.theorems.push(t);
        });
      });
    });
  });

  D.edges = (raw.edges || []).filter((e) => D.galaxyMap[e.from] || D.systemMap[e.from] || D.conceptMap[e.from]);
  D.edgeFrom = {};
  D.edgeTo = {};
  D.edges.forEach((e) => {
    (D.edgeFrom[e.from] = D.edgeFrom[e.from] || []).push(e);
    (D.edgeTo[e.to] = D.edgeTo[e.to] || []).push(e);
  });

  D.galaxyOf = (id) => D.conceptMap[id] || D.systemMap[id] || D.galaxyMap[id] || null;

  D.pathOf = function (id) {
    const c = D.conceptMap[id];
    if (c) return { g: D.galaxyMap[c.galaxyId], s: D.systemMap[c.systemId], c };
    const s = D.systemMap[id];
    if (s) return { g: D.galaxyMap[s.galaxyId], s, c: null };
    const g = D.galaxyMap[id];
    if (g) return { g, s: null, c: null };
    return null;
  };

  D.labelPath = function (id) {
    const p = D.pathOf(id);
    if (!p) return '';
    return [p.g && p.g.name, p.s && p.s.name, p.c && p.c.name].filter(Boolean).join(' › ');
  };

  D.edgesFor = function (level, ctx) {
    if (level === 0) return D.edges.filter((e) => e.type === 'galaxy' || e.type === 'wormhole');
    if (level === 1) {
      return D.edges.filter((e) => {
        if (e.type !== 'system') return false;
        const a = D.systemMap[e.from], b = D.systemMap[e.to];
        return a && b && a.galaxyId === ctx && b.galaxyId === ctx;
      });
    }
    return D.edges.filter((e) => {
      if (e.type !== 'concept') return false;
      const a = D.conceptMap[e.from], b = D.conceptMap[e.to];
      return a && b && a.systemId === ctx && b.systemId === ctx;
    });
  };

  /* 搜索索引 */
  D.searchIndex = [];
  D.concepts.forEach((c) => {
    D.searchIndex.push({
      id: c.id, kind: 'concept', name: c.name,
      path: D.labelPath(c.id),
      text: [c.name, D.plain(c.what || ''), D.plain(c.origin || ''), D.plain(c.why || ''),
        (c.angles || []).map(D.plain).join(' '), (c.theorems || []).map((t) => t.title + ' ' + D.plain(t.statement)).join(' ')].join(' '),
      stub: !!c.stub
    });
    (c.theorems || []).forEach((t) => {
      D.searchIndex.push({
        id: t.id, kind: 'theorem', name: t.title || '定理', conceptId: c.id,
        path: D.labelPath(c.id), text: [t.title, D.plain(t.statement)].join(' ')
      });
    });
  });
  D.systems.forEach((s) => D.searchIndex.push({
    id: s.id, kind: 'system', name: s.name, path: D.galaxyMap[s.galaxyId].name,
    text: [s.name, D.plain(s.chainNote || '')].join(' '), stub: true
  }));
  D.galaxies.forEach((g) => D.searchIndex.push({
    id: g.id, kind: 'galaxy', name: g.name, path: '宇宙',
    text: [g.name, g.question, D.plain(g.intro || '')].join(' ')
  }));

  /* ============ 导航状态机 ============ */
  const state = { level: 0, g: null, s: null, c: null };
  const retStack = [];
  const listeners = [];
  let busy = false;

  const nav = (LA.nav = {
    state,
    retStack,
    isBusy: () => busy,
    onChange(fn) { listeners.push(fn); fn(state); },
    getReturnLabel() {
      const top = retStack[retStack.length - 1];
      if (!top) return '';
      const p = D.pathOf(top.c || top.s || top.g);
      return p && (p.c || p.s || p.g) ? (p.c || p.s || p.g).name : '原处';
    },
    returnDepth: () => retStack.length
  });

  function emit() { listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } }); }

  function setState(patch) { Object.assign(state, patch); }

  function updateUI() {
    renderCrumbs();
    hashWrite();
    emit();
  }

  function hashWrite() {
    const seg = [state.g, state.s, state.c].filter(Boolean).join('/');
    const want = seg ? '#' + seg : '#';
    if (location.hash === want) return;
    // 前进式导航压栈，浏览器后退键才能逐层退回
    try { history.pushState(null, '', want); } catch (e) {}
    lastHash = want.replace(/^#/, '');
  }

  function renderCrumbs() {
    const el = document.getElementById('crumbs');
    if (!el) return;
    const parts = [{ label: '宇宙', act: () => nav.toUniverse(), home: true }];
    const g = state.g && D.galaxyMap[state.g];
    const s = state.s && D.systemMap[state.s];
    const c = state.c && D.conceptMap[state.c];
    if (g) parts.push({ label: g.name, act: () => nav.toGalaxy(g.id) });
    if (s) parts.push({ label: s.name, act: () => nav.toSystem(s.id) });
    if (c) parts.push({ label: c.name, act: null });
    el.innerHTML = '';
    parts.forEach((p, i) => {
      if (i) {
        const sep = U.el('span', 'sep', '›');
        el.appendChild(sep);
      }
      const b = U.el('button', p.home ? 'home' : (p.act ? '' : 'cur'), p.label);
      if (p.act) b.addEventListener('click', p.act);
      else { b.setAttribute('aria-current', 'true'); }
      el.appendChild(b);
    });
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    document.body.classList.add('nav-busy');
    try { await fn(); }
    catch (e) { console.error(e); LA.toast('转场出错：' + (e && e.message ? e.message : e)); }
    finally {
      busy = false;
      document.body.classList.remove('nav-busy');
    }
  }

  /* ---- 内部动作（不设 busy 保护） ---- */
  async function enterGalaxy(gid, mode, origin) {
    LA.panel.close();
    await LA.scenes.show({ level: 1, g: gid }, mode || 'down', origin);
    setState({ level: 1, g: gid, s: null, c: null });
    updateUI();
  }

  async function enterSystem(sid, mode, origin) {
    const s = D.systemMap[sid];
    if (!s) return;
    LA.panel.close();
    await LA.scenes.show({ level: 2, g: s.galaxyId, s: sid }, mode || 'down', origin);
    setState({ level: 2, g: s.galaxyId, s: sid, c: null });
    updateUI();
  }

  async function doFocus(cid, opts) {
    const c = D.conceptMap[cid];
    if (!c) return;
    if (state.c === cid) {
      LA.panel.open(cid, opts);
      return;
    }
    if (LA.panel.isOpen()) LA.panel.close();
    setState({ level: 3, c: cid });
    await LA.scenes.focus(cid);
    LA.panel.open(cid, opts);
    updateUI();
  }

  async function doExitFocus() {
    LA.panel.close();
    setState({ level: 2, c: null });
    await LA.scenes.unfocus();
    updateUI();
  }

  async function doReturn() {
    const snap = retStack.pop();
    if (!snap) return;
    if (snap.level === 3) {
      if (state.s !== snap.s) {
        await LA.scenes.show({ level: 2, g: snap.g, s: snap.s }, 'jump');
        setState({ level: 2, g: snap.g, s: snap.s, c: null });
      }
      await doFocus(snap.c, { theoremId: snap.theorem, noReturn: true });
      LA.panel.restore(snap);
      updateUI();
    } else if (snap.level === 2) {
      if (state.s !== snap.s) {
        await LA.scenes.show({ level: 2, g: snap.g, s: snap.s }, 'jump');
        setState({ level: 2, g: snap.g, s: snap.s, c: null });
        updateUI();
      }
    } else if (snap.level === 1) {
      if (state.g !== snap.g || state.level !== 1) {
        await LA.scenes.show({ level: 1, g: snap.g }, 'up');
        setState({ level: 1, g: snap.g, s: null, c: null });
        updateUI();
      }
    } else {
      await LA.scenes.show({ level: 0 }, 'up');
      setState({ level: 0, g: null, s: null, c: null });
      updateUI();
    }
  }

  function snapshot() {
    return {
      level: state.level, g: state.g, s: state.s, c: state.c,
      theorem: (LA.panel && LA.panel.currentTheorem && LA.panel.currentTheorem()) || null,
      scroll: LA.panel ? LA.panel.scrollTop() : 0,
      open: LA.panel ? LA.panel.openIds() : []
    };
  }

  /* ---- 对外动作 ---- */
  nav.toUniverse = () => run(async () => {
    if (state.level === 0) return;
    LA.panel.close();
    await LA.scenes.show({ level: 0 }, 'up');
    setState({ level: 0, g: null, s: null, c: null });
    retStack.length = 0;
    updateUI();
  });

  nav.toGalaxy = (gid, origin) => run(async () => {
    if (!D.galaxyMap[gid]) return;
    if (state.level === 1 && state.g === gid) return;
    const mode = state.level === 0 ? 'down' : 'up';
    await enterGalaxy(gid, mode, origin);
  });

  nav.toSystem = (sid) => run(async () => {
    const s = D.systemMap[sid];
    if (!s) return;
    if (state.s === sid && state.level === 3) { await doExitFocus(); return; }
    if (state.s === sid && state.level === 2) return;
    const mode = state.level <= 1 ? 'down' : 'up';
    await enterSystem(sid, mode);
  });

  nav.focusConcept = (cid, opts) => run(async () => {
    const c = D.conceptMap[cid];
    if (!c) { LA.toast('骨架里还没有这个知识点'); return; }
    if (state.s !== c.systemId) {
      retStack.push(snapshot());
      await enterSystem(c.systemId, 'jump');
      await doFocus(cid, opts);
      return;
    }
    if (opts && opts.noReturn === false) retStack.push(snapshot());
    await doFocus(cid, opts);
  });

  nav.flyToConcept = (cid, opts) => run(async () => {
    const c = D.conceptMap[cid];
    if (!c) { LA.toast('该引用暂时无法跳转'); return; }
    const o = opts || {};
    if (o.from === 'ref' || o.from === 'related' || o.from === 'search') retStack.push(snapshot());
    if (state.s !== c.systemId) {
      await enterSystem(c.systemId, 'jump');
      await doFocus(cid, { theoremId: o.theoremId });
    } else {
      await doFocus(cid, { theoremId: o.theoremId });
    }
  });

  nav.returnToOrigin = () => run(async () => {
    if (!retStack.length) return;
    await doReturn();
  });

  nav.exitFocus = () => run(async () => {
    if (state.level !== 3) return;
    await doExitFocus();
  });

  nav.back = () => run(async () => {
    if (retStack.length && state.level === 3) { await doReturn(); return; }
    if (state.level === 3) { await doExitFocus(); return; }
    if (state.level === 2) { await enterGalaxy(state.g, 'up'); return; }
    if (state.level === 1) {
      await LA.scenes.show({ level: 0 }, 'up');
      setState({ level: 0, g: null, s: null, c: null });
      retStack.length = 0;
      updateUI();
      return;
    }
  });

  nav.applyHash = function () {
    const h = decodeURIComponent((location.hash || '').replace(/^#/, ''));
    if (!h) { nav.toUniverse(); return true; }
    const p = h.split('/');
    const g = D.galaxyMap[p[0]], s = D.systemMap[p[1]], c = D.conceptMap[p[2]];
    const thm = p[3] && D.theoremMap[p[3]];
    if (c) { nav.flyToConcept(c.id, { noReturn: true, theoremId: thm ? thm.id : undefined }); return true; }
    if (s) { nav.toSystem(s.id); return true; }
    if (g) { nav.toGalaxy(g.id); return true; }
    return false;
  };

  /* 浏览器前进/后退与手改 hash：
     一次 hash 变化会同时触发 popstate 与 hashchange，这里合并成一次处理，
     并记住目标 hash（避免被 hashWrite 改写成三段后重复应用、把已展开的证明重置）。 */
  let lastHash = (location.hash || '').replace(/^#/, '');
  let hashTimer = 0;
  function onHashNav() {
    const h = decodeURIComponent((location.hash || '').replace(/^#/, ''));
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      if (h === lastHash) return;
      lastHash = h;
      try { nav.applyHash(); } catch (e) { console.error(e); }
    }, 40);
  }
  window.addEventListener('popstate', onHashNav);
  window.addEventListener('hashchange', onHashNav);

  /* 供外部（搜索、连线）使用的统一跳转 */
  nav.jumpTo = function (id, opts) {
    if (D.conceptMap[id]) return nav.flyToConcept(id, opts);
    if (D.systemMap[id]) return nav.toSystem(id);
    if (D.galaxyMap[id]) return nav.toGalaxy(id);
  };
})();

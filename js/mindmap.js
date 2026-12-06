/* 思维导图侧栏：以树形列出当前页面里的模块与它们的依赖关系
   数据全部来自 LA.scenes.current.nodes 与 LA.data.edgesFor(...)，点击节点直接导航。 */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const D = LA.data;

  const M = (LA.mindmap = {});
  let box = null, bodyEl = null, subEl = null, btn = null, closeBtn = null;
  let open = false;

  function isMobile() { return U.isMobile(); }

  function esc(s) { return U.esc(s == null ? '' : s); }

  function curState() { return (LA.nav && LA.nav.state) || {}; }

  function nameOf(id) {
    const c = D.conceptMap[id]; if (c) return c.name;
    const s = D.systemMap[id]; if (s) return s.name;
    const g = D.galaxyMap[id]; if (g) return g.name;
    return id;
  }

  function kindOf(id) {
    if (D.conceptMap[id]) return 'concept';
    if (D.systemMap[id]) return 'system';
    if (D.galaxyMap[id]) return 'galaxy';
    return 'node';
  }

  /* 当前层里与某个节点相关的连线（只取本层可见的） */
  function linksOf(sc) {
    const out = new Map();
    (sc.edgeItems || []).forEach((e) => {
      const spec = e.spec;
      if (!spec || !spec.from || !spec.to) return;
      if (!out.has(spec.from)) out.set(spec.from, []);
      out.get(spec.from).push({ to: spec.to, label: spec.label || '', type: spec.type });
    });
    return out;
  }

  function chips(list) {
    if (!list || !list.length) return '';
    return '<div class="mind-chips">' + list.slice(0, 4).map((x) =>
      '<button class="mind-chip" type="button" data-goto="' + esc(x.to) + '" title="' + esc(x.label) + '">→ ' +
      esc(nameOf(x.to)) + '</button>').join('') + '</div>';
  }

  function heading(sc) {
    const st = curState();
    if (st.c) { const c = D.conceptMap[st.c]; return c ? c.name : '知识点'; }
    if (sc.spec.level === 2) { const s = D.systemMap[sc.spec.s]; return s ? s.name : '恒星系'; }
    if (sc.spec.level === 1) { const g = D.galaxyMap[sc.spec.g]; return g ? g.name : '星系'; }
    return '整个宇宙';
  }

  function subline(sc) {
    if (sc.spec.level === 0) return '9 个星系 · 一条问题链';
    if (sc.spec.level === 1) return (sc.nodes.size - 1) + ' 个恒星系';
    if (sc.spec.level === 2) return (sc.nodes.size - 1) + ' 个知识点';
    return '四段式 + 定理与证明';
  }

  function conceptExtras(c) {
    let out = '';
    const thms = (c && c.theorems) || [];
    if (thms.length) {
      out += '<div class="mind-chips">' + thms.slice(0, 5).map((t) =>
        '<span class="mind-chip tag">' + esc(t.type === 'definition' ? '定义' : t.type === 'property' ? '性质' : t.type === 'corollary' ? '推论' : t.type === 'example' ? '例' : '定理') +
        ' · ' + esc(t.title || '') + '</span>').join('') + '</div>';
    }
    const rels = (c && c.related) || [];
    if (rels.length) {
      out += '<div class="mind-chips">' + rels.slice(0, 4).map((r) => {
        const id = typeof r === 'string' ? r : r.target;
        return '<button class="mind-chip rel" type="button" data-goto="' + esc(id) + '" title="' +
          esc((r && r.note) || '') + '">↔ ' + esc(nameOf(id)) + '</button>';
      }).join('') + '</div>';
    }
    return out;
  }

  function sectionsOf() {
    return ['它是什么', '它怎么来的', '为什么需要它', '另一角度的理解', '定理 · 性质 · 定义'];
  }

  function render() {
    if (!bodyEl) return;
    const sc = LA.scenes && LA.scenes.current;
    if (!sc) { bodyEl.innerHTML = '<div class="mind-empty">星图还没建好</div>'; return; }
    const st = curState();
    const links = linksOf(sc);
    const row = (id) => {
      const k = kindOf(id);
      const cur = (st.c === id || (!st.c && (st.s === id || st.g === id)));
      return '<button class="mind-node' + (cur ? ' is-cur' : '') + '" type="button" data-goto="' + esc(id) + '">' +
        '<span class="k">' + (k === 'galaxy' ? '星系' : k === 'system' ? '恒星系' : '知识点') + '</span>' +
        '<span class="nm">' + esc(nameOf(id)) + '</span>' +
        (cur ? '<span class="st">当前</span>' : '') + '</button>' + chips(links.get(id));
    };

    let html = '<ul class="mind-tree">';
    html += '<li><div class="mind-node is-root">' + esc(heading(sc)) + '<span class="st">' + esc(subline(sc)) + '</span></div><ul>';

    if (st.c && D.conceptMap[st.c]) {
      // 知识点页：四段式 + 定理 + 关联
      const c = D.conceptMap[st.c];
      html += '<li>' + row(c.id) + '</li>';
      html += '<li><ul>' + sectionsOf().map((t) => '<li><div class="mind-node is-sec">' + esc(t) + '</div></li>').join('') + '</ul></li>';
      html += '<li>' + conceptExtras(c) + '</li>';
    } else {
      const nodes = [];
      sc.nodes.forEach((n) => {
        if (n.kind === 'galaxy' && sc.spec.level === 1) return; // 中心节点单独处理
        if (n.kind === 'system' && sc.spec.level === 2) return;
        nodes.push(n.id);
      });
      if (sc.spec.level === 1) nodes.unshift(sc.spec.g);
      if (sc.spec.level === 2) nodes.unshift(sc.spec.s);
      nodes.forEach((id) => {
        const k = kindOf(id);
        html += '<li>' + row(id);
        if (k === 'concept') {
          const c = D.conceptMap[id];
          html += conceptExtras(c);
        }
        html += '</li>';
      });
    }

    html += '</ul></li></ul>';
    bodyEl.innerHTML = html;
    subEl.textContent = heading(sc);

    bodyEl.querySelectorAll('[data-goto]').forEach((b) => {
      b.addEventListener('click', () => go(b.dataset.goto));
    });
  }

  function go(id) {
    if (!id) return;
    if (isMobile()) setOpen(false);
    if (D.conceptMap[id]) LA.nav.flyToConcept(id, { from: 'mindmap' });
    else if (D.systemMap[id]) LA.nav.toSystem(id);
    else if (D.galaxyMap[id]) LA.nav.toGalaxy(id);
  }

  function setOpen(v) {
    open = !!v;
    document.body.classList.toggle('mind-open', open);
    if (box) box.setAttribute('aria-hidden', String(!open));
    if (btn) {
      btn.setAttribute('aria-pressed', String(open));
      btn.classList.toggle('on', open);
    }
    if (open) render();
  }

  M.toggle = () => setOpen(!open);
  M.close = () => setOpen(false);
  M.isOpen = () => open;

  M.refresh = () => { if (open) render(); };

  M.init = function () {
    box = document.getElementById('mind');
    bodyEl = document.getElementById('mind-body');
    subEl = document.getElementById('mind-sub');
    btn = document.getElementById('btn-mind');
    closeBtn = document.getElementById('mind-close');
    if (!box || !bodyEl || !btn) return;
    btn.addEventListener('click', () => M.toggle());
    if (closeBtn) closeBtn.addEventListener('click', () => M.close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'm' || e.key === 'M') {
        const ae = document.activeElement || {};
        if (/input|textarea/i.test(ae.tagName || '')) return;
        if ((LA.panel && LA.panel.isOpen()) || (LA.search && LA.search.isOpen())) return;
        if (document.getElementById('help') && !document.getElementById('help').hidden) return;
        e.preventDefault();
        M.toggle();
      }
    });
    if (LA.nav && LA.nav.onChange) LA.nav.onChange(() => M.refresh());
    setOpen(false);
  };
})();

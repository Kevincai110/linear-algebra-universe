/* 全局搜索：输入「秩」直接飞到对应恒星 */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const D = LA.data;

  const S = (LA.search = {});
  let input = null, box = null;
  let items = [];
  let idx = -1;

  function score(entry, q) {
    const name = entry.name.toLowerCase();
    if (name === q) return 120;
    if (name.startsWith(q)) return 96;
    if (name.includes(q)) return 76;
    const i = entry.text.toLowerCase().indexOf(q);
    if (i >= 0) return 44 + Math.max(0, 12 - Math.floor(i / 40));
    return 0;
  }

  function render(list, q) {
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div class="sr-empty">没有找到「' + U.esc(q) + '」。试试：秩、行列式、特征值、克莱姆、最小二乘。</div>';
      box.hidden = false;
      items = []; idx = -1;
      return;
    }
    items = list; idx = 0;
    list.forEach((e, i) => {
      const el = U.el('div', 'sr-item' + (i === 0 ? ' on' : ''));
      const kindMap = { concept: '概念', theorem: '定理', system: '恒星系', galaxy: '星系' };
      el.innerHTML = '<span class="k">' + (kindMap[e.kind] || '') + '</span>' +
        '<span class="n">' + U.esc(e.name) + (e.stub ? ' <span style="color:#5d6c96;font-size:10px">骨架</span>' : '') + '</span>' +
        '<span class="p">' + U.esc(e.path || '') + '</span>';
      el.addEventListener('mousedown', (ev) => { ev.preventDefault(); go(e); });
      el.addEventListener('mouseenter', () => { idx = i; paint(); });
      box.appendChild(el);
    });
    box.hidden = false;
  }

  function paint() {
    U.qsa('.sr-item', box).forEach((n, i) => n.classList.toggle('on', i === idx));
  }

  function go(e) {
    hide();
    if (input) input.blur();
    if (e.kind === 'concept') LA.nav.flyToConcept(e.id, { from: 'search' });
    else if (e.kind === 'theorem') LA.nav.flyToConcept(e.conceptId, { from: 'search', theoremId: e.id });
    else if (e.kind === 'system') LA.nav.toSystem(e.id);
    else if (e.kind === 'galaxy') LA.nav.toGalaxy(e.id);
  }

  function hide() { if (box) box.hidden = true; idx = -1; }

  function search(q) {
    const query = q.trim().toLowerCase();
    if (!query) { hide(); return; }
    const scored = [];
    D.searchIndex.forEach((e) => {
      const sc = score(e, query);
      if (sc) scored.push({ e, sc });
    });
    // 同分时优先概念/定理：输入「秩」应飞向恒星而不是星系
    const rank = { concept: 0, theorem: 1, system: 2, galaxy: 3 };
    scored.sort((a, b) => b.sc - a.sc
      || (rank[a.e.kind] ?? 9) - (rank[b.e.kind] ?? 9)
      || a.e.name.length - b.e.name.length);
    render(scored.slice(0, 9).map((x) => x.e), q);
  }

  S.init = function () {
    input = document.getElementById('search');
    box = document.getElementById('search-results');
    if (!input || !box) return;
    input.addEventListener('input', () => search(input.value));
    input.addEventListener('focus', () => { if (input.value.trim()) search(input.value); });
    input.addEventListener('blur', () => setTimeout(hide, 160));
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); if (items.length) { idx = (idx + 1) % items.length; paint(); } }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (items.length) { idx = (idx - 1 + items.length) % items.length; paint(); } }
      else if (ev.key === 'Enter') { ev.preventDefault(); if (items[idx]) go(items[idx]); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); hide(); input.blur(); }
    });
    document.addEventListener('keydown', (ev) => {
      const modal = LA.panel && LA.panel.isOpen();
      if (modal) return;
      if (ev.key === '/' && document.activeElement !== input && !/input|textarea/i.test((document.activeElement || {}).tagName || '')) {
        ev.preventDefault(); input.focus();
      }
    });
    S.hide = hide;
    S.focus = () => input.focus();
    S.isOpen = () => !!(box && !box.hidden);
    S.close = () => { hide(); if (input) { input.value = ''; input.blur(); } };
  };
})();

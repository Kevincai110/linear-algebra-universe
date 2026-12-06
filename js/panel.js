/* 右侧详情面板：四段式、定理/性质/定义、逐行展开证明、引用悬浮与跳转、关联折叠 */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const D = LA.data;

  const P = (LA.panel = {});
  let panel = null;
  let curId = null;
  let openSet = new Set();
  let lastTheorem = null;

  const TYPE_LABEL = { definition: '定义', theorem: '定理', property: '性质', corollary: '推论', example: '例' };

  function targetName(id) {
    const c = D.conceptMap[id], s = D.systemMap[id], g = D.galaxyMap[id];
    return (c && c.name) || (s && s.name) || (g && g.name) || id;
  }

  function sectionHTML(num, title, body) {
    return '<section class="sec"><h2 class="sec-h"><span class="num">' + num + '</span>' + title + '</h2>' + body + '</section>';
  }

  function theoremCard(t, open) {
    const tl = TYPE_LABEL[t.type] || '定理';
    const proofLines = (t.proof || []).map((p, i) =>
      '<p style="animation-delay:' + (i * 70) + 'ms">' + U.rich(p) + '</p>').join('');
    let uses = '';
    const us = (t.uses || []).filter((id) => D.conceptMap[id] || D.galaxyMap[id] || D.systemMap[id]);
    if (us.length) {
      uses = '<div class="ref-used">本证明用到：' + us.map((id) =>
        '<a class="ref" data-ref="' + id + '" href="#' + id + '">' + U.esc(targetName(id)) + '</a>').join('、') + '</div>';
    }
    return '<div class="thm' + (open ? ' open' : '') + '" data-thm="' + t.id + '" data-type="' + t.type + '">' +
      '<div class="thm-top" role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<div class="thm-head"><span class="badge" data-t="' + t.type + '">' + tl + '</span>' +
          '<span class="thm-title">' + U.mathOnly(t.title || '') + '</span></div>' +
        '<div class="thm-state">' + U.rich(t.statement) + '</div>' +
        '<div class="thm-toggle">展开证明 <i>▸</i></div>' +
      '</div>' +
      '<div class="proof"><div class="proof-inner">' + proofLines + uses + '</div></div>' +
    '</div>';
  }

  function buildHTML(c) {
    const p = D.pathOf(c.id);
    const g = p.g, s = p.s;
    const chain = 'G' + (g.index + 1) + ' · ' + g.name + ' · 主线第 ' + (g.index + 1) + ' / 9 环';
    const head =
      '<div class="p-head">' +
        '<div class="p-top">' +
          '<button class="p-close" type="button" data-close aria-label="关闭并返回">✕</button>' +
          '<span>' + U.esc(g.name) + '</span><span class="dot">›</span><span>' + U.esc(s.name) + '</span>' +
          '<span class="spacer"></span>' +
          '<button class="p-return" type="button" data-return hidden>← 返回原处</button>' +
          '<button class="p-anno" type="button" data-anno-toggle aria-pressed="true" title="显示/隐藏批注气泡">批注</button>' +
        '</div>' +
        '<h1 class="p-title" id="panel-title">' + U.esc(c.name) + '</h1>' +
        (c.tex ? '<div class="p-tex">' + U.math(c.tex, false) + '</div>' : '') +
        '<div class="p-chainline">' + chain + '　·　恒星系：' + U.esc(s.name) + '</div>' +
      '</div>';

    let body = '';
    if (c.stub) {
      body = '<div class="stub-note"><b>这是一个骨架节点。</b><br>' +
        '它的位置、所属星系与它在主线上的因果关系都已经就位；四段式说明、定理与证明将在第二步补齐。' +
        '<div class="next">当前可用：面包屑与 Esc 返回、搜索、连线因果说明、' +
        (c.theorems ? '' : '以及它在整条问题链中的上游/下游。') + '</div></div>';
    } else {
      body += sectionHTML('01', '它是什么',
        '<p class="lead">' + U.rich(c.what) + '</p>');
      body += sectionHTML('02', '它怎么来的',
        '<p>' + U.rich(c.origin) + '</p>');
      body += sectionHTML('03', '为什么需要它',
        '<p>' + U.rich(c.why) + '</p>');
      body += sectionHTML('04', '另一角度的理解',
        '<ul class="angles">' + (c.angles || []).map((a) => '<li>' + U.rich(a) + '</li>').join('') + '</ul>');
      if ((c.theorems || []).length) {
        body += sectionHTML('05', '定理 · 性质 · 定义',
          (c.theorems || []).map((t) => theoremCard(t, openSet.has(t.id))).join(''));
      }
      body += '<section class="sec"><div class="rel-wrap' + (relOpen ? ' rel-open' : '') + '">' +
        '<button class="related-toggle" type="button" data-rel-toggle>' +
          '<span>关联</span><span class="cnt">' + ((c.related || []).length) + ' 条</span>' +
          '<i>▸</i></button><div class="rel-list">' +
        (c.related || []).map((r) => {
          const tp = D.pathOf(r.target);
          const nm = tp ? ((tp.c || tp.s || tp.g).name) : r.target;
          return '<button class="rel-item" type="button" data-rel="' + r.target + '">' +
            '<div class="rn">' + U.esc(nm) +
            (r.kind === 'wormhole' ? '<em class="worm">虫洞</em>' : '<em>依赖</em>') + '</div>' +
            '<div class="rt">' + U.mathOnly(r.note) + '</div></button>';
        }).join('') +
        '</div></div></section>';
    }
    return head + '<div class="p-body">' + body + '</div>';
  }

  let relOpen = false;

  function decorateRefs(root) {
    U.qsa('a.ref', root).forEach((a) => {
      const id = a.dataset.ref;
      const c = D.conceptMap[id], g = D.galaxyMap[id], s = D.systemMap[id];
      const desc = c ? U.firstSentence(c.what || '') : g ? g.question : s ? (s.chainNote || '') : '';
      const note = a.closest('.thm') ? ((D.theoremMap[a.closest('.thm').dataset.thm] || {}).refNotes || {})[id] : '';
      a.dataset.name = targetName(id);
      a.dataset.desc = desc;
      a.dataset.note = note || '';
      a.addEventListener('mouseenter', (ev) => {
        const html = '<div class="tt">引用 · 点击飞过去</div><div class="tn">' + U.esc(targetName(id)) + '</div>' +
          (desc ? '<div class="tw">' + U.esc(desc) + '</div>' : '') +
          (note ? '<div class="tw" style="color:#ffd9a0">为什么用到它：' + U.esc(note) + '</div>' : '');
        LA.tip.show(html, ev.clientX, ev.clientY - 6);
      });
      a.addEventListener('mousemove', (ev) => LA.tip.move(ev.clientX, ev.clientY - 6));
      a.addEventListener('mouseleave', () => LA.tip.hide());
    });
  }

  function toggleTheorem(card, force) {
    if (!card) return;
    const t = D.theoremMap[card.dataset.thm];
    const shouldOpen = force != null ? force : !card.classList.contains('open');
    card.classList.toggle('open', shouldOpen);
    const btn = card.querySelector('.thm-toggle');
    if (btn) btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    const top = card.querySelector('.thm-top');
    if (top) top.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    if (shouldOpen) {
      openSet.add(card.dataset.thm);
      lastTheorem = card.dataset.thm;
      // 重播逐行动画
      U.qsa('.proof p', card).forEach((p, i) => {
        p.style.animation = 'none';
        void p.offsetWidth;
        p.style.animation = '';
        p.style.animationDelay = (i * 70) + 'ms';
      });
    } else {
      openSet.delete(card.dataset.thm);
    }
  }

  let lastFocus = null;

  P.open = function (cid, opts) {
    const c = D.conceptMap[cid];
    if (!c || !panel) return;
    if (!P.isOpen()) lastFocus = document.activeElement;
    curId = cid;
    openSet = new Set();
    lastTheorem = null;
    relOpen = false;
    panel.innerHTML = buildHTML(c);
    panel.setAttribute('aria-hidden', 'false');
    panel.inert = false;
    document.body.classList.add('panel-open');
    decorateRefs(panel);
    const ret = panel.querySelector('[data-return]');
    if (ret) ret.hidden = !(LA.nav.retStack.length > 0);
    const bodyEl = panel.querySelector('.p-body');
    if (bodyEl) bodyEl.scrollTop = 0;
    if (opts && opts.theoremId) {
      const card = panel.querySelector('.thm[data-thm="' + opts.theoremId + '"]');
      if (card) {
        toggleTheorem(card, true);
        lastTheorem = opts.theoremId;
        setTimeout(() => { try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }, 120);
      }
    }
    if (LA.anno) LA.anno.apply(cid);
    setTimeout(() => {
      const cb = panel.querySelector('[data-close]');
      if (cb && document.body.classList.contains('panel-open')) { try { cb.focus({ preventScroll: true }); } catch (e) {} }
    }, U.instant ? 0 : 60);
  };

  let closedAt = 0;              // 面板开始淡出的时刻
  const FADE = 280;              // 与 CSS 里 #panel/#backdrop 的过渡时长一致
  P.close = function () {
    const back = lastFocus;
    lastFocus = null;
    if (P.isOpen()) closedAt = performance.now();
    if (panel) { panel.setAttribute('aria-hidden', 'true'); panel.inert = true; }
    document.body.classList.remove('panel-open');
    curId = null;
    if (back && back.isConnected && back.focus) {
      setTimeout(() => { try { back.focus({ preventScroll: true }); } catch (e) {} }, 20);
    }
  };

  P.isOpen = () => document.body.classList.contains('panel-open');
  /* 关面板的淡出还没走完时，等它走完再起飞：
     否则「卡片消失」和「星图飞走」两段动画叠在一起，看起来像画面被弹了一下 */
  P.settled = function () {
    if (P.isOpen()) return Promise.resolve();
    const left = FADE - (performance.now() - closedAt);
    if (!closedAt || left <= 0) return Promise.resolve();
    return new Promise((r) => setTimeout(r, left));
  };
  P.scrollTop = () => { const b = panel && panel.querySelector('.p-body'); return b ? b.scrollTop : 0; };
  P.openIds = () => Array.from(openSet);
  P.currentTheorem = () => lastTheorem;
  P.currentId = () => curId;

  P.restore = function (snap) {
    if (!snap || !panel) return;
    (snap.open || []).forEach((id) => {
      const card = panel.querySelector('.thm[data-thm="' + id + '"]');
      if (card && !card.classList.contains('open')) toggleTheorem(card, true);
    });
    lastTheorem = snap.theorem || lastTheorem;
    const b = panel.querySelector('.p-body');
    if (b) b.scrollTop = snap.scroll || 0;
  };

  P.init = function () {
    panel = document.getElementById('panel');
    if (!panel) return;
    panel.inert = true;
    panel.addEventListener('click', (ev) => {
      const t = ev.target;
      const annoBtn = t.closest('[data-anno-toggle]');
      if (annoBtn) { if (LA.anno) LA.anno.toggleHidden(); return; }
      const closeBtn = t.closest('[data-close]');
      if (closeBtn) { LA.nav.exitFocus(); return; }
      const retBtn = t.closest('[data-return]');
      if (retBtn) { LA.nav.returnToOrigin(); return; }
      const relToggle = t.closest('[data-rel-toggle]');
      if (relToggle) { relToggle.parentElement.classList.toggle('rel-open'); if (LA.anno) LA.anno.refresh(); return; }
      const rel = t.closest('[data-rel]');
      if (rel) { LA.nav.flyToConcept(rel.dataset.rel, { from: 'related' }); return; }
      const ref = t.closest('a.ref');
      if (ref) {
        ev.preventDefault();
        LA.nav.flyToConcept(ref.dataset.ref, { from: 'ref' });
        return;
      }
      const card = t.closest('.thm');
      if (card && (t.closest('.thm-toggle') || t.closest('.thm-top'))) {
        const isToggle = !!t.closest('.thm-toggle');
        const scope = t.closest('.thm-top');
        if (scope && !isToggle && t.closest('a')) return;
        toggleTheorem(card);
        if (LA.anno) setTimeout(() => LA.anno.refresh(), 420);
      }
    });
    panel.addEventListener('keydown', (ev) => {
      if (ev.key === 'Tab') {
        const list = Array.from(panel.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])'))
          .filter((el) => el.offsetParent !== null && !el.disabled);
        if (!list.length) return;
        const first = list[0], last = list[list.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const top = ev.target.closest && ev.target.closest('.thm-top');
      if (top) { ev.preventDefault(); toggleTheorem(top.closest('.thm')); }
    });
  };
})();

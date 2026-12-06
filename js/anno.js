/* 批注与文本标注：选中文字 → 荧光笔 / 字色 / 下划线 / 批注气泡
   数据按知识点存在 localStorage（lauv.anno.<conceptId>）。
   锚定方式：保存「原文 + 前后各 24 字 + 所在段落」；每次渲染后按文本重新贴合，
   因此换窗口、展开证明、重新打开都不会丢。公式（KaTeX）内部不包裹，只跳过。 */
(function () {
  const LA = window.LA;
  const U = LA.util;

  const A = (LA.anno = {});

  let bar = null, pop = null, quoteEl = null, textEl = null;
  let panel = null;
  let curCid = null;
  let pending = null;
  let pendingAt = 0;
  let selT = 0;
  /* 用实时 :hover 判断指针是否在工具条上：之前用 enter/leave 记状态，
     工具条被 display:none 时收不到 leave，会一直卡在 true，之后再也选不上字 */
  const overBar = () => !!(bar && !bar.hidden && bar.matches(':hover'));
  let editing = null;
  let hide = false;

  const uid = () => 'a' + Math.random().toString(36).slice(2, 8);
  const keyOf = (cid) => 'anno.' + cid;
  const load = (cid) => {
    const l = U.store.get(keyOf(cid), []);
    return Array.isArray(l) ? l : [];
  };
  const save = (cid, list) => U.store.set(keyOf(cid), list);
  const bodyOf = () => (panel ? panel.querySelector('.p-body') : null);

  /* ---------- 段落与文本节点 ---------- */
  function scopeOf(node) {
    const body = bodyOf();
    if (!body) return null;
    let el = node.nodeType === 1 ? node : node.parentElement;
    while (el && el !== body) {
      if (el.parentElement === body) return el;
      el = el.parentElement;
    }
    return null;
  }

  function textNodes(scope) {
    const out = [];
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || p.closest('script,style,.anno-dot')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let n;
    while ((n = w.nextNode())) out.push(n);
    return out;
  }

  const scopeText = (scope) => textNodes(scope).map((n) => n.nodeValue).join('');
  const inMath = (node) => !!(node.parentElement && node.parentElement.closest('.katex,.tex-fallback'));

  /* 选区端点 → 该段落纯文本偏移（文本节点与元素容器都支持，三击整段也可用） */
  function offsetOf(scope, container, offset) {
    const nodes = textNodes(scope);
    const atEnd = container.nodeType === 1 && offset >= container.childNodes.length;
    const ref = container.nodeType === 1 && !atEnd ? container.childNodes[offset] : null;
    let pos = 0;
    for (const n of nodes) {
      if (n === container) return pos + Math.min(offset, n.nodeValue.length);
      if (container.nodeType === 1) {
        if (atEnd) return pos;
        let beforeBoundary;
        if (ref && (ref === n || ref.contains && ref.contains(n))) beforeBoundary = false;
        else beforeBoundary = !!(n.compareDocumentPosition(ref) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (!beforeBoundary) return pos;
      }
      pos += n.nodeValue.length;
    }
    return pos;
  }

  /* ---------- 贴合 ---------- */
  function unwrap() {
    const body = bodyOf();
    if (!body) return;
    body.querySelectorAll('.anno-mark').forEach((s) => {
      const parent = s.parentNode;
      while (s.firstChild) parent.insertBefore(s.firstChild, s);
      parent.removeChild(s);
    });
    body.querySelectorAll('.anno-dot').forEach((d) => d.remove());
    if (body.normalize) body.normalize();
  }

  function findStart(scope, a) {
    const txt = scopeText(scope);
    const q = a.q || '';
    if (!q) return -1;
    const ctx = (a.before || '') + q + (a.after || '');
    if (a.before || a.after) {
      const i = txt.indexOf(ctx);
      if (i >= 0) return i + (a.before || '').length;
    }
    const j = txt.indexOf(q);
    if (j >= 0) return j;
    if (typeof a.at === 'number' && typeof a.len === 'number' && Math.abs(txt.length - a.len) < 2) return a.at;
    return -1;
  }

  /* 荧光笔是实色底，正文本身是浅色字：按底色亮度自动选黑/白字，避免「高亮后看不清」 */
  function parseColor(c) {
    const m = String(c || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      let h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const r = String(c || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    return r ? [+r[1], +r[2], +r[3]] : null;
  }

  function inkOn(bg) {
    const rgb = parseColor(bg);
    if (!rgb) return '#0d1526';
    // 相对亮度（sRGB 线性化）：亮底配深字，暗底保留浅字
    const lin = (v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    const L = 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
    return L > 0.42 ? '#0d1526' : '#f2f7ff';
  }

  function wrapRange(scope, start, end, cls, id, color) {
    const nodes = textNodes(scope);
    let pos = 0, last = null;
    nodes.forEach((node) => {
      const len = node.nodeValue.length;
      const s = Math.max(0, start - pos), e = Math.min(len, end - pos);
      if (e > s && node.isConnected && !inMath(node)) {
        let target = node;
        if (s > 0) target = target.splitText(s);
        const take = e - s;
        if (take < target.nodeValue.length) target.splitText(take);
        const span = document.createElement('span');
        span.className = 'anno-mark ' + cls;
        span.dataset.anno = id;
        if (color) {
          if (cls === 'anno-hl') {
            span.style.backgroundColor = color;
            span.style.color = inkOn(color);        // 亮底自动转深色字
          }
          else if (cls === 'anno-color') span.style.color = color;
          else if (cls === 'anno-ul') {
            span.style.textDecoration = 'underline';
            span.style.textDecorationColor = color;
            span.style.textUnderlineOffset = '3px';
          }
        }
        target.parentNode.replaceChild(span, target);
        span.appendChild(target);
        last = span;
      }
      pos += len;
    });
    return last;
  }

  A.apply = function (cid) {
    if (!panel) return;
    if (cid) curCid = cid;
    if (!curCid) return;
    const body = bodyOf();
    if (!body) return;
    unwrap();
    const list = load(curCid);
    const scopes = Array.from(body.children);
    let noteIdx = 0;
    list.forEach((a) => {
      const scope = scopes[a.sec] || scopes[0];
      if (!scope) return;
      const start = findStart(scope, a);
      if (start < 0) return;
      const cls = a.kind === 'note' ? 'anno-note' : 'anno-' + a.kind;
      const last = wrapRange(scope, start, start + (a.q || '').length, cls, a.id, a.color);
      if (a.kind === 'note' && last) {
        noteIdx += 1;
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'anno-dot';
        dot.dataset.anno = a.id;
        dot.textContent = String(noteIdx);
        dot.title = '查看批注';
        last.parentNode.insertBefore(dot, last.nextSibling);
      }
    });
    updateToggle();
  };

  function updateToggle() {
    const btn = panel && panel.querySelector('[data-anno-toggle]');
    if (!btn || !curCid) return;
    const n = load(curCid).filter((a) => a.kind === 'note').length;
    btn.textContent = (hide ? '显示批注' : '批注') + (n ? ' ' + n : '');
    btn.setAttribute('aria-pressed', String(!hide));
  }

  A.toggleHidden = function (force) {
    hide = force != null ? !!force : !hide;
    document.body.classList.toggle('anno-hidden', hide);
    U.store.set('anno.hide', hide);
    updateToggle();
  };
  A.count = (cid) => load(cid || curCid).length;

  /* ---------- 工具条 ---------- */
  const hideBar = () => { if (bar) bar.hidden = true; pending = null; };
  /* 关闭批注框时一并释放焦点：textarea 会把 document 选区留在自己的内部编辑器里，
     否则「保存后再选一段文字」的第一下点击会被浏览器吞掉 */
  const releaseFocus = () => {
    const act = document.activeElement;
    if (act && act.closest && act.closest('#anno-pop') && act.blur) act.blur();
    const sel = window.getSelection();
    const body = bodyOf();
    if (sel && sel.rangeCount && body && !body.contains(sel.anchorNode)) sel.removeAllRanges();
  };
  const closePop = () => {
    if (pop) { releaseFocus(); pop.hidden = true; }
    editing = null;
  };

  /* 立刻把选区固化成一个快照：之后即使浏览器清掉选区，也能正常创建标注。
     三击整段时 commonAncestor 会落到 .p-body，跨段时也只取起点所在段落。 */
  function captureSelection() {
    const body = bodyOf();
    if (!body) return null;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (!body.contains(r.commonAncestorContainer) && !body.contains(r.startContainer)) return null;
    if (!r.toString().trim()) return null;

    let scope = scopeOf(r.commonAncestorContainer) || scopeOf(r.startContainer) || scopeOf(r.endContainer);
    if (!scope) {
      // 整页全选时 commonAncestor 是 .p-body 本身：退化为第一段
      const hit = Array.prototype.find.call(body.children, (sec) => {
        try { return r.intersectsNode(sec); } catch (e) { return false; }
      });
      if (!hit) return null;
      scope = hit;
    }
    const text = scopeText(scope);

    let start = scope.contains(r.startContainer) ? offsetOf(scope, r.startContainer, r.startOffset) : 0;
    let end = scope.contains(r.endContainer) ? offsetOf(scope, r.endContainer, r.endOffset) : text.length;
    if (end > text.length) end = text.length;
    if (end <= start) {
      start = 0; end = text.length;                       // 端点落在元素边界：退化为整段
    }
    if (start === 0) {                                   // 整段选中时跳过「01 它是什么」这类标题
      const head = scope.querySelector('.num, .sec-h');
      if (head) {
        const hlen = textNodes(head).reduce((a, n) => a + n.nodeValue.length, 0);
        if (hlen > 0 && end > hlen + 4) start = hlen;
      }
    }
    while (end > start && /\s/.test(text[end - 1])) end -= 1;   // 去掉尾部换行
    while (start < end && /\s/.test(text[start])) start += 1;
    const q = text.slice(start, end);
    if (!q.trim()) return null;
    return { scope, start, end, q, rect: r.getBoundingClientRect() };
  }

  function showBar(info) {
    if (!bar) return;
    const rect = info.rect || { left: 0, top: 0, width: 0, height: 0, bottom: 0 };
    if (!rect || (!rect.width && !rect.height)) return;
    pending = info;
    pendingAt = Date.now();
    bar.hidden = false;
    const bw = bar.offsetWidth || 250, bh = bar.offsetHeight || 34;
    const x = U.clamp(rect.left + rect.width / 2, bw / 2 + 10, window.innerWidth - bw / 2 - 10);
    let y = rect.top - 8;
    if (y - bh < 8) y = rect.bottom + bh + 10;
    bar.style.left = x + 'px';
    bar.style.top = y + 'px';
  }

  function create(kind, color) {
    if (!curCid) return;
    if (!pending) {
      // 选区被浏览器清掉了：用 DOM 里现存的选区再兜一次
      pending = captureSelection();
      if (!pending) { LA.toast('请先选中一段文字，再点这里'); hideBar(); return; }
    }
    const { scope, start, end, q } = pending;
    if (!q || end <= start) { LA.toast('选区已失效，请重新选择文字'); hideBar(); return; }
    const list = load(curCid);
    const text = scopeText(scope);
    const item = {
      id: uid(), kind, color: color || null, note: '',
      q: q.slice(0, 220),
      before: text.slice(Math.max(0, start - 24), start),
      after: text.slice(end, end + 24),
      at: start, len: text.length, sec: Array.from(bodyOf().children).indexOf(scope),
      created: Date.now()
    };
    list.push(item);
    save(curCid, list);
    hideBar();
    const s = window.getSelection();
    if (s) s.removeAllRanges();
    A.apply(curCid);
    if (kind === 'note') openPop(item.id);
  }

  /* ---------- 气泡 ---------- */
  function showPop(anchorEl, id) {
    if (!pop || !curCid) return;
    const item = load(curCid).find((a) => a.id === id);
    if (!item) return;
    editing = id;
    quoteEl.textContent = '「' + (item.q || '').slice(0, 60) + ((item.q || '').length > 60 ? '…' : '') + '」';
    textEl.value = item.note || '';
    pop.hidden = false;
    const r = anchorEl.getBoundingClientRect();
    const w = pop.offsetWidth || 288, h = pop.offsetHeight || 170;
    const x = U.clamp(r.left, 10, window.innerWidth - w - 10);
    let y = r.bottom + 8;
    if (y + h > window.innerHeight - 10) y = Math.max(10, r.top - h - 8);
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    textEl.focus();
    textEl.select();
  }

  function openPop(id) {
    const body = bodyOf();
    const el = body && body.querySelector('.anno-mark[data-anno="' + id + '"]');
    showPop(el || (body || document.body), id);
  }

  function saveNote() {
    if (!editing || !curCid) return;
    const list = load(curCid);
    const item = list.find((a) => a.id === editing);
    if (item) { item.note = textEl.value.trim().slice(0, 400); save(curCid, list); }
    closePop();
    A.apply(curCid);
  }

  function delAnno() {
    if (!editing || !curCid) return;
    save(curCid, load(curCid).filter((a) => a.id !== editing));
    closePop();
    A.apply(curCid);
  }

  /* ---------- 初始化 ---------- */
  A.init = function () {
    bar = document.getElementById('sel-toolbar');
    pop = document.getElementById('anno-pop');
    quoteEl = document.getElementById('ap-quote');
    textEl = document.getElementById('ap-text');
    panel = document.getElementById('panel');
    if (!panel || !bar || !pop) return;
    hide = !!U.store.get('anno.hide', false);
    document.body.classList.toggle('anno-hidden', hide);

    /* 鼠标按下时保住选区；触摸不要拦（拦了会吞掉随后的 click） */
    bar.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') e.preventDefault();
      clearTimeout(selT); pendingAt = Date.now();
    });
    bar.addEventListener('mousedown', (e) => e.preventDefault());
    const hlPick = document.getElementById('st-hl-custom');
    const coPick = document.getElementById('st-color-custom');
    if (hlPick) hlPick.addEventListener('input', () => create('hl', hlPick.value));
    if (coPick) coPick.addEventListener('input', () => create('color', coPick.value));
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) create(b.dataset.k, b.dataset.c);
    });

    pop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ap]');
      if (!b) return;
      if (b.dataset.ap === 'save') saveNote();
      else if (b.dataset.ap === 'del') delAnno();
      else closePop();
    });
    textEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closePop(); }
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveNote(); }
    });

    document.addEventListener('mouseup', (e) => {
      if (!document.body.classList.contains('panel-open')) return;
      if (e.target.closest && (e.target.closest('#sel-toolbar') || e.target.closest('#anno-pop'))) return;
      setTimeout(() => {
        const info = captureSelection();
        if (info) showBar(info);
        else if (!overBar()) hideBar();
      }, 10);
    });
    // 选区一变就尝试出工具条：三击整段、Shift+方向键、全选都能覆盖
    document.addEventListener('selectionchange', () => {
      const s = window.getSelection();
      if (s && !s.isCollapsed && !overBar()) {
        clearTimeout(selT);
        selT = setTimeout(() => {
          if (!document.body.classList.contains('panel-open')) return;
          if (overBar()) return;
          const info = captureSelection();
          if (info) showBar(info);
        }, 70);
      }
      if (!s || s.isCollapsed) {
        // 点工具条/取色器时浏览器会清选区，这里给一个宽限，别让工具条闪没
        setTimeout(() => {
          const cur = window.getSelection();
          if ((!cur || cur.isCollapsed) && Date.now() - pendingAt > 400 && !overBar()) hideBar();
        }, 260);
      }
    });

    /* 记录按下位置：拖选文字时不要弹出批注编辑框 */
    let downX = -1, downY = -1;
    panel.addEventListener('mousedown', (e) => { downX = e.clientX; downY = e.clientY; }, true);

    panel.addEventListener('click', (e) => {
      const hit = e.target.closest && e.target.closest('.anno-dot, .anno-mark');
      if (!hit) return;
      const sel = window.getSelection();
      const dragged = downX >= 0 && Math.hypot(e.clientX - downX, e.clientY - downY) > 4;
      if (dragged || (sel && !sel.isCollapsed)) return;   // 正在选字：交给选区逻辑
      e.preventDefault();
      e.stopPropagation();
      showPop(hit, hit.dataset.anno);
    }, true);

    panel.addEventListener('mouseover', (e) => {
      const dot = e.target.closest && e.target.closest('.anno-dot');
      if (!dot) return;
      const it = load(curCid).find((a) => a.id === dot.dataset.anno);
      if (!it) return;
      const html = '<div class="tt">批注</div><div class="tn">' + U.esc((it.q || '').slice(0, 36)) + '</div>' +
        '<div class="tw">' + U.esc((it.note || '（还没写内容，点击补充）').slice(0, 180)) + '</div>';
      const r = dot.getBoundingClientRect();
      LA.tip.show(html, r.left + r.width / 2, r.top);
    });
    panel.addEventListener('mouseout', (e) => {
      if (e.target.closest && e.target.closest('.anno-dot')) LA.tip.hide();
    });

    A.isBusy = () => !!((pop && !pop.hidden) || (bar && !bar.hidden));
    A.escape = () => { closePop(); hideBar(); };
    A.ping = () => ({ cid: curCid, count: curCid ? load(curCid).length : 0 });
  };

  A._sel = function () {
    const c = captureSelection();
    if (!c) {
      const sel = window.getSelection();
      return { ok: false, sel: sel ? sel.toString().slice(0, 30) : null, collapsed: sel ? sel.isCollapsed : null,
               anchor: sel && sel.anchorNode ? sel.anchorNode.nodeName + '/' + sel.anchorNode.nodeType : null,
               anchorInBody: sel && sel.anchorNode ? document.getElementById('panel').querySelector('.p-body').contains(sel.anchorNode) : null };
    }
    return { ok: true, q: c.q.slice(0, 30), start: c.start, end: c.end };
  };

  A.hideBar = hideBar;
  A.closePop = closePop;
  A.refresh = () => { if (curCid) A.apply(curCid); };
})();

/* 基础工具层：DOM、缓动、动画、KaTeX、富文本（TeX + 引用）、存储 */
(function () {
  const LA = (window.LA = window.LA || {});

  const U = (LA.util = {
    qs: (s, r) => (r || document).querySelector(s),
    qsa: (s, r) => Array.from((r || document).querySelectorAll(s)),
    el(tag, cls, html) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (html != null) n.innerHTML = html;
      return n;
    },
    esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
    easeOutBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
    isMobile: () => window.matchMedia('(max-width: 760px)').matches,
    store: {
      get(k, d) { try { const v = localStorage.getItem('lauv.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
      set(k, v) { try { localStorage.setItem('lauv.' + k, JSON.stringify(v)); } catch (e) {} }
    },
    debounce(fn, ms) {
      let t = 0;
      return function () { clearTimeout(t); const a = arguments, s = this; t = setTimeout(() => fn.apply(s, a), ms); };
    },
    /* 把 TeX 字符串里 $...$ 之外的字符当普通文本处理 */
    stripMath(s) {
      return U.stripMarks(String(s || '')).replace(/\$\$[\s\S]+?\$\$/g, ' ').replace(/\$[^$]+?\$/g, ' ').replace(/\{\{[^}|]+\|([^}]+)\}\}/g, '$1');
    },
    /* 提示用导语：按整句取到 n 字，不把句子截断在半截 */
    lead(s, n) {
      const t = U.stripMath(s).replace(/\s+/g, ' ').trim();
      if (t.length <= n) return t;
      const cut = t.slice(0, n);
      const i = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('；'), cut.lastIndexOf('！'), cut.lastIndexOf('？'));
      return (i > n * 0.45 ? cut.slice(0, i + 1) : cut) + '……';
    },
    firstSentence(s) {
      const t = U.stripMath(s).replace(/\s+/g, ' ').trim();
      const m = t.match(/^(.{0,90}?[。；，,])/);
      return m ? m[1] : t.slice(0, 90);
    }
  });

  /* ---------------- 统一 rAF 时钟 ---------------- */
  const ticker = (LA.ticker = {
    fns: new Set(),
    running: false,
    last: 0,
    add(fn) { ticker.fns.add(fn); ticker.start(); return () => ticker.fns.delete(fn); },
    start() {
      if (ticker.running) return;
      ticker.running = true;
      ticker.last = performance.now();
      requestAnimationFrame(ticker.frame);
    },
    frame(now) {
      const dt = Math.min(64, now - ticker.last);
      ticker.last = now;
      ticker.fns.forEach((fn) => { try { fn(now / 1000, dt / 1000); } catch (e) { console.error(e); } });
      if (ticker.fns.size) requestAnimationFrame(ticker.frame);
      else ticker.running = false;
    }
  });

  /* 属性动画：把对象数值从 from 平滑推到 to */
  U.instant = /[?&]nofx(=|&|$)/.test(location.search);

  U.animate = function (dur, onUpdate, easing) {
    const ease = easing || U.easeInOutCubic;
    if (U.instant) { try { onUpdate(1, 1); } catch (e) { console.error(e); } return Promise.resolve(); }
    return new Promise((resolve) => {
      const t0 = performance.now();
      function step(now) {
        const p = dur <= 0 ? 1 : Math.min(1, (now - t0) / dur);
        try { onUpdate(ease(p), p); } catch (e) { console.error(e); }
        if (p < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  };

  /* ---------------- KaTeX 延迟加载（失败降级为等宽 TeX） ---------------- */
  const K = (LA.katex = {
    state: 'idle',
    _p: null,
    LOCAL: 'vendor/katex/',
    CDN: 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/',
    ensure() {
      if (K._p) return K._p;
      K._p = new Promise((resolve) => {
        let done = false;
        const finish = (s) => { if (done) return; done = true; K.state = s; resolve(s); };
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = K.LOCAL + 'katex.min.css';
        css.onerror = () => { if (!done) css.href = K.CDN + 'katex.min.css'; };
        document.head.appendChild(css);
        const tryLoad = (srcs, i) => {
          if (i >= srcs.length) { finish('failed'); return; }
          const sc = document.createElement('script');
          sc.src = srcs[i];
          sc.onload = () => finish(window.katex ? 'ready' : 'failed');
          sc.onerror = () => tryLoad(srcs, i + 1);
          document.head.appendChild(sc);
        };
        tryLoad([K.LOCAL + 'katex.min.js', K.CDN + 'katex.min.js'], 0);
        setTimeout(() => finish(window.katex ? 'ready' : 'failed'), 3200);
      });
      return K._p;
    }
  });

  U.math = function (tex, display) {
    if (window.katex && K.state === 'ready') {
      try {
        return katex.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: 'ignore' });
      } catch (e) { /* fall through */ }
    }
    return '<code class="tex-fallback">' + U.esc(tex) + '</code>';
  };

  /* ---------------- 富文本：$TeX$ / $$TeX$$ / {{conceptId|文字}} ---------------- */
  const TOK = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\{\{([^}|]+)\|([^}]+)\}\}/g;

  /* 强调标记：==荧光笔== / **强调** / __下划线__（不进入 TeX 与引用文字内部） */
  const MARK = /==([^=\n]{1,80})==|\*\*([^*\n]{1,80})\*\*|__([^_\n]{1,80})__/g;
  /* 术语词表：每段最多自动点亮 1 个，作为「关键词高亮」的兜底 */
  const GLOSS = ['齐次线性方程组', '非齐次线性方程组', '增广矩阵', '系数矩阵', '初等行变换', '行最简形',
    '行阶梯形', '自由变量', '主元', '解集', '通解', '特解', '克莱姆法则', '行列式', '线性相关', '线性无关',
    '线性组合', '线性映射', '子空间', '维数', '零空间', '列空间', '特征多项式', '特征值', '特征向量',
    '最小二乘', '谱定理', '奇异值分解', '向量空间', '矩阵', '秩', '内积', '正交', '基']
    .sort((a, b) => b.length - a.length);
  const GLOSS_RE = new RegExp(GLOSS.join('|'), 'g');

  function glossOnce(s, state) {
    if (!s) return '';
    if (state && !state.gl) {
      GLOSS_RE.lastIndex = 0;
      const m = GLOSS_RE.exec(s);
      if (m) {
        state.gl = true;
        return U.esc(s.slice(0, m.index)) + '<mark class="gl">' + U.esc(m[0]) + '</mark>' +
          U.esc(s.slice(m.index + m[0].length));
      }
    }
    return U.esc(s);
  }

  function markText(s, state) {
    let out = '', last = 0, m;
    MARK.lastIndex = 0;
    while ((m = MARK.exec(s))) {
      out += glossOnce(s.slice(last, m.index), state);
      const inner = U.esc(m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]);
      out += m[1] != null ? '<mark class="hl">' + inner + '</mark>'
        : m[2] != null ? '<b class="em">' + inner + '</b>'
          : '<u class="ul">' + inner + '</u>';
      last = MARK.lastIndex;
    }
    return out + glossOnce(s.slice(last), state);
  }

  U.rich = function (src) {
    const s = String(src == null ? '' : src);
    const state = { gl: false };
    let out = '', last = 0, m;
    TOK.lastIndex = 0;
    while ((m = TOK.exec(s))) {
      out += markText(s.slice(last, m.index), state);
      if (m[1] != null) out += '<span class="mth">' + U.math(m[1], true) + '</span>';
      else if (m[2] != null) out += U.math(m[2], false);
      else out += '<a class="ref" data-ref="' + U.esc(m[3]) + '" href="#' + U.esc(m[3]) + '">' + U.esc(m[4]) + '</a>';
      last = TOK.lastIndex;
    }
    out += markText(s.slice(last), state);
    return out;
  };

  /* 只解析公式的简版富文本：用于定理标题、关联说明这类「一行小字」，
     不生成链接与荧光笔，避免在按钮里嵌套可点击元素 */
  U.mathOnly = function (src) {
    const s = U.stripMarks(String(src == null ? '' : src));
    let out = '', last = 0, m;
    TOK.lastIndex = 0;
    while ((m = TOK.exec(s))) {
      out += U.esc(s.slice(last, m.index));
      if (m[1] != null) out += U.math(m[1], false);
      else if (m[2] != null) out += U.math(m[2], false);
      else out += U.esc(m[4]);
      last = TOK.lastIndex;
    }
    return out + U.esc(s.slice(last));
  };

  U.stripMarks = function (s) {
    return String(s || '')
      .replace(/==([^=\n]{1,80})==/g, '$1')
      .replace(/\*\*([^*\n]{1,80})\*\*/g, '$1')
      .replace(/__([^_\n]{1,80})__/g, '$1');
  };

  U.refsIn = function (src) {
    const ids = [], TOK2 = /\{\{([^}|]+)\|/g;
    let m;
    while ((m = TOK2.exec(String(src || '')))) ids.push(m[1]);
    return ids;
  };

  U.plain = function (s) {
    return U.stripMarks(String(s || ''))
      .replace(/\{\{([^}|]+)\|([^}]+)\}\}/g, '$2')
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => t)
      .replace(/\$([^$\n]+?)\$/g, (_, t) => t);
  };

  /* ---------------- 悬浮提示 ---------------- */
  const tip = (LA.tip = {
    node: null,
    show(html, x, y) {
      if (!tip.node) tip.node = document.getElementById('tip');
      const n = tip.node;
      if (!n) return;
      n.innerHTML = html;
      n.hidden = false;
      const w = n.offsetWidth, h = n.offsetHeight;
      const vw = window.innerWidth, vh = window.innerHeight;
      tip.place(x, y);
    },
    place(x, y) {
      const n = tip.node;
      if (!n) return;
      const w = n.offsetWidth, h = n.offsetHeight;
      const vw = window.innerWidth, vh = window.innerHeight;
      const minL = w / 2 + 10, maxL = Math.max(minL, vw - w / 2 - 10);
      const left = U.clamp(x, minL, maxL);
      let top = y - 12;
      if (top - h < 8) top = y + 18;
      top = U.clamp(top, 8, Math.max(8, vh - h - 8));
      n.style.left = left + 'px';
      n.style.top = top + 'px';
    },
    move(x, y) { if (tip.node && !tip.node.hidden) tip.place(x, y); },
    hide() { if (tip.node) tip.node.hidden = true; }
  });

  /* ---------------- toast ---------------- */
  let toastT = 0;
  LA.toast = function (msg, ms) {
    const n = document.getElementById('toast');
    if (!n) return;
    n.textContent = msg;
    n.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { n.hidden = true; }, ms || 2600);
  };
})();

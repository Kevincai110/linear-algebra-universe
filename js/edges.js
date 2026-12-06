/* 连线层：贝塞尔依赖线 + 流动光点 + 悬停因果说明 + 几何刷新 */
(function () {
  const LA = window.LA;
  const U = LA.util;
  const NS = 'http://www.w3.org/2000/svg';

  function vec(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { dx, dy, len, ux: dx / len, uy: dy / len };
  }

  function geometry(a, b, curvature) {
    const v = vec(a, b);
    const padA = (a.r || 20) + 3, padB = (b.r || 20) + 3;
    const sx = a.x + v.ux * padA, sy = a.y + v.uy * padA;
    const ex = b.x - v.ux * padB, ey = b.y - v.uy * padB;
    const mx = (sx + ex) / 2, my = (sy + ey) / 2;
    const k = curvature == null ? 0.12 : curvature;
    const cx = mx + -v.uy * k * v.len;
    const cy = my + v.ux * k * v.len;
    return { d: `M${sx.toFixed(1)},${sy.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`, sx, sy, ex, ey, cx, cy, len: v.len };
  }

  const E = (LA.edges = {});

  E.render = function (scene, specs) {
    const g = scene.gEl;
    g.innerHTML = '';
    scene.edgeItems = [];
    specs.forEach((spec, i) => {
      const a = scene.nodes.get(spec.from);
      const b = scene.nodes.get(spec.to);
      if (!a || !b) return;
      const isWorm = spec.type === 'wormhole';
      const geo = geometry(a, b, spec.curvature != null ? spec.curvature : (isWorm ? 0.28 : 0.12));

      const grp = document.createElementNS(NS, 'g');
      grp.setAttribute('class', 'edge' + (isWorm ? ' wormhole' : ''));
      grp.setAttribute('data-id', spec.id);

      const mk = (cls) => {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('class', cls);
        p.setAttribute('d', geo.d);
        grp.appendChild(p);
        return p;
      };
      const hit = mk('hit');
      hit.setAttribute('stroke', 'transparent');
      hit.setAttribute('stroke-width', '20');
      hit.setAttribute('fill', 'none');
      const base = mk('base');
      const flow = mk('flow');
      // 光点间隔拉长、循环变慢：每 dur/9 秒才走过一个光点
      const period = isWorm ? 122 : 89.6;
      flow.style.setProperty('--foff', (-period * 9).toFixed(1) + 'px');
      const dur = U.clamp(geo.len / 30, 26, 66);
      flow.style.setProperty('--fdur', dur.toFixed(1) + 's');

      const typeName = isWorm ? '虫洞 · 跨星系连接' : (spec.type === 'system' ? '恒星系依赖' : (spec.type === 'concept' ? '概念依赖' : '星系依赖'));
      const html = '<div class="tt">' + typeName + (isWorm ? ' ✦' : ' →') + '</div><div class="tw">' + U.esc(spec.label) + '</div>';
      const enter = (ev) => {
        grp.classList.add('hot');
        LA.tip.show(html, ev.clientX, ev.clientY);
        scene.edgeItems.forEach((it) => { if (it !== item) it.grp.classList.add('dimmed'); });
      };
      const leave = () => {
        grp.classList.remove('hot');
        LA.tip.hide();
        scene.edgeItems.forEach((it) => it.grp.classList.remove('dimmed'));
      };
      const item = { spec, grp, base, flow, hit, a, b };
      hit.addEventListener('mouseenter', enter);
      hit.addEventListener('mousemove', (ev) => LA.tip.move(ev.clientX, ev.clientY));
      hit.addEventListener('mouseleave', leave);
      hit.addEventListener('click', (ev) => {
        ev.stopPropagation();
        LA.tip.hide();
        if (spec.type === 'wormhole' || spec.type === 'galaxy') LA.nav.toGalaxy(spec.to);
        else if (spec.type === 'system') LA.nav.toSystem(spec.to);
        else LA.nav.flyToConcept(spec.to);
      });

      g.appendChild(grp);
      scene.edgeItems.push(item);
    });
    E.update(scene);
  };

  E.update = function (scene) {
    if (!scene.edgeItems) return;
    scene.edgeItems.forEach((it) => {
      const geo = geometry(it.a, it.b, it.spec.curvature != null ? it.spec.curvature : (it.spec.type === 'wormhole' ? 0.28 : 0.12));
      it.base.setAttribute('d', geo.d);
      it.flow.setAttribute('d', geo.d);
      it.hit.setAttribute('d', geo.d);
    });
  };

  /* 悬停节点时点亮与它相连的连线 */
  E.link = function (scene, id) {
    if (!scene || !scene.edgeItems) return;
    const any = !!id;
    let hitCount = 0;
    scene.edgeItems.forEach((it) => {
      const on = any && (it.spec.from === id || it.spec.to === id);
      it.grp.classList.toggle('is-link', on);
      it.grp.classList.toggle('is-muted', any && !on);
      if (on) hitCount += 1;
    });
    scene.el.classList.toggle('link-mode', any && hitCount > 0);
  };

  /* 转场后重画（用于 resize 等场景重建） */
  E.clear = function (scene) { if (scene.edgeItems) scene.edgeItems.length = 0; };
})();

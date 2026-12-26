// Targets (targets.js) as labels standing in the world, with arrows at the edge of the screen while they are out of view.
import { HUD } from '../../config/index.js';
import { dist } from '../../core/math.js';
import { h } from '../dom.js';
import { strikeIcon } from '../icons.js';
import { RAD2DEG, metres, relAngle } from './util.js';

export function createMarkers(layer) {
  const pool = [];
  let used = 0;

  function el(i) {
    if (pool[i]) return pool[i];
    const m = {
      lb: h('span', { class: 'lb' }), ds: h('span', { class: 'ds' }), ar: h('i', { class: 'ar' }), gl: h('span', { class: 'gl' }), icon: null,
      text: '', dtext: '', color: '', urgent: false, strong: false, off: null, shown: true, at: '', rot: '',
    };
    m.el = h('div', { class: 'mk' }, h('b', { class: 'ic' }), m.gl, m.ar, h('div', { class: 'tx' }, m.lb, m.ds));
    layer.append(m.el);
    return (pool[i] = m);
  }

  function update(world, yaw, project, W, H, targets) {
    const p = world.player;
    const { side, top, bottom } = HUD.marker, cx = W / 2, cy = H / 2;
    let n = 0;
    for (const t of targets) {
      if (!t.marker) continue;
      const d = dist(p.x, p.y, t.x, t.y);
      if (d < HUD.marker.minDist && t.edge && !t.urgent) continue;
      const q = project(t.x, t.y, t.hgt);
      const onScreen = q.visible && q.x > side && q.x < W - side && q.y > top && q.y < H - bottom;
      if (!onScreen && !t.edge) continue;
      const mk = el(n++);
      let x = q.x, y = q.y, rot = 0;
      if (!onScreen) {
        const a = q.visible ? Math.atan2(q.x - cx, cy - q.y) : relAngle(yaw, p.x, p.y, t.x, t.y);
        const sx = Math.sin(a), sy = -Math.cos(a);
        const f = Math.min((cx - side) / Math.max(1e-3, Math.abs(sx)), (sy > 0 ? H - bottom - cy : cy - top) / Math.max(1e-3, Math.abs(sy)));
        x = cx + sx * f; y = cy + sy * f; rot = a * RAD2DEG;
      }
      if (mk.off !== !onScreen) { mk.off = !onScreen; mk.el.classList.toggle('off', mk.off); }
      if (mk.color !== t.color) { mk.color = t.color; mk.el.style.setProperty('--c', t.color); }
      if (mk.urgent !== t.urgent) { mk.urgent = t.urgent; mk.el.classList.toggle('danger', t.urgent); }
      if (mk.strong !== t.strong) { mk.strong = t.strong; mk.el.classList.toggle('strong', t.strong); }
      if (mk.icon !== t.icon) { mk.icon = t.icon; mk.el.classList.toggle('glyph', !!t.icon); mk.gl.innerHTML = t.icon ? strikeIcon(t.icon) : ''; }
      if (mk.text !== t.label) { mk.text = t.label; mk.lb.textContent = t.label; mk.el.classList.toggle('bare', !t.label); }
      const dt = t.label ? `${metres(d)}m` : '';
      if (mk.dtext !== dt) { mk.dtext = dt; mk.ds.textContent = dt; }
      const at = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      if (mk.at !== at) mk.el.style.transform = mk.at = at;
      const turn = onScreen ? mk.rot : `rotate(${rot.toFixed(1)}deg)`;
      if (mk.rot !== turn) mk.ar.style.transform = mk.rot = turn;
      show(mk, true);
    }
    for (let i = n; i < used; i++) show(pool[i], false);
    used = n;
  }
  function show(mk, on) {
    if (mk.shown === on) return;
    mk.shown = on;
    mk.el.style.display = on ? '' : 'none';
  }

  return { update };
}

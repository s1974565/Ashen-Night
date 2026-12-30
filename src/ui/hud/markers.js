// Targets (targets.js) as labels standing in the world, with arrows at the edge of the screen while they are out of view.
// Which of them have their words is labels.js; those fade in and out.
import { HUD } from '../../config/index.js';
import { LABEL_UI } from '../../config/ui.js';
import { clamp, dist } from '../../core/math.js';
import { h } from '../dom.js';
import { strikeIcon } from '../icons.js';
import { pickLabels } from './labels.js';
import { RAD2DEG, metres, relAngle } from './util.js';

/** Looks of a target that are classes of its label: a threat, larger, on the player's side, with a dot while it is not read, about to go. */
const LOOKS = ['urgent', 'strong', 'quiet', 'dot', 'low', 'ring'];

export function createMarkers(layer) {
  const pool = [], spots = [], seenNow = []; // spots: the same objects frame after frame, seenNow: those of this frame
  const read = new WeakMap(); // whose label → how plainly it is seen
  let used = 0, at = 0;

  function el(i) {
    if (pool[i]) return pool[i];
    const m = {
      lb: h('span', { class: 'lb' }), ds: h('span', { class: 'ds' }), ar: h('i', { class: 'ar' }), gl: h('span', { class: 'gl' }), icon: null,
      hb: h('i'), bar: null, text: '', dtext: '', color: '', off: null, bare: false, seen: -1, shown: true, at: '', rot: '',
    };
    m.el = h('div', { class: 'mk' }, h('b', { class: 'ic' }), m.gl, m.ar, h('div', { class: 'tx' }, m.lb, h('div', { class: 'hb' }, m.hb), m.ds));
    layer.append(m.el);
    return (pool[i] = m);
  }

  /** Where a target stands on the screen, or on its edge while it is out of view and has an arrow; null: not to be seen at all. */
  function placed(t, i, world, yaw, project, W, H) {
    const p = world.player, d = dist(p.x, p.y, t.x, t.y);
    if (d < HUD.marker.minDist && t.edge && !t.urgent) return null;
    if (t.quiet && !t.dot && d > LABEL_UI.aimed) return null;
    const { side, top, bottom } = HUD.marker, cx = W / 2, cy = H / 2, q = project(t.x, t.y, t.hgt);
    const off = !(q.visible && q.x > side && q.x < W - side && q.y > top && q.y < H - bottom);
    if (off && !t.edge) return null;
    const s = (spots[i] ??= { box: {} });
    Object.assign(s, { t, d, off, x: q.x, y: q.y, rot: 0, foot: q.y, key: t.of ?? t });
    s.seen = read.get(s.key) > 0;
    if (off) {
      const a = q.visible ? Math.atan2(q.x - cx, cy - q.y) : relAngle(yaw, p.x, p.y, t.x, t.y), sx = Math.sin(a), sy = -Math.cos(a);
      const f = Math.min((cx - side) / Math.max(1e-3, Math.abs(sx)), (sy > 0 ? H - bottom - cy : cy - top) / Math.max(1e-3, Math.abs(sy)));
      Object.assign(s, { x: cx + sx * f, y: cy + sy * f, rot: a * RAD2DEG });
    } else if (t.quiet) s.foot = project(t.x, t.y, t.foot).y;
    return s;
  }

  /** How plainly the words of a spot are to be seen, 0..1: they come and go within a moment. */
  function fade(s, step) {
    const was = read.get(s.key) ?? 0, now = clamp(was + (s.read ? step : -step), 0, 1);
    if (now !== was) read.set(s.key, now);
    return now;
  }

  function draw(mk, { t, d, x, y, off, rot }, seen) {
    if (mk.off !== off) { mk.off = off; mk.el.classList.toggle('off', off); }
    if (mk.color !== t.color) { mk.color = t.color; mk.el.style.setProperty('--c', t.color); }
    for (const look of LOOKS) if (mk[look] !== t[look]) { mk[look] = t[look]; mk.el.classList.toggle(look, t[look]); }
    if (mk.icon !== t.icon) { mk.icon = t.icon; mk.el.classList.toggle('glyph', !!t.icon); mk.gl.innerHTML = t.icon ? strikeIcon(t.icon) : ''; }
    if (mk.text !== t.label) { mk.text = t.label; mk.lb.textContent = t.label; }
    const bar = t.bar === null ? null : Math.round(t.bar * 100), bare = !t.label && bar === null;
    if (mk.bare !== bare) { mk.bare = bare; mk.el.classList.toggle('bare', bare); }
    if (mk.bar !== bar) { mk.bar = bar; mk.el.classList.toggle('barred', bar !== null); mk.hb.style.width = `${bar ?? 0}%`; }
    const dt = t.label && !t.quiet && !t.noDistance ? `${metres(d)}m` : '';
    if (mk.dtext !== dt) { mk.dtext = dt; mk.ds.textContent = dt; }
    if (mk.seen !== seen) { mk.seen = seen; mk.el.style.setProperty('--s', seen.toFixed(2)); }
    const at = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    if (mk.at !== at) mk.el.style.transform = mk.at = at;
    const turn = off ? `rotate(${rot.toFixed(1)}deg)` : mk.rot;
    if (mk.rot !== turn) mk.ar.style.transform = mk.rot = turn;
    show(mk, true);
  }

  function update(world, yaw, project, W, H, targets) {
    const step = Math.max(0, world.time - at) * LABEL_UI.fade;
    let n = 0;
    at = world.time;
    seenNow.length = 0;
    for (const t of targets) {
      const s = t.marker && placed(t, seenNow.length, world, yaw, project, W, H);
      if (s) seenNow.push(s);
    }
    pickLabels(seenNow, W, H);
    for (const s of seenNow) {
      const seen = fade(s, step);
      if (seen > 0 || !s.t.quiet || s.t.dot) draw(el(n++), s, seen);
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

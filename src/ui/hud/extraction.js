// The extraction of free play on the HUD: the prompt to call the dropship, its status strip, and the landing zone's dashed boundary
// projected into the view (the effects draw only a flare and downwash there).
// Reads world.extract and world.canExtract (gameplay, sim/director.js).
import { CONTROLS, OBJECTIVE_UI } from '../../config/index.js';
import { clamp, clipSegment, dist } from '../../core/math.js';
import { clock } from '../../core/text.js';
import { T } from '../../text/index.js';
import { h, createDiff, keyLabel } from '../dom.js';
import { metres } from './util.js';

/** Fraction done of a countdown {t (seconds left), total}. */
const elapsed = (o) => (o.total > 0 ? clamp(1 - o.t / o.total, 0, 1) : 0);
const extractKey = keyLabel(CONTROLS.extract[0]);

/** True while the player may call the dropship (free play, from the wave gameplay allows, none under way). */
const extractAvailable = (w) => !!w.canExtract;

/** Extraction in progress (inbound or boarding), or null. */
export const activeExtract = (w) => (w.extract && (w.extract.state === 'inbound' || w.extract.state === 'boarding') ? w.extract : null);

/** Extraction strip (top centre): call prompt when available, then how long until the dropship lands and leaves (boarding: hud/hold.js). */
export function createExtractPanel() {
  const set = createDiff(), words = T.hud.extract;
  const title = h('b'), sub = h('span', { class: 'sub' }), bar = h('i');
  const el = h('div', { class: 'hud-extract hidden' }, h('div', { class: 'ln' }, title, sub), h('div', { class: 'pb' }, bar));
  const prompt = h('div', { class: 'xprompt hidden' }, h('kbd', {}, extractKey), ` ${words.call}`);

  function update(w) {
    set('prompt', extractAvailable(w), (v) => prompt.classList.toggle('hidden', !v));
    const e = activeExtract(w);
    set('on', e ? e.state : '', (v) => { el.classList.toggle('hidden', !v); el.dataset.state = v; });
    if (!e) return;
    const p = w.player, d = dist(p.x, p.y, e.x, e.y);
    const inside = e.holding ?? d <= (e.r || OBJECTIVE_UI.extractRadius);
    const boarding = e.state === 'boarding', left = clock(Math.max(0, e.t));
    set('title', boarding ? words.leaving(left) : words.inbound(left), (v) => { title.textContent = v; });
    set('sub', inside ? words.inside : words.away(metres(d)), (v) => { sub.textContent = v; });
    set('away', boarding && !inside, (v) => el.classList.toggle('away', v));
    set('bar', Math.round(elapsed(e) * 200), (v) => { bar.style.width = v / 2 + '%'; });
  }
  return { el, prompt, update };
}

/** The landing zone's boundary on the ground near the player, projected each frame into an SVG overlay. */
export function createGroundRings(svg) {
  const NS = 'http://www.w3.org/2000/svg';
  const pool = [], even = {}, odd = {};
  let used = 0;
  /** A dashed line over a wider dark one: a shadow filter would be redrawn on the CPU each frame. */
  const ring = (i) => {
    if (!pool[i]) {
      const lines = ['edge', 'line'].map((name) => { const el = document.createElementNS(NS, 'path'); el.setAttribute('class', name); return el; });
      const el = document.createElementNS(NS, 'g');
      el.append(...lines);
      svg.append(el);
      pool[i] = { el, lines };
    }
    return pool[i];
  };
  /**
   * Draw the ring of each landing zone within OBJECTIVE_UI.ring.near; project(x, y, h, out) from the renderer. Only what lies on the screen is drawn: right beside the eye a point is
   * millions of pixels off, and the browser would lay every dash on the way there.
   */
  function update(w, targets, project) {
    const { points, near, margin } = OBJECTIVE_UI.ring, p = w.player;
    let n = 0;
    for (const o of targets) {
      if ((o.kind !== 'extract' && o.kind !== 'lift') || dist(p.x, p.y, o.x, o.y) > near + o.r) continue;
      let d = '', from = null, end = '';
      for (let i = 0; i <= points; i++) {
        const a = (i / points) * Math.PI * 2, q = project(o.x + Math.cos(a) * o.r, o.y + Math.sin(a) * o.r, 1, i % 2 ? odd : even);
        const line = from?.inFront && q.inFront && clipSegment(from, q, -margin, q.w + margin, -margin, q.h + margin);
        if (line) {
          const start = `${line[0].toFixed(1)} ${line[1].toFixed(1)}`;
          if (start !== end) d += `M${start}`;
          end = `${line[2].toFixed(1)} ${line[3].toFixed(1)}`;
          d += `L${end}`;
        }
        from = q;
      }
      const { el, lines } = ring(n++);
      for (const line of lines) line.setAttribute('d', d);
      el.style.display = '';
    }
    for (let i = n; i < used; i++) pool[i].el.style.display = 'none';
    used = n;
  }
  return { update };
}

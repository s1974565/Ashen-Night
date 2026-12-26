// The extraction of free play on the HUD: the prompt to call the dropship, its status strip, and the landing zone's dashed boundary
// projected into the view (the effects draw only a flare and downwash there).
// Reads world.extract and world.canExtract (gameplay, sim/director.js).
import { CONTROLS, OBJECTIVE_UI } from '../../config/index.js';
import { clamp, dist } from '../../core/math.js';
import { clock } from '../../core/text.js';
import { h, createDiff, keyLabel } from '../dom.js';
import { metres } from './util.js';

/** Fraction done of a countdown {t (seconds left), total}. */
const elapsed = (o) => (o.total > 0 ? clamp(1 - o.t / o.total, 0, 1) : 0);
/** Extraction progress: the inbound countdown, then boarding (x.board 0..1) while the window runs. */
export const extractProgress = (x) => (x.state === 'boarding' ? clamp(x.board ?? elapsed(x), 0, 1) : elapsed(x));
const extractKey = keyLabel(CONTROLS.extract[0]);

/** True while the player may call the dropship (free play, from the wave gameplay allows, none under way). */
const extractAvailable = (w) => !!w.canExtract;

/** Extraction in progress (inbound or boarding), or null. */
export const activeExtract = (w) => (w.extract && (w.extract.state === 'inbound' || w.extract.state === 'boarding') ? w.extract : null);

/** Extraction strip (top centre): call prompt when available, then the dropship's countdown and boarding progress. */
export function createExtractPanel() {
  const set = createDiff();
  const title = h('b'), sub = h('span', { class: 'sub' }), bar = h('i');
  const el = h('div', { class: 'hud-extract hidden' }, h('div', { class: 'ln' }, title, sub), h('div', { class: 'pb' }, bar));
  const prompt = h('div', { class: 'xprompt hidden' }, h('kbd', {}, extractKey), ' 철수선 부르기');

  function update(w) {
    set('prompt', extractAvailable(w), (v) => prompt.classList.toggle('hidden', !v));
    const e = activeExtract(w);
    set('on', e ? e.state : '', (v) => { el.classList.toggle('hidden', !v); el.dataset.state = v; });
    if (!e) return;
    const p = w.player, d = dist(p.x, p.y, e.x, e.y);
    const inside = e.holding ?? d <= (e.r || OBJECTIVE_UI.extractRadius);
    const boarding = e.state === 'boarding', left = clock(Math.max(0, e.t));
    set('title', boarding ? `탑승 ${Math.round(extractProgress(e) * 100)}% · 이륙 ${left}` : `철수선 접근 ${left}`, (v) => { title.textContent = v; });
    set('sub', inside ? '착륙 지점 안' : `착륙 지점까지 ${metres(d)}m`, (v) => { sub.textContent = v; });
    set('away', boarding && !inside, (v) => el.classList.toggle('away', v));
    set('bar', Math.round(extractProgress(e) * 200), (v) => { bar.style.width = v / 2 + '%'; });
  }
  return { el, prompt, update };
}

/** The landing zone's boundary on the ground near the player, projected each frame into an SVG overlay. */
export function createGroundRings(svg) {
  const NS = 'http://www.w3.org/2000/svg';
  const pool = [], q0 = {};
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
  /** Draw the ring of each landing zone within OBJECTIVE_UI.ring.near; project(x, y, h, out) from the renderer. */
  function update(w, targets, project) {
    const { points, near } = OBJECTIVE_UI.ring, p = w.player;
    let n = 0;
    for (const o of targets) {
      if (o.kind !== 'extract' || dist(p.x, p.y, o.x, o.y) > near + o.r) continue;
      let d = '', pen = false;
      for (let i = 0; i <= points; i++) {
        const a = (i / points) * Math.PI * 2;
        const q = project(o.x + Math.cos(a) * o.r, o.y + Math.sin(a) * o.r, 1, q0);
        if (!(q.inFront ?? q.visible)) { pen = false; continue; } // off-screen points in front still draw (SVG clips)
        d += `${pen ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        pen = true;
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

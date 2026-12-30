// The extraction of free play on the HUD: the prompt to call the dropship, its status strip, and the landing zone's dashed boundary
// projected into the view (the effects draw only a flare and downwash there).
// Reads world.extract and world.canExtract (gameplay, sim/director.ts).
import { CONTROLS, OBJECTIVE_UI } from '../../config/index.ts';
import { clamp, clipSegment, dist } from '../../core/math.ts';
import { clock } from '../../core/text.ts';
import { T } from '../../text/index.ts';
import { h, createDiff, keyLabel } from '../dom.ts';
import { metres } from './util.ts';
import type { Project } from '../hud.ts';
import type { Target } from './targets.ts';
import type { World } from '../../sim/types.ts';

/** Fraction done of a countdown {t (seconds left), total}. */
const elapsed = (extraction: NonNullable<World['extract']>) => (extraction.total > 0 ? clamp(1 - extraction.t / extraction.total, 0, 1) : 0);
const extractKey = keyLabel(CONTROLS.extract[0]);

/** True while the player may call the dropship (free play, from the wave gameplay allows, none under way). */
const extractAvailable = (world: World) => !!world.canExtract;

/** Extraction in progress (inbound or boarding), or null. */
export const activeExtract = (world: World) => (world.extract && (world.extract.state === 'inbound' || world.extract.state === 'boarding') ? world.extract : null);

/** Extraction strip (top centre): call prompt when available, then how long until the dropship lands and leaves (boarding: hud/hold.ts). */
export function createExtractPanel() {
  const set = createDiff(), words = T.hud.extract;
  const title = h('b'), sub = h('span', { class: 'sub' }), bar = h('i');
  const el = h('div', { class: 'hud-extract hidden' }, h('div', { class: 'ln' }, title, sub), h('div', { class: 'pb' }, bar));
  const prompt = h('div', { class: 'xprompt hidden' }, h('kbd', {}, extractKey), ` ${words.call}`);

  function update(world: World) {
    set('prompt', extractAvailable(world), (value) => prompt.classList.toggle('hidden', !value));
    const extraction = activeExtract(world);
    set('on', extraction ? extraction.state : '', (value) => { el.classList.toggle('hidden', !value); el.dataset.state = value; });
    if (!extraction) return;
    const player = world.player, distance = dist(player.x, player.y, extraction.x, extraction.y);
    const inside = extraction.holding ?? distance <= (extraction.r || OBJECTIVE_UI.extractRadius);
    const boarding = extraction.state === 'boarding', left = clock(Math.max(0, extraction.t));
    set('title', boarding ? words.leaving(left) : words.inbound(left), (value) => { title.textContent = value; });
    set('sub', inside ? words.inside : words.away(metres(distance)), (value) => { sub.textContent = value; });
    set('away', boarding && !inside, (value) => el.classList.toggle('away', value));
    set('bar', Math.round(elapsed(extraction) * 200), (value) => { bar.style.width = value / 2 + '%'; });
  }
  return { el, prompt, update };
}

/** The landing zone's boundary on the ground near the player, projected each frame into an SVG overlay. */
export function createGroundRings(svg: SVGSVGElement) {
  const NS = 'http://www.w3.org/2000/svg';
  const pool: { el: SVGGElement; lines: SVGPathElement[] }[] = [], even = {}, odd = {};
  let used = 0;
  /** A dashed line over a wider dark one: a shadow filter would be redrawn on the CPU each frame. */
  const ring = (index: number) => {
    if (!pool[index]) {
      const lines = ['edge', 'line'].map((name) => { const el = document.createElementNS(NS, 'path'); el.setAttribute('class', name); return el; });
      const el = document.createElementNS(NS, 'g');
      el.append(...lines);
      svg.append(el);
      pool[index] = { el, lines };
    }
    return pool[index];
  };
  /**
   * Draw the ring of each landing zone within OBJECTIVE_UI.ring.near; project(x, y, h, out) from the renderer. Only what lies on the screen is drawn: right beside the eye a point is
   * millions of pixels off, and the browser would lay every dash on the way there.
   */
  function update(world: World, targets: Target[], project: Project) {
    const { points, near, margin } = OBJECTIVE_UI.ring, player = world.player;
    let count = 0;
    for (const target of targets) {
      if ((target.kind !== 'extract' && target.kind !== 'lift') || dist(player.x, player.y, target.x, target.y) > near + target.r) continue;
      let pathData = '', from = null, end = '';
      for (let index = 0; index <= points; index++) {
        const angle = (index / points) * Math.PI * 2, point = project(target.x + Math.cos(angle) * target.r, target.y + Math.sin(angle) * target.r, 1, index % 2 ? odd : even);
        const line = from?.inFront && point.inFront && clipSegment(from, point, -margin, point.w + margin, -margin, point.h + margin);
        if (line) {
          const start = `${line[0].toFixed(1)} ${line[1].toFixed(1)}`;
          if (start !== end) pathData += `M${start}`;
          end = `${line[2].toFixed(1)} ${line[3].toFixed(1)}`;
          pathData += `L${end}`;
        }
        from = point;
      }
      const { el, lines } = ring(count++);
      for (const line of lines) line.setAttribute('d', pathData);
      el.style.display = '';
    }
    for (let index = count; index < used; index++) pool[index].el.style.display = 'none';
    used = count;
  }
  return { update };
}

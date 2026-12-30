// The swarm's bases explained: for each size on a map its glyph, its name and how it is taken (T.hud.baseGuide).
import { BREACH } from '../config/breach.js';
import { BASES } from '../config/swarm.js';
import { MAPVIEW } from '../config/ui.js';
import { T } from '../text/index.js';
import { paintBlip } from './blips.js';
import { dprCanvas, h } from './dom.js';
import { wallsOf } from './mapview.js';

const PX = 22;

/** The glyph a base of that size has on every map, as an element. */
function baseGlyph(size) {
  const cv = h('canvas'), { ctx, begin } = dprCanvas(cv, PX, PX);
  begin();
  paintBlip(ctx, MAPVIEW.bases[size], PX / 2, PX / 2);
  return cv;
}

/** Rows for the sizes that `map` has, the small ones first; an empty element without bases. Behind the swarm's walls the furnaces of the large one stand outside its shield (BREACH.sizes). */
export function createBaseGuide(map) {
  const { anchors } = map, wayTo = (size) => (size === 'large' && wallsOf(map)?.hostile ? 'fed' : size);
  const nameOf = (size) => (wallsOf(map)?.hostile && BREACH.sizes[size]?.label) || BASES.sizes[size].label;
  const sizes = Object.keys(BASES.sizes).filter((size) => anchors.bases.some(([, , s]) => s === size));
  return h('div', { class: `base-guide ${sizes.length ? '' : 'hidden'}` },
    sizes.map((size) => h('div', {}, baseGlyph(size), h('b', {}, nameOf(size)), h('span', {}, T.hud.baseGuide[wayTo(size)]))));
}

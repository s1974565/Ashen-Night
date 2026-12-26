// The swarm's bases explained: for each size on a map its glyph, its name and how it is taken (config/ui.js BASE_GUIDE).
import { BASES } from '../config/swarm.js';
import { BASE_GUIDE, MAPVIEW } from '../config/ui.js';
import { paintBlip } from './blips.js';
import { dprCanvas, h } from './dom.js';

const PX = 22;

/** The glyph a base of that size has on every map, as an element. */
function baseGlyph(size) {
  const cv = h('canvas'), { ctx, begin } = dprCanvas(cv, PX, PX);
  begin();
  paintBlip(ctx, MAPVIEW.bases[size], PX / 2, PX / 2);
  return cv;
}

/** Rows for the sizes that `map` has, the small ones first; an empty element without bases. */
export function createBaseGuide({ anchors }) {
  const sizes = Object.keys(BASES.sizes).filter((size) => anchors.bases.some(([, , s]) => s === size));
  return h('div', { class: `base-guide ${sizes.length ? '' : 'hidden'}` },
    sizes.map((size) => h('div', {}, baseGlyph(size), h('b', {}, BASES.sizes[size].label), h('span', {}, BASE_GUIDE[size]))));
}

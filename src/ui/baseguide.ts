// The swarm's bases explained: for each size on a map its glyph, its name and how it is taken (T.hud.baseGuide).
import { BREACH } from '../config/missions/breach.ts';
import { BASES } from '../config/combat/swarm.ts';
import { MAPVIEW } from '../config/presentation/ui.ts';
import { T } from '../text/index.ts';
import { paintBlip } from './blips.ts';
import { dprCanvas, h } from './dom.ts';
import { wallsOf } from './mapview.ts';
import type { GameMap } from '../sim/terrain.ts';

const PX = 22;

/** The glyph a base of that size has on every map, as an element. */
function baseGlyph(size: keyof typeof MAPVIEW.bases) {
  const cv = h('canvas'), { ctx, begin } = dprCanvas(cv, PX, PX);
  begin();
  paintBlip(ctx, MAPVIEW.bases[size], PX / 2, PX / 2);
  return cv;
}

/** Rows for the sizes that `map` has, the small ones first; an empty element without bases. Behind the swarm's walls the furnaces of the large one stand outside its shield (BREACH.sizes). */
export function createBaseGuide(map: GameMap) {
  const { anchors } = map, wayTo = (size: keyof typeof MAPVIEW.bases) => (size === 'large' && wallsOf(map)?.hostile ? 'fed' : size);
  const nameOf = (size: keyof typeof MAPVIEW.bases) => (wallsOf(map)?.hostile && (BREACH.sizes as Record<string, { label?: string }>)[size]?.label) || BASES.sizes[size].label;
  const sizes = (Object.keys(BASES.sizes) as (keyof typeof MAPVIEW.bases)[]).filter((size) => anchors.bases.some(([, , baseSize]) => baseSize === size));
  return h('div', { class: `base-guide ${sizes.length ? '' : 'hidden'}` },
    sizes.map((size) => h('div', {}, baseGlyph(size), h('b', {}, nameOf(size)), h('span', {}, T.hud.baseGuide[wayTo(size)]))));
}

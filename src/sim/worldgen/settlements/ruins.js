// Ruins: a hamlet that already fell — broken walls along a lane, a gutted church, burned car wrecks, rubble, dead trees and
// the bones of the people who did not leave in time.
import { RUINS } from '../../../config/worldgen.js';
import { TAU } from '../../../core/math.js';
import { addStreet } from '../roads.js';
import { pave } from '../surface.js';
import { ANYWHERE, OFF_ROAD, place, addDecor, strew } from '../place.js';
import { frame, xy, lineOf } from './common.js';

/** Plan the old lane. */
export function plan(site, ctx) {
  const at = frame(site.x, site.y, site.rot);
  site.at = at;
  site.lane = addStreet(
    ctx, 'dirt', [at(-site.r, 0), at(-site.r * 0.3, site.r * 0.12), at(site.r * 0.4, -site.r * 0.08), at(site.r, 0)], { site, lamps: false }
  );
  site.pads.push({ x: site.x, y: site.y, r: site.r * 0.8, blend: 0.6 });
}

/** Build broken houses, a ruined church, wrecks and debris. */
export function build(site, ctx) {
  const rng = ctx.rng, R = RUINS, at = site.at, rot = site.rot;
  for (let k = 0; k < 6; k++) {
    pave(ctx, ...at(rng.range(-0.6, 0.6) * site.r, rng.range(-0.6, 0.6) * site.r), 0, 0, 0, rng.range(60, 140), rng.pick(['ash', 'dirt']));
  }
  place(ctx, 'ruin', { ...xy(at(0, -site.r * 0.35)), rot: rot + Math.PI / 2, hw: 52, hh: 92, height: 110, style: 'stone' }, OFF_ROAD);
  for (let k = 0, n = rng.int(...R.ruins); k < n; k++) {
    const u = rng.range(-0.85, 0.85) * site.r, v = (rng.chance(0.5) ? 1 : -1) * rng.range(90, 200), style = rng.pick(R.styles);
    const [x, y] = at(u, v), r2 = rot + rng.range(-0.3, 0.3);
    if (rng.chance(R.shell)) shell(ctx, x, y, r2, style);
    else if (!place(ctx, 'ruin', { x, y, rot: r2, style }, OFF_ROAD)) continue;
    strew(ctx, ['rubble', 'debris', 'rubble'], 3, x, y, 80, 70);
  }
  for (let k = 0, n = rng.int(...R.wrecks); k < n; k++) {
    const [x, y] = at(rng.range(-0.7, 0.7) * site.r, rng.range(-30, 30));
    if (place(ctx, 'wreck', { x, y, rot: rot + rng.range(-0.6, 0.6), hw: 24, hh: 12, height: 15 }, ANYWHERE)) {
      addDecor(ctx, 'tire', x + 30, y + 10, 0);
    }
  }
  for (let k = 0; k < 6; k++) place(ctx, 'tree', { ...xy(at(rng.range(-1, 1) * site.r, rng.range(-1, 1) * site.r * 0.7)), style: 'dead' }, OFF_ROAD);
  for (let k = 0, n = rng.int(2, 5); k < n; k++) {
    addDecor(ctx, 'skeleton', ...at(rng.range(-0.6, 0.6) * site.r, rng.range(-0.5, 0.5) * site.r), rng.next() * TAU);
  }
  for (let k = 0; k < 10; k++) {
    addDecor(
      ctx, rng.pick(['debris', 'rubble', 'puddle', 'stump', 'barrel']), ...at(rng.range(-1, 1) * site.r, rng.range(-1, 1) * site.r * 0.8),
      rng.next() * TAU
    );
  }
  addDecor(ctx, 'sign', ...at(-site.r * 0.95, 40), rot);
}

/** A burned-out house shell: two broken walls meeting at a corner around a collapsed heap. */
function shell(ctx, x, y, rot, style) {
  const rng = ctx.rng, hw = rng.range(50, 70), hh = rng.range(40, 55), su = rng.chance(0.5) ? 1 : -1, sv = rng.chance(0.5) ? 1 : -1, group = ctx.groupSeq++;
  const at = frame(x, y, rot), wall = WALL_STYLE[style] ?? 'brick', height = rng.range(30, 62);
  lineOf(ctx, 'wall', ...at(-hw, sv * hh), ...at(hw * rng.range(0.2, 1), sv * hh), { style: wall, group, hh: 7, height, seg: 70, place: OFF_ROAD });
  lineOf(ctx, 'wall', ...at(su * hw, -hh * rng.range(0.2, 1)), ...at(su * hw, hh), {
    style: wall, group, hh: 7, height: height * 0.8, seg: 70, place: OFF_ROAD,
  });
  place(ctx, 'ruin', { ...xy(at(-su * hw * 0.15, -sv * hh * 0.2)), rot, hw: hw * 0.45, hh: hh * 0.45, height: 22, style, group }, OFF_ROAD);
}

const WALL_STYLE = { brick: 'brick', stone: 'stone', concrete: 'concrete' };

import type { Context, Settlement } from '../types.ts';
// Ruins: a hamlet that already fell — broken walls along a lane, a gutted church, burned car wrecks, rubble, dead trees and
// the bones of the people who did not leave in time.
import { RUINS } from '../../../config/world/worldgen.ts';
import { TAU } from '../../../core/math.ts';
import { addStreet } from '../roads.ts';
import { pave } from '../surface.ts';
import { ANYWHERE, OFF_ROAD, place, addDecor, strew } from '../place.ts';
import { frame, xy, lineOf } from './common.ts';

/** Plan the old lane. */
export function plan(site: Settlement, context: Context) {
  const at = frame(site.x, site.y, site.rot);
  site.at = at;
  site.lane = addStreet(
    context, 'dirt', [at(-site.r, 0), at(-site.r * 0.3, site.r * 0.12), at(site.r * 0.4, -site.r * 0.08), at(site.r, 0)], { site, lamps: false }
  );
  site.pads.push({ x: site.x, y: site.y, r: site.r * 0.8, blend: 0.6 });
}

/** Build broken houses, a ruined church, wrecks and debris. */
export function build(site: Settlement, context: Context) {
  const rng = context.rng, at = site.at, rot = site.rot;
  for (let slot = 0; slot < 6; slot++) {
    pave(context, ...at(rng.range(-0.6, 0.6) * site.r, rng.range(-0.6, 0.6) * site.r), 0, 0, 0, rng.range(60, 140), rng.pick(['ash', 'dirt']));
  }
  place(context, 'ruin', { ...xy(at(0, -site.r * 0.35)), rot: rot + Math.PI / 2, hw: 52, hh: 92, height: 110, style: 'stone' }, OFF_ROAD);
  for (let slot = 0, count = rng.int(...RUINS.ruins); slot < count; slot++) {
    const offsetX = rng.range(-0.85, 0.85) * site.r, offsetY = (rng.chance(0.5) ? 1 : -1) * rng.range(90, 200), style = rng.pick(RUINS.styles);
    const [positionX, positionY] = at(offsetX, offsetY), r2 = rot + rng.range(-0.3, 0.3);
    if (rng.chance(RUINS.shell)) shell(context, positionX, positionY, r2, style);
    else if (!place(context, 'ruin', { x: positionX, y: positionY, rot: r2, style }, OFF_ROAD)) continue;
    strew(context, ['rubble', 'debris', 'rubble'], 3, positionX, positionY, 80, 70);
  }
  for (let slot = 0, count = rng.int(...RUINS.wrecks); slot < count; slot++) {
    const [positionX, positionY] = at(rng.range(-0.7, 0.7) * site.r, rng.range(-30, 30));
    if (place(context, 'wreck', { x: positionX, y: positionY, rot: rot + rng.range(-0.6, 0.6), hw: 24, hh: 12, height: 15 }, ANYWHERE)) {
      addDecor(context, 'tire', positionX + 30, positionY + 10, 0);
    }
  }
  for (let slot = 0; slot < 6; slot++) place(context, 'tree', { ...xy(at(rng.range(-1, 1) * site.r, rng.range(-1, 1) * site.r * 0.7)), style: 'dead' }, OFF_ROAD);
  for (let slot = 0, count = rng.int(2, 5); slot < count; slot++) {
    addDecor(context, 'skeleton', ...at(rng.range(-0.6, 0.6) * site.r, rng.range(-0.5, 0.5) * site.r), rng.next() * TAU);
  }
  for (let slot = 0; slot < 10; slot++) {
    addDecor(
      context, rng.pick(['debris', 'rubble', 'puddle', 'stump', 'barrel']), ...at(rng.range(-1, 1) * site.r, rng.range(-1, 1) * site.r * 0.8),
      rng.next() * TAU
    );
  }
  addDecor(context, 'sign', ...at(-site.r * 0.95, 40), rot);
}

/** A burned-out house shell: two broken walls meeting at a corner around a collapsed heap. */
function shell(context: Context, positionX: number, positionY: number, rot: number, style: string) {
  const rng = context.rng, hw = rng.range(50, 70), hh = rng.range(40, 55), su = rng.chance(0.5) ? 1 : -1, sv = rng.chance(0.5) ? 1 : -1, group = context.groupSeq++;
  const at = frame(positionX, positionY, rot), wall = WALL_STYLE[style as keyof typeof WALL_STYLE] ?? 'brick', height = rng.range(30, 62);
  lineOf(context, 'wall', ...at(-hw, sv * hh), ...at(hw * rng.range(0.2, 1), sv * hh), { style: wall, group, hh: 7, height, seg: 70, place: OFF_ROAD });
  lineOf(context, 'wall', ...at(su * hw, -hh * rng.range(0.2, 1)), ...at(su * hw, hh), {
    style: wall, group, hh: 7, height: height * 0.8, seg: 70, place: OFF_ROAD,
  });
  place(context, 'ruin', { ...xy(at(-su * hw * 0.15, -sv * hh * 0.2)), rot, hw: hw * 0.45, hh: hh * 0.45, height: 22, style, group }, OFF_ROAD);
}

const WALL_STYLE = { brick: 'brick', stone: 'stone', concrete: 'concrete' };

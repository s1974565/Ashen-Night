import type { Context, Settlement } from '../types.ts';
// Mining camp: drill rigs feeding conveyors into a cement silo, a short mine track with hopper wagons, prefab huts, spoil
// heaps and clutter; a camp against the arena edge digs a mine mouth into the mountain.
import { MINING } from '../../../config/world/worldgen.ts';
import { TAU } from '../../../core/math.ts';
import { MASK } from '../context.ts';
import { addStreet } from '../roads.ts';
import { pave } from '../surface.ts';
import { ANYWHERE, OFF_ROAD, place, commitObstacle, makeObstacle, addDecor, strew } from '../place.ts';
import { frame, xy } from './common.ts';

/** Plan the track and the spoil heaps. */
export function plan(site: Settlement, context: Context) {
  const rng = context.rng, at = frame(site.x, site.y, site.rot);
  site.at = at;
  site.passBy = at(0, -site.r * 1.05);
  site.ports.push(site.passBy);
  site.track = addStreet(context, 'rail', [at(-site.r * 0.7, site.r * 0.35), at(site.r * 0.7, site.r * 0.35)], { site, lamps: false });
  site.pads.push({ x: site.x, y: site.y, r: site.r * 0.9, blend: 0.95 });
  for (let slot = 0; slot < MINING.spoil.count; slot++) {
    const angle = rng.next() * TAU, distance = site.r * MINING.spoil.dist;
    context.mounds.push({ x: site.x + Math.cos(angle) * distance, y: site.y + Math.sin(angle) * distance, r: rng.range(...MINING.spoil.r), h: rng.range(...MINING.spoil.h) });
  }
}

/** Build rigs, conveyors, silo, wagons, huts and the mine mouth. */
export function build(site: Settlement, context: Context) {
  const rng = context.rng, rot = site.rot, at = site.at, Mn = MINING, radius = site.r;
  pave(context, site.x, site.y, 0, 0, 0, radius * 0.85, 'gravel', MASK.PAVED);
  // processing: a cement silo fed by conveyors from the drill rigs around it
  const [sx, sy] = at(radius * 0.1, -radius * 0.05), plant = context.groupSeq++;
  place(context, 'silo', { x: sx, y: sy, r: 36, style: 'cement', group: plant }, OFF_ROAD);
  for (let slot = 0, count = rng.int(...Mn.rigs); slot < count; slot++) {
    const angle = rot + Math.PI * (0.65 + slot * 0.42) + rng.range(-0.1, 0.1), distance = rng.range(...Mn.rigDist);
    const rx = sx + Math.cos(angle) * distance, ry = sy + Math.sin(angle) * distance;
    if (!place(context, 'rig', { x: rx, y: ry, rot: angle, group: plant }, OFF_ROAD)) continue;
    const len = distance - 36 - 52, mx = sx + Math.cos(angle) * (36 + len / 2), my = sy + Math.sin(angle) * (36 + len / 2);
    place(context, 'conveyor', { x: mx, y: my, rot: angle, hw: len / 2 + 4, hh: 13, group: plant }, OFF_ROAD);
    strew(context, ['rubble'], 3, rx, ry, 70, 70);
  }
  // ore wagons on the mine track
  const group = context.groupSeq++;
  const [ax, ay] = site.track.pts[0], [bx, by] = site.track.pts[site.track.pts.length - 1], trot = Math.atan2(by - ay, bx - ax);
  for (let slot = 0, count = rng.int(...Mn.wagons); slot < count; slot++) {
    const progress = 0.15 + slot * 0.12;
    place(context, 'wagon', { x: ax + (bx - ax) * progress, y: ay + (by - ay) * progress, rot: trot, hw: 50, hh: 14, style: 'hopper', group }, ANYWHERE);
  }
  // camp: huts, a site office in a container, a fuel tank, crates, floodlights
  for (let slot = 0, count = rng.int(...Mn.huts); slot < count; slot++) {
    place(context, 'house', { ...xy(at(-radius * 0.55 + slot * 160, -radius * 0.55)), rot, style: 'prefab', hw: 46, hh: 34, height: 40 }, OFF_ROAD);
  }
  place(context, 'container', { ...xy(at(radius * 0.55, -radius * 0.55)), rot: rot + 0.1, style: 'white' }, OFF_ROAD);
  place(context, 'tank', { ...xy(at(radius * 0.62, radius * 0.05)), r: 34, style: 'fuel' }, OFF_ROAD);
  if (rng.chance(0.7)) place(context, 'truck', { ...xy(at(-radius * 0.6, radius * 0.05)), rot: rot + rng.range(-0.5, 0.5), style: 'cargo' }, OFF_ROAD);
  const cg = context.groupSeq++;
  for (let slot = 0, count = rng.int(...Mn.crates); slot < count; slot++) {
    place(context, 'crate', { ...xy(at(radius * 0.3 + slot * 34, -radius * 0.62)), rot, hw: 17, hh: 17, group: cg }, OFF_ROAD);
  }
  for (let slot = 0; slot < 4; slot++) place(context, 'boulder', { ...xy(at(rng.range(-0.9, 0.9) * radius, rng.range(0.55, 0.9) * radius)), r: rng.range(40, 60) }, OFF_ROAD);
  for (let slot = 0; slot < 12; slot++) {
    addDecor(
      context, rng.pick(['barrel', 'tire', 'debris', 'cone', 'rubble']), ...at(rng.range(-0.8, 0.8) * radius, rng.range(-0.8, 0.8) * radius),
      rng.next() * TAU
    );
  }
  for (const [fu, fv] of [[-0.7, -0.3], [0.7, -0.3], [0, 0.6]]) addDecor(context, 'lamp', ...at(fu * radius, fv * radius), 0);
  if (!site.def.noMouth) mineMouth(site, context);
}

/** A mine mouth dug into the mountain when the camp sits near the arena edge. */
function mineMouth(site: Settlement, context: Context) {
  const distances = [[site.x, 0, Math.PI / 2], [site.x, context.h, -Math.PI / 2], [0, site.y, 0], [context.w, site.y, Math.PI]]
    .map(([positionX, positionY, angle]) => [Math.hypot(site.x - positionX, site.y - positionY), positionX, positionY, angle]).sort((point, values) => point[0] - values[0])[0];
  if (distances[0] > site.r * 1.4) return;
  const [, positionX, positionY, angle] = distances, scenery = makeObstacle(context, 'minemouth', { x: positionX, y: positionY, rot: angle + Math.PI / 2, hw: 200, hh: 80, style: 'ridge' });
  scenery.x -= Math.cos(angle) * 10; scenery.y -= Math.sin(angle) * 10;
  commitObstacle(context, scenery);
  context.fixed.add(scenery);
}

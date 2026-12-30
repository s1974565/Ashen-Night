// Mining camp: drill rigs feeding conveyors into a cement silo, a short mine track with hopper wagons, prefab huts, spoil
// heaps and clutter; a camp against the arena edge digs a mine mouth into the mountain.
import { MINING } from '../../../config/worldgen.js';
import { TAU } from '../../../core/math.js';
import { M } from '../context.js';
import { addStreet } from '../roads.js';
import { pave } from '../surface.js';
import { ANYWHERE, OFF_ROAD, place, commitObstacle, makeObstacle, addDecor, strew } from '../place.js';
import { frame, xy } from './common.js';

/** Plan the track and the spoil heaps. */
export function plan(site, ctx) {
  const rng = ctx.rng, at = frame(site.x, site.y, site.rot);
  site.at = at;
  site.passBy = at(0, -site.r * 1.05);
  site.ports.push(site.passBy);
  site.track = addStreet(ctx, 'rail', [at(-site.r * 0.7, site.r * 0.35), at(site.r * 0.7, site.r * 0.35)], { site, lamps: false });
  site.pads.push({ x: site.x, y: site.y, r: site.r * 0.9, blend: 0.95 });
  for (let k = 0; k < MINING.spoil.count; k++) {
    const a = rng.next() * TAU, d = site.r * MINING.spoil.dist;
    ctx.mounds.push({ x: site.x + Math.cos(a) * d, y: site.y + Math.sin(a) * d, r: rng.range(...MINING.spoil.r), h: rng.range(...MINING.spoil.h) });
  }
}

/** Build rigs, conveyors, silo, wagons, huts and the mine mouth. */
export function build(site, ctx) {
  const rng = ctx.rng, rot = site.rot, at = site.at, Mn = MINING, R = site.r;
  pave(ctx, site.x, site.y, 0, 0, 0, R * 0.85, 'gravel', M.PAVED);
  // processing: a cement silo fed by conveyors from the drill rigs around it
  const [sx, sy] = at(R * 0.1, -R * 0.05), plant = ctx.groupSeq++;
  place(ctx, 'silo', { x: sx, y: sy, r: 36, style: 'cement', group: plant }, OFF_ROAD);
  for (let k = 0, n = rng.int(...Mn.rigs); k < n; k++) {
    const a = rot + Math.PI * (0.65 + k * 0.42) + rng.range(-0.1, 0.1), d = rng.range(...Mn.rigDist);
    const rx = sx + Math.cos(a) * d, ry = sy + Math.sin(a) * d;
    if (!place(ctx, 'rig', { x: rx, y: ry, rot: a, group: plant }, OFF_ROAD)) continue;
    const len = d - 36 - 52, mx = sx + Math.cos(a) * (36 + len / 2), my = sy + Math.sin(a) * (36 + len / 2);
    place(ctx, 'conveyor', { x: mx, y: my, rot: a, hw: len / 2 + 4, hh: 13, group: plant }, OFF_ROAD);
    strew(ctx, ['rubble'], 3, rx, ry, 70, 70);
  }
  // ore wagons on the mine track
  const group = ctx.groupSeq++;
  const [ax, ay] = site.track.pts[0], [bx, by] = site.track.pts[site.track.pts.length - 1], trot = Math.atan2(by - ay, bx - ax);
  for (let k = 0, n = rng.int(...Mn.wagons); k < n; k++) {
    const t = 0.15 + k * 0.12;
    place(ctx, 'wagon', { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, rot: trot, hw: 50, hh: 14, style: 'hopper', group }, ANYWHERE);
  }
  // camp: huts, a site office in a container, a fuel tank, crates, floodlights
  for (let k = 0, n = rng.int(...Mn.huts); k < n; k++) {
    place(ctx, 'house', { ...xy(at(-R * 0.55 + k * 160, -R * 0.55)), rot, style: 'prefab', hw: 46, hh: 34, height: 40 }, OFF_ROAD);
  }
  place(ctx, 'container', { ...xy(at(R * 0.55, -R * 0.55)), rot: rot + 0.1, style: 'white' }, OFF_ROAD);
  place(ctx, 'tank', { ...xy(at(R * 0.62, R * 0.05)), r: 34, style: 'fuel' }, OFF_ROAD);
  if (rng.chance(0.7)) place(ctx, 'truck', { ...xy(at(-R * 0.6, R * 0.05)), rot: rot + rng.range(-0.5, 0.5), style: 'cargo' }, OFF_ROAD);
  const cg = ctx.groupSeq++;
  for (let k = 0, n = rng.int(...Mn.crates); k < n; k++) {
    place(ctx, 'crate', { ...xy(at(R * 0.3 + k * 34, -R * 0.62)), rot, hw: 17, hh: 17, group: cg }, OFF_ROAD);
  }
  for (let k = 0; k < 4; k++) place(ctx, 'boulder', { ...xy(at(rng.range(-0.9, 0.9) * R, rng.range(0.55, 0.9) * R)), r: rng.range(40, 60) }, OFF_ROAD);
  for (let k = 0; k < 12; k++) {
    addDecor(
      ctx, rng.pick(['barrel', 'tire', 'debris', 'cone', 'rubble']), ...at(rng.range(-0.8, 0.8) * R, rng.range(-0.8, 0.8) * R),
      rng.next() * TAU
    );
  }
  for (const [fu, fv] of [[-0.7, -0.3], [0.7, -0.3], [0, 0.6]]) addDecor(ctx, 'lamp', ...at(fu * R, fv * R), 0);
  if (!site.def.noMouth) mineMouth(site, ctx);
}

/** A mine mouth dug into the mountain when the camp sits near the arena edge. */
function mineMouth(site, ctx) {
  const d = [[site.x, 0, Math.PI / 2], [site.x, ctx.h, -Math.PI / 2], [0, site.y, 0], [ctx.w, site.y, Math.PI]]
    .map(([x, y, a]) => [Math.hypot(site.x - x, site.y - y), x, y, a]).sort((p, q) => p[0] - q[0])[0];
  if (d[0] > site.r * 1.4) return;
  const [, x, y, a] = d, o = makeObstacle(ctx, 'minemouth', { x, y, rot: a + Math.PI / 2, hw: 200, hh: 80, style: 'ridge' });
  o.x -= Math.cos(a) * 10; o.y -= Math.sin(a) * 10;
  commitObstacle(ctx, o);
  ctx.fixed.add(o);
}

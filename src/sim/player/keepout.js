// What the player's machine must not get onto or into, because it is far too heavy for it: the station's hall and roofs (map.anchors.keepout), the trains (world.trains) and whatever else drives (sim/vehicles.js). It is held outside of
// them at any height, and slides off to the nearest side if it comes down on one. `top`: how high it is; `under`: a roof one walks under.
// Event: roofBarred, but for those vehicles, as for a roof that is an obstacle (`vital`, jump.js), for whoever tries it from above or in a jump.
import { PLAYER, TRAIN as T } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { onTheLine } from '../combat.js';
import { pushOff, putBeside, seenFrom, vehiclesOf } from '../vehicles.js';
import { barRoof } from './jump.js';

const K = PLAYER.keepout;

/** Push p out of the box (x, y, hw, hh); true if it was in there. sides: only to the left or right of it. */
function pushOut(p, { x, y, hw, hh }, sides) {
  const dx = p.x - x, dy = p.y - y, ox = hw + p.radius - Math.abs(dx), oy = hh + p.radius - Math.abs(dy);
  if (ox <= 0 || oy <= 0) return false;
  if (ox < oy || (sides && Math.abs(dy) < hh)) p.x += (dx < 0 ? -1 : 1) * ox;
  else p.y += (dy < 0 ? -1 : 1) * oy;
  return true;
}

/** One of them, `mid`: x of the middle of them all: over its top p slides off, held up there until it is; beside it p is stopped at once, unless one can walk `under` it. */
function hold(p, box, mid, dt, sides = false) {
  const above = p.z >= box.top - K.lip;
  if (!above) return !box.under && pushOut(p, box, sides);
  const dx = p.x - box.x, dy = p.y - box.y;
  if (p.z > box.top || Math.abs(dx) >= box.hw + p.radius || Math.abs(dy) >= box.hh + p.radius) return false;
  const across = sides || box.hw - Math.abs(dx) < box.hh - Math.abs(dy);
  if (!p.slip || (across && !p.slip[0])) p.slip = across ? [p.x < mid ? -1 : 1, 0] : [0, dy < 0 ? -1 : 1]; // across the platforms it goes on the same way from one roof to the next, out from the middle of them
  p.x += p.slip[0] * PLAYER.jump.slide * dt;
  p.y += p.slip[1] * PLAYER.jump.slide * dt;
  Object.assign(p, { z: box.top, vz: Math.max(0, p.vz), air: true, perch: null });
  return true;
}

const Q = {}; // scratch: the player as seen from a vehicle

/** The same for a vehicle v, on its own axes: over its roof p slides off to the side it is nearer to, beside it p is stopped. */
function holdBeside(p, v, dt) {
  const reach = v.half + v.wide + p.radius;
  if (Math.abs(p.x - v.x) > reach || Math.abs(p.y - v.y) > reach) return;
  const { z, vz, air, perch, radius, slip } = p, over = z >= v.top - K.lip;
  seenFrom(v, p, Object.assign(Q, { z, vz, air, perch, radius, slip }));
  if (!(over ? hold(Q, { x: 0, y: 0, hw: v.wide, hh: v.half, top: v.top }, 0, dt, true) : pushOff(v, Q, radius, dt))) return;
  putBeside(v, Q, p);
  Object.assign(p, { z: Q.z, vz: Q.vz, air: Q.air, perch: Q.perch, slip: Q.slip });
}

export function keepOut(world, p, dt) {
  const boxes = world.map.anchors.keepout, vehicles = vehiclesOf(world);
  if (!boxes && !world.trains.length && !vehicles.length) return;
  const mid = boxes?.[0].x ?? world.trains[0]?.x ?? 0;
  if (p.z < K.lip) p.slip = null;
  for (const v of vehicles) holdBeside(p, v, dt); // no word about these: one sees what one has jumped onto
  let barred = false;
  for (const b of boxes ?? []) if (hold(p, b, mid, dt)) barred = true;
  for (const t of world.trains) if (onTheLine(t) && hold(p, { x: t.x, y: clamp(p.y, t.y - t.half, t.y + t.half), hw: T.half, hh: 0.1, top: T.height }, mid, dt, true)) barred = true;
  if (barred && p.z >= K.tries) barRoof(world, p, boxes, p.z);
}

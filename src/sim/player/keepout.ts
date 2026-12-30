import type { Player, World, Vehicle } from '../types.ts';
import type { Point } from '../../core/math.ts';
// What the player's machine must not get onto or into, because it is far too heavy for it: the station's hall and roofs (map.anchors.keepout), the trains (world.trains) and whatever else drives (sim/vehicles.ts). It is held outside of
// them at any height, and slides off to the nearest side if it comes down on one. `top`: how high it is; `under`: a roof one walks under.
// Event: roofBarred, but for those vehicles, as for a roof that is an obstacle (`vital`, jump.ts), for whoever tries it from above or in a jump.
import { PLAYER, TRAIN as T } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { onTheLine } from '../combat.ts';
import { pushOff, putBeside, seenFrom, vehiclesOf } from '../vehicles.ts';
import { barRoof } from './jump.ts';

const KEEPOUT = PLAYER.keepout;
type RoofBox = Point & { hw: number; hh: number; top: number; under?: boolean };
type Body = Pick<Player, 'x' | 'y' | 'z' | 'vz' | 'perch' | 'radius' | 'air' | 'slip'>;

/** Push p out of the box (x, y, hw, hh); true if it was in there. sides: only to the left or right of it. */
function pushOut(body: Body, { x: worldX, y: worldY, hw, hh }: RoofBox, sides: boolean) {
  const dx = body.x - worldX, dy = body.y - worldY, ox = hw + body.radius - Math.abs(dx), oy = hh + body.radius - Math.abs(dy);
  if (ox <= 0 || oy <= 0) return false;
  if (ox < oy || (sides && Math.abs(dy) < hh)) body.x += (dx < 0 ? -1 : 1) * ox;
  else body.y += (dy < 0 ? -1 : 1) * oy;
  return true;
}

/** One of them, `mid`: x of the middle of them all: over its top p slides off, held up there until it is; beside it p is stopped at once, unless one can walk `under` it. */
function hold(body: Body, box: RoofBox, mid: number, dt: number, sides = false) {
  const above = body.z >= box.top - KEEPOUT.lip;
  if (!above) return !box.under && pushOut(body, box, sides);
  const dx = body.x - box.x, dy = body.y - box.y;
  if (body.z > box.top || Math.abs(dx) >= box.hw + body.radius || Math.abs(dy) >= box.hh + body.radius) return false;
  const across = sides || box.hw - Math.abs(dx) < box.hh - Math.abs(dy);
  if (!body.slip || (across && !body.slip[0])) body.slip = across ? [body.x < mid ? -1 : 1, 0] : [0, dy < 0 ? -1 : 1]; // across the platforms it goes on the same way from one roof to the next, out from the middle of them
  body.x += body.slip[0] * PLAYER.jump.slide * dt;
  body.y += body.slip[1] * PLAYER.jump.slide * dt;
  Object.assign(body, { z: box.top, vz: Math.max(0, body.vz), air: true, perch: null });
  return true;
}

const body = {} as Body; // scratch: the player as seen from a vehicle

/** The same for a vehicle v, on its own axes: over its roof p slides off to the side it is nearer to, beside it p is stopped. */
function holdBeside(player: Player, vehicle: Vehicle, dt: number) {
  const reach = vehicle.half + vehicle.wide + player.radius;
  if (Math.abs(player.x - vehicle.x) > reach || Math.abs(player.y - vehicle.y) > reach) return;
  const { z: height, vz, air, perch, radius, slip } = player, over = height >= vehicle.top - KEEPOUT.lip;
  seenFrom(vehicle, player, Object.assign(body, { z: height, vz, air, perch, radius, slip }));
  if (!(over ? hold(body, { x: 0, y: 0, hw: vehicle.wide, hh: vehicle.half, top: vehicle.top }, 0, dt, true) : pushOff(vehicle, body, radius, dt))) return;
  putBeside(vehicle, body, player);
  Object.assign(player, { z: body.z, vz: body.vz, air: body.air, perch: body.perch, slip: body.slip });
}

export function keepOut(world: World, player: Player, dt: number) {
  const boxes = world.map.anchors.keepout, vehicles = vehiclesOf(world);
  if (!boxes && !world.trains.length && !vehicles.length) return;
  const mid = boxes?.[0].x ?? world.trains[0]?.x ?? 0;
  if (player.z < KEEPOUT.lip) player.slip = null;
  for (const vehicle of vehicles) holdBeside(player, vehicle, dt); // no word about these: one sees what one has jumped onto
  let barred = false;
  for (const box of boxes ?? []) if (hold(player, box, mid, dt)) barred = true;
  for (const train of world.trains) if (onTheLine(train) && hold(
    player,
    { x: train.x, y: clamp(player.y, train.y - train.half, train.y + train.half), hw: T.half, hh: 0.1, top: T.height },
    mid, dt, true
  )) barred = true;
  if (barred && player.z >= KEEPOUT.tries) barRoof(world, player, boxes, player.z);
}

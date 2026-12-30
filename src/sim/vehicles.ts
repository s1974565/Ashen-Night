import type { World, Hull, Vehicle } from './types.ts';
import type { Point } from '../core/math.ts';
// What drives over the field and has a body: the carriers of the convoy, on the move, halted or burnt out (world.trucks), the buses of the first night (world.evacuation), and the carriers with a hold that stand on the ground (world.carriers). Nobody of the
// player's side gets through one: whoever walks into its side is stopped there, whoever stands before one that drives is pushed on by its nose and off to a side, and nobody is hurt by it. The trains are
// on rails and have rules of their own (director/train.ts). The player's machine, which jumps, is held off by player/keepout.ts.
import { CONVOY, EVACUATION, FERRY } from '../config/index.ts';
import { alongHull, outbound } from '../core/flight/carrier.ts';

const { hull: TRUCK } = CONVOY, BUS = { half: EVACUATION.long / 2, wide: EVACUATION.half, top: EVACUATION.height };
const { ahead: BOW, half: WIDE, top: TOP } = FERRY.hull, { hinge: STERN } = FERRY.ramp, HOLD = { half: (BOW - STERN) / 2, wide: WIDE, top: TOP };

const box = ({ x: worldX, y: worldY }: Point, aim: number, speed: number, { half, wide, top }: Hull) => ({ x: worldX, y: worldY, c: Math.cos(aim), s: Math.sin(aim), speed, half, wide, top });

/** All of them: {x, y, c, s (cos and sin of its heading), speed, half (its length), wide (half its breadth), top}. */
export function vehiclesOf(world: World) {
  const list = [];
  for (const truck of world.trucks) if (truck.state !== 'arrived') list.push(box(truck, truck.heading, truck.v, TRUCK));
  for (const bus of world.evacuation?.buses ?? []) if (bus.state !== 'gone') list.push(box(bus, bus.aim, bus.speed, BUS));
  for (const carrier of world.carriers) {
    if (carrier.job !== 'hold' || !carrier.down || !outbound(carrier)) continue;
    const [worldX, worldY] = alongHull(carrier, (BOW + STERN) / 2);
    list.push(box({ x: worldX, y: worldY }, carrier.face, 0, HOLD));
  }
  return list;
}

/** Where (x, y) is, seen from vehicle v: `x` across it, to its right, and `y` along it, ahead. Into `out`. */
export function seenFrom(vehicle: Vehicle, { x: worldX, y: worldY }: Point, out: Point) {
  const dx = worldX - vehicle.x, dy = worldY - vehicle.y;
  out.x = dy * vehicle.c - dx * vehicle.s;
  out.y = dx * vehicle.c + dy * vehicle.s;
  return out;
}

/** The reverse: puts `body` where `at` is, seen from v. */
export function putBeside(vehicle: Vehicle, at: Point, body: Point) {
  body.x = vehicle.x + at.y * vehicle.c - at.x * vehicle.s;
  body.y = vehicle.y + at.y * vehicle.s + at.x * vehicle.c;
}

/** Push `at` (seen from v) out of it by the nearest way, and one with radius r that its nose carries along also off to the side. Is it touched at all? */
export function pushOff(vehicle: Vehicle, at: Point, radius: number, dt: number) {
  const ox = vehicle.wide + radius - Math.abs(at.x), oy = vehicle.half + radius - Math.abs(at.y), side = at.x < 0 ? -1 : 1;
  if (ox <= 0 || oy <= 0) return false;
  if (ox < oy || Math.abs(at.y) < vehicle.half) at.x += side * ox;
  else {
    at.y += Math.sign(at.y) * oy;
    if (at.y > 0) at.x += side * Math.min(ox, vehicle.speed * dt);
  }
  return true;
}

const AT = { x: 0, y: 0 }; // scratch

/** Hold a machine on the ground, of radius r, out of all of these. */
export function clearOfVehicles(vehicles: Vehicle[], body: Point, radius: number, dt: number) {
  for (const vehicle of vehicles) if (pushOff(vehicle, seenFrom(vehicle, body, AT), radius, dt)) putBeside(vehicle, AT, body);
}

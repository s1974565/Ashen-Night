// What drives over the field and has a body: the carriers of the convoy, on the move, halted or burnt out (world.trucks), the buses of the first night (world.evacuation), and the carriers with a hold that stand on the ground (world.carriers). Nobody of the
// player's side gets through one: whoever walks into its side is stopped there, whoever stands before one that drives is pushed on by its nose and off to a side, and nobody is hurt by it. The trains are
// on rails and have rules of their own (director/train.js). The player's machine, which jumps, is held off by player/keepout.js.
import { CONVOY, EVACUATION, FERRY } from '../config/index.js';
import { alongHull, outbound } from '../core/carrier.js';

const { hull: TRUCK } = CONVOY, BUS = { half: EVACUATION.long / 2, wide: EVACUATION.half, top: EVACUATION.height };
const { ahead: BOW, half: WIDE, top: TOP } = FERRY.hull, { hinge: STERN } = FERRY.ramp, HOLD = { half: (BOW - STERN) / 2, wide: WIDE, top: TOP };

const box = ({ x, y }, aim, speed, { half, wide, top }) => ({ x, y, c: Math.cos(aim), s: Math.sin(aim), speed, half, wide, top });

/** All of them: {x, y, c, s (cos and sin of its heading), speed, half (its length), wide (half its breadth), top}. */
export function vehiclesOf(world) {
  const list = [];
  for (const t of world.trucks) if (t.state !== 'arrived') list.push(box(t, t.heading, t.v, TRUCK));
  for (const b of world.evacuation?.buses ?? []) if (b.state !== 'gone') list.push(box(b, b.aim, b.speed, BUS));
  for (const c of world.carriers) {
    if (c.job !== 'hold' || !c.down || !outbound(c)) continue;
    const [x, y] = alongHull(c, (BOW + STERN) / 2);
    list.push(box({ x, y }, c.face, 0, HOLD));
  }
  return list;
}

/** Where (x, y) is, seen from vehicle v: `x` across it, to its right, and `y` along it, ahead. Into `out`. */
export function seenFrom(v, { x, y }, out) {
  const dx = x - v.x, dy = y - v.y;
  out.x = dy * v.c - dx * v.s;
  out.y = dx * v.c + dy * v.s;
  return out;
}

/** The reverse: puts `body` where `at` is, seen from v. */
export function putBeside(v, at, body) {
  body.x = v.x + at.y * v.c - at.x * v.s;
  body.y = v.y + at.y * v.s + at.x * v.c;
}

/** Push `at` (seen from v) out of it by the nearest way, and one with radius r that its nose carries along also off to the side. Is it touched at all? */
export function pushOff(v, at, r, dt) {
  const ox = v.wide + r - Math.abs(at.x), oy = v.half + r - Math.abs(at.y), side = at.x < 0 ? -1 : 1;
  if (ox <= 0 || oy <= 0) return false;
  if (ox < oy || Math.abs(at.y) < v.half) at.x += side * ox;
  else {
    at.y += Math.sign(at.y) * oy;
    if (at.y > 0) at.x += side * Math.min(ox, v.speed * dt);
  }
  return true;
}

const AT = { x: 0, y: 0 }; // scratch

/** Hold a machine on the ground, of radius r, out of all of these. */
export function clearOfVehicles(vehicles, body, r, dt) {
  for (const v of vehicles) if (pushOff(v, seenFrom(v, body, AT), r, dt)) putBeside(v, AT, body);
}

// Where 등대 hangs over an arena, how it swings to bring its guns to bear, and the way things take from it to the ground. Points are
// {x, y, z} with y up, as in three.js; the ground is (x, z). Shared by the simulation (sim/gunnery.js), what draws and what sounds.
import { SHIP } from '../config/ship.js';
import { OPENING } from '../config/opening.js';
import { STRIKE_RULES } from '../config/strikes.js';
import { hermite } from './curve.js';
import { angleDiff, clamp, lerp } from './math.js';

const { guns: G, swing: S } = SHIP, NOWHERE = [0, 0, 0];

/**
 * The ship over an arena {w, h}, where it usually hangs: { x, y, z, yaw (rotation about y), ports: { bays, hangar, lamp } (world points),
 * swing: { q (radians it has swung from there), v (rad/s) }, home }.
 */
export function shipOver({ w, h }) {
  const ca = Math.cos(SHIP.azimuth), sa = Math.sin(SHIP.azimuth);
  const reach = SHIP.standoff + (Math.abs(ca) * w + Math.abs(sa) * h) / 2;
  const home = {
    x: w / 2 + ca * reach, y: reach * Math.tan(SHIP.elevation), z: h / 2 + sa * reach, reach,
    yaw: Math.atan2(-ca, -sa) + SHIP.turn, // +Z faces the arena
  };
  const ports = Object.fromEntries(Object.entries(SHIP.ports).map(([name, list]) => [name, list.map(() => ({ x: 0, y: 0, z: 0 }))]));
  return swingShip({ home, ports, swing: { q: 0, v: 0 } }, 0);
}

/** A point [x, y, z] of ship space in the world, written to out. */
export function aboard({ x, y, z, yaw }, [px, py, pz], out) {
  const c = Math.cos(yaw) * SHIP.scale, s = Math.sin(yaw) * SHIP.scale;
  out.x = x + px * c + pz * s;
  out.y = y + py * SHIP.scale;
  out.z = z - px * s + pz * c;
  return out;
}

/** Where the ship is, having swung by q: turned, and moved along its keel, written to out {x, y, z, yaw}. */
function swungBy({ home }, q, out) {
  const along = Math.tan(S.slide * q) * home.reach;
  out.x = home.x - Math.cos(home.yaw) * along;
  out.y = home.y;
  out.z = home.z + Math.sin(home.yaw) * along;
  out.yaw = home.yaw - (1 - S.slide) * q;
  return out;
}

/** Puts the ship where it is having swung by q, its ports with it. */
export function swingShip(ship, q) {
  ship.swing.q = q;
  swungBy(ship, q, ship);
  for (const [name, list] of Object.entries(SHIP.ports)) list.forEach((at, i) => aboard(ship, at, ship.ports[name][i]));
  return ship;
}

const pose = {}; // scratch
/** How far (x, z) is off the middle of the guns' arc once the ship has swung by q, in radians; > 0 where a larger q brings it nearer. */
export function offArc(ship, q, x, z) {
  const { x: sx, z: sz, yaw } = swungBy(ship, q, pose);
  return angleDiff(Math.PI / 2 - yaw - G.arc.middle, Math.atan2(z - sz, x - sx));
}

/** The swing nearest to q from which the guns bear on (x, z). */
export function swingToBear(ship, q, x, z) {
  const reach = G.arc.half - G.margin;
  if (Math.abs(offArc(ship, q, x, z)) <= G.arc.half) return q;
  for (let i = 0; i < 6; i++) { // almost linear in q
    const off = offArc(ship, q, x, z);
    q = clamp(q + off - Math.sign(off) * reach, -S.most, S.most);
  }
  return q;
}

/** One step of a swing {q, v} toward `goal`: gathers way, holds its rate, slows down in time. */
export function swingStep(swing, goal, dt) {
  const left = goal - swing.q, most = Math.min(S.rate, Math.sqrt(2 * S.accel * Math.abs(left)));
  swing.v += clamp(Math.sign(left) * most - swing.v, -S.accel * dt * 1.5, S.accel * dt * 1.5);
  if (Math.abs(left) < S.accel * dt * dt * 2 && Math.abs(swing.v) < S.accel * dt * 3) Object.assign(swing, { q: goal, v: 0 });
  else swing.q += swing.v * dt;
}

const local = {}; // scratch
/** The bearing and the angle down at which a gun on `mount` (ship space) looks at the world point `to`, written to out {yaw, down}. */
export function layGun(ship, mount, to, out) {
  aboard(ship, mount, local);
  const dx = to.x - local.x, dy = to.y - local.y, dz = to.z - local.z;
  out.yaw = angleDiff(ship.yaw, Math.atan2(dx, dz)); // from +Z toward +X
  out.down = Math.atan2(-dy, Math.hypot(dx, dz));
  return out;
}

/** The world point of a muzzle, `length` from the mount and `side` beside its middle, of a gun laid {yaw, down}. */
export function muzzleOf(ship, [x, y, z], length, side, { yaw, down }, out) {
  const c = Math.cos(yaw), s = Math.sin(yaw), far = length * Math.cos(down);
  return aboard(ship, [x + side * c + far * s, y - length * Math.sin(down), z - side * s + far * c], out);
}

/**
 * Where the ship is drawn {x, y, z, yaw}, written to out: `ahead` units along its keel and `up` from its place, or from where its drop bay is at
 * `berth` {x, y, z, yaw} while it is `over` that (core/opening.js).
 */
export function shipAt(ship, berth, out) {
  const at = berth.over ? berth : ship, [bx, by, bz] = berth.over ? SHIP.ports.bays[OPENING.berth.bay] : NOWHERE;
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw), along = berth.ahead - bx * SHIP.scale, aside = bz * SHIP.scale;
  out.x = at.x + along * c - aside * s;
  out.y = at.y + berth.up - by * SHIP.scale;
  out.z = at.z - along * s - aside * c;
  out.yaw = at.yaw;
  return out;
}

/** Seconds a thing of a kind (SHIP.falls) is on its way for a strike that lands `delay` s after its call. */
export const flightTime = (kind, delay = Infinity) => Math.min(SHIP.falls[kind].flight, delay);

/** Share of its way a thing has made that lands in `left` of its `flight` s; -1 while still aboard, and once it is down. */
export const progress = (kind, left, flight) => (left > 0 && left <= flight ? (1 - left / flight) ** SHIP.falls[kind].hurry : -1);

/** The point at share u of the way from a port to (x, y, z), written to out with the heading there (dx, dy, dz: not of unit length). */
export function onWay(kind, from, x, y, z, u, out) {
  const { bend } = SHIP.falls[kind];
  // quadratic Bézier: its middle point lies on the straight line for bend 0, right above the target for 1 and right below the port for -1
  const along = 0.5 + bend / 2, down = 0.5 - bend / 2;
  const mx = lerp(from.x, x, along), my = lerp(from.y, y, down), mz = lerp(from.z, z, along);
  const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  out.x = a * from.x + b * mx + c * x;
  out.y = a * from.y + b * my + c * y;
  out.z = a * from.z + b * mz + c * z;
  out.dx = lerp(mx - from.x, x - mx, u);
  out.dy = lerp(my - from.y, y - my, u);
  out.dz = lerp(mz - from.z, z - mz, u);
  return out;
}

const { kick: KICK, dive: DIVE, homeSpeed: HOME_SPEED } = SHIP.hangar;

/** The way (hermite's) of a craft in T s from the hangar to a place it passes at the velocity (dx, dy, dz), written to out. */
export function fromHangar(ship, { x, y, z, dx, dy, dz }, T, out) {
  const [door] = ship.ports.hangar, ox = Math.sin(ship.yaw), oz = Math.cos(ship.yaw); // over the ship's near flank
  return Object.assign(out, { x0: door.x, y0: door.y, z0: door.z, vx0: ox * KICK, vy0: -KICK * DIVE, vz0: oz * KICK, x1: x, y1: y, z1: z, vx1: dx, vy1: dy, vz1: dz, T });
}

/** The way home from such a place into the hangar. */
export function toHangar(ship, { x, y, z, dx, dy, dz }, T, out) {
  const [door] = ship.ports.hangar, ox = Math.sin(ship.yaw), oz = Math.cos(ship.yaw);
  return Object.assign(out, { x0: x, y0: y, z0: z, vx0: dx, vy0: dy, vz0: dz, x1: door.x, y1: door.y, z1: door.z, vx1: -ox * HOME_SPEED, vy1: 0, vz1: -oz * HOME_SPEED, T });
}

const { arrive: ARRIVE, leave: LEAVE } = STRIKE_RULES.wing;
const slot = {}, way = {}; // scratch: the end of an escort's way at the player, and the way

/**
 * Where a flying escort (sim/wing.js) is, `ago` s back, written to out with its velocity (dx, dy, dz): on its way from the hangar to its slot, there, or on
 * its way home. False while it is aboard.
 */
export function escortAt(ship, c, out, ago = 0) {
  const t = c.t - ago, coming = c.phase === 'arrive';
  if (coming && t < 0) return false;
  if (!coming && (c.phase === 'hover' || t < 0)) {
    out.x = c.x - c.vx * ago; out.y = c.z - c.vz * ago; out.z = c.y - c.vy * ago;
    out.dx = c.vx; out.dy = c.vz; out.dz = c.vy;
    return true;
  }
  Object.assign(slot, { x: c.x, y: c.z, z: c.y, dx: c.vx, dy: c.vz, dz: c.vy });
  if (coming) fromHangar(ship, slot, ARRIVE, way);
  else toHangar(ship, slot, LEAVE, way);
  hermite(way, clamp(t / way.T, 0, 1), out);
  return true;
}

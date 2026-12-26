// Where 등대 hangs over an arena, and the way things take from it to the ground. Points are {x, y, z} with y up, as in three.js;
// the ground is (x, z). Shared by what draws and what sounds; the simulation does not know the ship.
import { SHIP } from '../config/ship.js';
import { OPENING } from '../config/opening.js';
import { STRIKE_RULES } from '../config/strikes.js';
import { hermite } from './curve.js';
import { angleDiff, clamp, lerp } from './math.js';

const ships = new WeakMap();

/** The ship over an arena {w, h}: { x, y, z, yaw (rotation about y), ports: { guns, rail, bays, hangar, lamp } } with ports as world points. */
export function shipOver(arena) {
  if (!ships.has(arena)) ships.set(arena, placeShip(arena));
  return ships.get(arena);
}

function placeShip({ w, h }) {
  const ca = Math.cos(SHIP.azimuth), sa = Math.sin(SHIP.azimuth);
  const reach = SHIP.standoff + (Math.abs(ca) * w + Math.abs(sa) * h) / 2;
  const at = { x: w / 2 + ca * reach, y: reach * Math.tan(SHIP.elevation), z: h / 2 + sa * reach };
  const yaw = Math.atan2(-ca, -sa) + SHIP.turn; // +Z faces the arena
  const cy = Math.cos(yaw) * SHIP.scale, sy = Math.sin(yaw) * SHIP.scale;
  const port = ([x, y, z]) => ({ x: at.x + x * cy + z * sy, y: at.y + y * SHIP.scale, z: at.z - x * sy + z * cy });
  const ports = Object.fromEntries(Object.entries(SHIP.ports).map(([name, list]) => [name, list.map(port)]));
  return { ...at, yaw, ports };
}

/** The ship's place {x, y, z, yaw}, brought share k of the way to where its drop bay is at `berth` {x, y, z, yaw, k}, written to out. */
export function shipAt(ship, berth, out) {
  const { x, y, z, yaw } = ship, { k } = berth, [bx, by, bz] = SHIP.ports.bays[OPENING.berth.bay];
  const c = Math.cos(berth.yaw) * SHIP.scale, s = Math.sin(berth.yaw) * SHIP.scale;
  out.x = lerp(x, berth.x - bx * c - bz * s, k);
  out.y = lerp(y, berth.y - by * SHIP.scale, k);
  out.z = lerp(z, berth.z + bx * s - bz * c, k);
  out.yaw = yaw + angleDiff(yaw, berth.yaw) * k;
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

const { arrive: ARRIVE, leave: LEAVE } = STRIKE_RULES.wing, E = SHIP.escorts;
const way = {}; // scratch: the curve of an escort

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
  const [door] = ship.ports.hangar, ox = Math.sin(ship.yaw), oz = Math.cos(ship.yaw); // out of the hangar, over the ship's near flank
  if (coming) {
    way.x0 = door.x; way.y0 = door.y; way.z0 = door.z; way.vx0 = ox * E.kick; way.vy0 = -E.kick * E.dive; way.vz0 = oz * E.kick;
    way.x1 = c.x; way.y1 = c.z; way.z1 = c.y; way.vx1 = c.vx; way.vy1 = c.vz; way.vz1 = c.vy;
  } else {
    way.x0 = c.x; way.y0 = c.z; way.z0 = c.y; way.vx0 = c.vx; way.vy0 = c.vz; way.vz0 = c.vy;
    way.x1 = door.x; way.y1 = door.y; way.z1 = door.z; way.vx1 = -ox * E.homeSpeed; way.vy1 = 0; way.vz1 = -oz * E.homeSpeed;
  }
  way.T = coming ? ARRIVE : LEAVE;
  hermite(way, clamp(t / way.T, 0, 1), out);
  return true;
}

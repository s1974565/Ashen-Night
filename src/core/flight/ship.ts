import type { Vector, Motion, Curve } from '../curve.ts';
import type { Arena } from '../math.ts';

export interface Pose extends Vector { yaw: number }
export type Home = Pose & { reach: number };
interface Swing { q: number; v: number }
interface Bearing { home: Home; turned?: number }
interface Mounts extends Bearing { ports: Record<string, Vector[]>; swing: Swing }
export interface Ship extends Pose, Mounts {}
export interface JumpShip extends Ship {
  jumps: number;
  past?: Ship | null;
  places: Home[];
  place: number;
}
export type FlightShip = Ship & Partial<Pick<JumpShip, 'past' | 'jumps'>>;

interface Escort extends Vector {
  t: number; phase: string; vx: number; vy: number; vz: number; jumps: number; rise: number;
}
export interface JumpLook {
  leaving: boolean; ahead: number; stretch: number; engines: number; glow: number; trail: number; seen: number;
}
type Hangar = Pick<Ship, 'yaw' | 'ports'>;
type Aim = { yaw: number; down: number };
type FlightKind = keyof typeof SHIP.falls;

// Where 등대 hangs over an arena, how it swings to bring its guns to bear, and the way things take from it to the ground. Points are
// {x, y, z} with y up, as in three.js; the ground is (x, z). Shared by the simulation (sim/gunnery.ts), what draws and what sounds.
import { SHIP } from '../../config/fleet/ship.ts';
import { OPENING } from '../../config/fleet/opening.ts';
import { STRIKE_RULES } from '../../config/combat/strikes.ts';
import { hermite } from '../curve.ts';
import { angleDiff, clamp, lerp, smoothstep } from '../math.ts';

const portLists = Object.entries(SHIP.ports);
const { guns, swing: swingRules } = SHIP, NOWHERE = [0, 0, 0];

/** Where a ship hangs over an arena {w, h} that has the place { azimuth, elevation, standoff, turn } (config/fleet/ship.ts): { x, y, z, yaw, reach (from the middle, on the ground) }. */
export function hangOver({ w: width, h: height }: Arena, { azimuth, elevation, standoff, turn }: { azimuth: number; elevation: number; standoff: number; turn: number }) {
  const ca = Math.cos(azimuth), sa = Math.sin(azimuth), reach = standoff + (Math.abs(ca) * width + Math.abs(sa) * height) / 2;
  return { x: width / 2 + ca * reach, y: reach * Math.tan(elevation), z: height / 2 + sa * reach, yaw: Math.atan2(-ca, -sa) + turn, reach }; // +Z faces the arena
}

/**
 * The ship over an arena {w, h}, where it usually hangs: { x, y, z, yaw (rotation about y), ports: { bays, hangar, lamp } (world points),
 * swing: { q (radians it has swung from there), v (rad/s) }, home, turned (radians its hull has turned under its guns, which go on facing the same way) }.
 */
export function shipOver(arena: Arena) {
  const home = hangOver(arena, SHIP);
  const ports = Object.fromEntries(portLists.map(([name, list]) => [name, list.map(() => ({ x: 0, y: 0, z: 0 }))]));
  return swingShip({ home, ports, swing: { q: 0, v: 0 }, turned: 0 }, 0);
}

/** A point [x, y, z] of ship space in the world, written to out. */
export function aboard({ x, y, z, yaw }: Pose, [px, py, pz]: readonly number[], out: Partial<Vector>) {
  const cosine = Math.cos(yaw) * SHIP.scale, sine = Math.sin(yaw) * SHIP.scale;
  out.x = x + px * cosine + pz * sine;
  out.y = y + py * SHIP.scale;
  out.z = z - px * sine + pz * cosine;
  return out as Vector;
}

/** Where the ship is, having swung by q: turned, and moved along its keel, written to out {x, y, z, yaw}. */
function swungBy({ home, turned = 0 }: Bearing, angle: number, out: Partial<Pose>) {
  const along = Math.tan(swingRules.slide * angle) * home.reach;
  out.x = home.x - Math.cos(home.yaw) * along;
  out.y = home.y;
  out.z = home.z + Math.sin(home.yaw) * along;
  out.yaw = home.yaw - (1 - swingRules.slide) * angle + turned;
  return out as Pose;
}

/** Where a ship that hangs at `home` is, having swung by q: {x, y, z, yaw}. */
export const swungTo = (home: Home, angle: number) => swungBy({ home }, angle, {});

/** Puts the ship where it is having swung by q, its ports with it. */
export function swingShip(ship: Mounts & Partial<Pose>, angle: number) {
  ship.swing.q = angle;
  const pose = swungBy(ship, angle, ship);
  for (const [name, list] of portLists) {
    const ports = ship.ports[name];
    for (let index = 0; index < list.length; index++) aboard(pose, list[index], ports[index]);
  }
  return ship as Ship;
}

/** The ship moves over to another place at once, swung there by q; what is still on its way to or from the old one goes by `past` (asOf). */
export function moveShip(ship: JumpShip, place: number, angle: number) {
  const { x, y, z, yaw, home, ports, swing } = ship;
  ship.past = { x, y, z, yaw, home, swing: { ...swing }, ports: Object.fromEntries(Object.entries(ports).map(([name, list]) => [name, list.map((port) => ({ ...port }))])) };
  ship.home = ship.places[place];
  ship.place = place;
  ship.jumps++;
  ship.swing.v = 0;
  return swingShip(ship, angle);
}

/** The ship for something that set out as it had made `jumps` jumps: where it was then, if it has gone since. */
export function asOf(ship: FlightShip, jumps = ship.jumps): Ship {
  return ship.past && jumps !== undefined && ship.jumps !== undefined && jumps < ship.jumps ? ship.past : ship;
}

const { gather: GATHER, go: GO, gone: GONE, come: COME, settle: SETTLE } = SHIP.jump, { reach: REACH, stretch: STRETCH, glide: GLIDE, fade: FADE } = OPENING.jump;
/** Seconds from the beginning of a jump until the ship is at the other place, and until it can fire from there. */
export const JUMP_MOVES = GATHER + GO + GONE / 2, JUMP_TIME = GATHER + GO + GONE + COME;

/** How the ship looks `t` s into a jump, written to out as core/flight/opening.ts shipLeaves does: { ahead, stretch, seen, engines, trail, leaving (still from the old place), glow (0..1: the light on it) }. False once it is over. */
export function jumpLook(time: number, out: Partial<JumpLook>) {
  if (time < 0 || time > JUMP_TIME + SETTLE) return false;
  const leaving = time < JUMP_MOVES, go = clamp((time - GATHER) / GO, 0, 1), come = clamp((time - GATHER - GO - GONE) / COME, 0, 1), rest = clamp((time - GATHER - GO - GONE) / SETTLE, 0, 1);
  out.leaving = leaving;
  out.ahead = leaving ? REACH * go ** 3 : -REACH * (1 - come) ** 4 - GLIDE * (1 - rest) ** 3;
  out.stretch = 1 + (STRETCH - 1) * (leaving ? go * go : (1 - come) ** 2);
  out.seen = leaving ? 1 - smoothstep(0.5, 0.95, go) : smoothstep(0.1, 0.7, come);
  out.engines = leaving ? smoothstep(0, GATHER, time) : (1 - rest) ** 2;
  out.trail = (leaving ? go : come) * (1 - smoothstep(0, FADE, time - (leaving ? GATHER + GO : JUMP_TIME)));
  out.glow = leaving ? smoothstep(0, GATHER, time) ** 2 * (1 - go) : smoothstep(0.35, 0.9, come) * (1 - smoothstep(0, 0.6, time - JUMP_TIME));
  return true;
}

const IN = GATHER + GO + GONE; // s into a jump at which the ship shows at the other place
/** The same for a ship that nobody saw set out: `t` s after it begins to show at its place; before that nothing of it is there, and when it has come to rest it looks as it always does. */
export function jumpIn(time: number, out: Partial<JumpLook>) {
  if (time >= 0 && jumpLook(IN + time, out)) return out as JumpLook;
  return Object.assign(out, { leaving: false, ahead: 0, stretch: 1, seen: time < 0 ? 0 : 1, engines: 0, trail: 0, glow: 0 });
}

const pose = {}; // scratch
/** How far (x, z) is off the middle of the guns' arc once the ship has swung by q, in radians; > 0 where a larger q brings it nearer. */
export function offArc(ship: Bearing, angle: number, x: number, z: number) {
  const { x: sx, z: sz, yaw } = swungBy(ship, angle, pose);
  return angleDiff(Math.PI / 2 - yaw + (ship.turned ?? 0) - guns.arc.middle, Math.atan2(z - sz, x - sx));
}

/** The swing nearest to q from which the guns bear on (x, z). */
export function swingToBear(ship: Bearing, angle: number, x: number, z: number) {
  const reach = guns.arc.half - guns.margin;
  if (Math.abs(offArc(ship, angle, x, z)) <= guns.arc.half) return angle;
  for (let index = 0; index < 6; index++) { // almost linear in q
    const off = offArc(ship, angle, x, z);
    angle = clamp(angle + off - Math.sign(off) * reach, -swingRules.most, swingRules.most);
  }
  return angle;
}

/** One step of a swing {q, v} toward `goal`: gathers way, holds its rate, slows down in time. */
export function swingStep(swing: Swing, goal: number, dt: number) {
  const left = goal - swing.q, most = Math.min(swingRules.rate, Math.sqrt(2 * swingRules.accel * Math.abs(left)));
  swing.v += clamp(Math.sign(left) * most - swing.v, -swingRules.accel * dt * 1.5, swingRules.accel * dt * 1.5);
  if (Math.abs(left) < swingRules.accel * dt * dt * 2 && Math.abs(swing.v) < swingRules.accel * dt * 3) Object.assign(swing, { q: goal, v: 0 });
  else swing.q += swing.v * dt;
}

const local = {} as Vector; // scratch
/** The bearing and the angle down at which a gun on `mount` (ship space) looks at the world point `to`, written to out {yaw, down}. */
export function layGun(ship: Pose, mount: readonly number[], to: Vector, out: Partial<Aim>) {
  aboard(ship, mount, local);
  const dx = to.x - local.x, dy = to.y - local.y, dz = to.z - local.z;
  out.yaw = angleDiff(ship.yaw, Math.atan2(dx, dz)); // from +Z toward +X
  out.down = Math.atan2(-dy, Math.hypot(dx, dz));
  return out as Aim;
}

/** The world point of a muzzle, `length` from the mount and `side` beside its middle, of a gun laid {yaw, down}. */
export function muzzleOf(ship: Pose, [x, y, z]: readonly number[], length: number, side: number, { yaw, down }: Aim, out: Partial<Vector>) {
  const cosine = Math.cos(yaw), sine = Math.sin(yaw), far = length * Math.cos(down);
  return aboard(ship, [x + side * cosine + far * sine, y - length * Math.sin(down), z - side * sine + far * cosine], out);
}

/**
 * Where the ship is drawn {x, y, z, yaw}, written to out: `ahead` units along its keel and `up` from its place, or from where its drop bay is at
 * `berth` {x, y, z, yaw} while it is `over` that (core/flight/opening.ts).
 */
export function shipAt(ship: Pose, berth: { over: boolean; ahead: number; up: number } & Partial<Pose>, out: Partial<Pose>) {
  const at = berth.over ? berth as Pose : ship, [bx, by, bz] = berth.over ? SHIP.ports.bays[OPENING.berth.bay] : NOWHERE;
  const cosine = Math.cos(at.yaw), sine = Math.sin(at.yaw), along = berth.ahead - bx * SHIP.scale, aside = bz * SHIP.scale;
  out.x = at.x + along * cosine - aside * sine;
  out.y = at.y + berth.up - by * SHIP.scale;
  out.z = at.z - along * sine - aside * cosine;
  out.yaw = at.yaw;
  return out as Pose;
}

/** Seconds a thing of a kind (SHIP.falls) is on its way for a strike that lands `delay` s after its call. */
export const flightTime = (kind: FlightKind, delay = Infinity) => Math.min(SHIP.falls[kind].flight, delay);

/** Share of its way a thing has made that lands in `left` of its `flight` s; -1 while still aboard, and once it is down. */
export const progress = (kind: FlightKind, left: number, flight: number) => (left > 0 && left <= flight ? (1 - left / flight) ** SHIP.falls[kind].hurry : -1);

/** The point at share u of the way from a port to (x, y, z), written to out with the heading there (dx, dy, dz: not of unit length). bend: as in SHIP.falls, its own if left out. */
export function onWay(kind: FlightKind, from: Vector, x: number, y: number, z: number, progress: number, out: Partial<Motion>, bend = SHIP.falls[kind].bend) {
  // quadratic Bézier: its middle point lies on the straight line for bend 0, right above the target for 1 and right below the port for -1
  const along = 0.5 + bend / 2, down = 0.5 - bend / 2;
  const mx = lerp(from.x, x, along), my = lerp(from.y, y, down), mz = lerp(from.z, z, along);
  const startWeight = (1 - progress) * (1 - progress), middleWeight = 2 * progress * (1 - progress), endWeight = progress * progress;
  out.x = startWeight * from.x + middleWeight * mx + endWeight * x;
  out.y = startWeight * from.y + middleWeight * my + endWeight * y;
  out.z = startWeight * from.z + middleWeight * mz + endWeight * z;
  out.dx = lerp(mx - from.x, x - mx, progress);
  out.dy = lerp(my - from.y, y - my, progress);
  out.dz = lerp(mz - from.z, z - mz, progress);
  return out as Motion;
}

const { kick: KICK, dive: DIVE, homeSpeed: HOME_SPEED } = SHIP.hangar;

/** The way (hermite's) of a craft in T s from the hangar to a place it passes at the velocity (dx, dy, dz), written to out. */
export function fromHangar(ship: Hangar, { x, y, z, dx, dy, dz }: Motion, duration: number, out: Partial<Curve>) {
  const [door] = ship.ports.hangar, ox = Math.sin(ship.yaw), oz = Math.cos(ship.yaw); // over the ship's near flank
  return Object.assign(out, { x0: door.x, y0: door.y, z0: door.z, vx0: ox * KICK, vy0: -KICK * DIVE, vz0: oz * KICK, x1: x, y1: y, z1: z, vx1: dx, vy1: dy, vz1: dz, T: duration });
}

/** The way home from such a place into the hangar. */
export function toHangar(ship: Hangar, { x, y, z, dx, dy, dz }: Motion, duration: number, out: Partial<Curve>) {
  const [door] = ship.ports.hangar, ox = Math.sin(ship.yaw), oz = Math.cos(ship.yaw);
  return Object.assign(out, { x0: x, y0: y, z0: z, vx0: dx, vy0: dy, vz0: dz, x1: door.x, y1: door.y, z1: door.z, vx1: -ox * HOME_SPEED, vy1: 0, vz1: -oz * HOME_SPEED, T: duration });
}

/** How much higher a craft flies, `far` of its way off its place, whose way is raised by `rise` over the land around that (sim/landway.ts): most a quarter of the way off, nothing at both ends. */
export const raisedBy = (rise: number, far: number) => rise * Math.sin(Math.PI * Math.sqrt(far)) ** 2;

const { arrive: ARRIVE, leave: LEAVE } = STRIKE_RULES.wing;
const slot = {} as Motion, way = {} as Curve; // scratch: the end of an escort's way at the player, and the way

/**
 * Where a flying escort (sim/wing.ts) is, `ago` s back, written to out with its velocity (dx, dy, dz): on its way from the hangar to its slot, there, or on
 * its way home. False while it is aboard.
 */
export function escortAt(ship: JumpShip, craft: Escort, out: Motion, ago = 0) {
  const time = craft.t - ago, coming = craft.phase === 'arrive';
  if (coming && time < 0) return false;
  if (!coming && (craft.phase === 'hover' || time < 0)) {
    out.x = craft.x - craft.vx * ago; out.y = craft.z - craft.vz * ago; out.z = craft.y - craft.vy * ago;
    out.dx = craft.vx; out.dy = craft.vz; out.dz = craft.vy;
    return true;
  }
  Object.assign(slot, { x: craft.x, y: craft.z, z: craft.y, dx: craft.vx, dy: craft.vz, dz: craft.vy });
  const from = asOf(ship, craft.jumps);
  if (coming) fromHangar(from, slot, ARRIVE, way);
  else toHangar(from, slot, LEAVE, way);
  const progress = clamp(time / way.T, 0, 1);
  hermite(way, progress, out);
  out.y += raisedBy(craft.rise, coming ? 1 - progress : progress);
  return true;
}

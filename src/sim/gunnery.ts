import type { StrikeByKind } from '../config/index.ts';
import type { StrikeDef, GunShip, World } from './types.ts';
import type { Point, Arena } from '../core/math.ts';
// Bringing 등대 to bear: its guns, and the ship itself where something bars its way to a target (sim/places.ts): then it jumps to another of its places first. Its guns reach only the bearings of their arc (SHIP.guns.arc); for a place outside it the ship swings
// until they do, and the strike comes that much later for everyone: its beacon's timer, the HUD, the sounds and the pictures.
// The rest of the simulation needs nothing of the ship.
import { GAME, SHIP } from '../config/index.ts';
import { clamp } from '../core/math.ts';
import { turnedWith } from '../core/flight/fleet.ts';
import { JUMP_MOVES, JUMP_TIME, flightTime, hangOver, moveShip, offArc, shipOver, swingShip, swingStep, swingToBear } from '../core/flight/ship.ts';
import { bestPlace, isLeaping, leavesAt } from './places.ts';
import { brings, wayOf } from './reach.ts';
import { isPacked, isSalvo, opensAt, salvoSpan } from './salvo.ts';

const { guns: GUNS, swing: SWING, jump: JUMP } = SHIP, STEP = GAME.fixedDt;
const LONGEST = 30; // s a swing is looked ahead at most

/** Is it the ship's guns that fire this strike? */
type GunStrike = StrikeByKind['rail' | 'carpet' | 'barrage' | 'fire'];
export const byGuns = (def: StrikeDef): def is GunStrike => def.kind === 'rail' || (isSalvo(def) && !def.jet);

/** Seconds from the first impact of a strike of the guns until their first shot (< 0: before it), and until their last. */
const firstShot = (def: GunStrike) => (def.kind === 'rail' ? 0 : (isPacked(def) ? opensAt(def, 0) : 0) - SHIP.falls.shell.flight);
const lastShot = (def: GunStrike) => (def.kind === 'rail' ? (def.shots - 1) * def.gap : salvoSpan(def) - SHIP.falls.shell.flight);

/**
 * world.ship: the ship (core/flight/ship.ts) with goal: the swing it is on its way to; then: null or {at (time), goal}: the one after that;
 * orders: [{x, y, until (time of the last shot), down (when that is down), guns (or something let go)}], what it is sending down or about to; there: the time from which on
 * its hangar is open and its guns can fire, after its jump from the drop (core/flight/opening.ts) or to another place.
 * places: [where it can hang], its usual one first; place: the one it is at; jumps: how many it has made, past: where it was before the last; leap: the jump under way {at (time it begins), to (place), q (its swing there), fires (for a strike, not to bring something), begun, done} | null.
 * Events: shipLeaps {x, y, h, fires}: light gathers on it, there, shipComes {x, y, h}: it is at the other place.
 */
export const createGunShip = (arena: Arena, places: typeof SHIP.places = []): GunShip => {
  const ship = shipOver(arena);
  return {
    ...ship, goal: 0, then: null, orders: [], there: 0,
    places: [ship.home, ...places.map((angles) => hangOver(arena, { ...SHIP, ...angles }))], place: 0, jumps: 0,
    past: null, leap: null
  };
};

const bears = (ship: GunShip, angle: number, { x: worldX, y: worldY }: Point) => Math.abs(offArc(ship, angle, worldX, worldY)) <= GUNS.arc.half;
const free = (ship: GunShip, angle: number) => ship.orders.every((order) => !order.guns || !bears(ship, ship.goal, order) || bears(ship, angle, order));

/** Seconds until the guns bear on a place, if the ship swings from now, or from `start` s on, toward `goal`. */
function timeToBear(ship: GunShip, place: Point, goal: number, start: number) {
  const swing = { ...ship.swing };
  let time = 0;
  for (; time < start; time += STEP) swingStep(swing, ship.goal, STEP);
  for (; time < start + LONGEST && !bears(ship, swing.q, place); time += STEP) swingStep(swing, goal, STEP);
  return time;
}

/** Its way to `at` is barred, for a strike of `def` thrown along (dirX, dirY): it jumps to where it is free as soon as all it has sent on its way is down (any swing that needs is over by then), or stays if that takes too long. */
export function comeClear(world: World, def: StrikeDef, at: Point, dirX = 0, dirY = 1) {
  const { ship } = world;
  if (isLeaping(ship)) return;
  const { place } = bestPlace(world, def, at, dirX, dirY), start = leavesAt(world);
  if (place === ship.place) return;
  ship.leap = { at: start, to: place, q: 0, fires: !brings(def), begun: false, done: false };
  ship.there = start + JUMP_TIME;
}

/** Seconds that something which would set out from it in `after` s has to wait until it is there: it is not during a jump. */
export function untilThere({ ship, time }: World, after: number) {
  const out = time + after;
  return isLeaping(ship) && out < ship.leap.at ? 0 : Math.max(0, ship.there - out);
}

/** Seconds that a jump under way still keeps it from sending down what is due in `timer` s and `lead` s on its way. */
const kept = ({ ship, time }: World, timer: number, lead: number) => (ship.leap ? Math.max(0, ship.there - time - Math.max(0, timer - lead)) : 0);

/** Something else than the guns' comes from it for a strike of `def` at (x, y), due in `timer` s: by how many seconds it has to come later. */
export function orderDrop(world: World, def: World['arsenal'][string], worldX: number, worldY: number, timer: number) {
  const kind = wayOf(def);
  const wait = kept(world, timer, kind === 'beam' || kind === 'craft' ? 0 : flightTime(kind, timer));
  const last = timer + wait + (def.kind === 'lance' ? def.life : (def.guns?.length ?? def.pods ?? 0) * (def.podGap ?? 0));
  world.ship.orders.push({ x: worldX, y: worldY, until: world.time + last, down: world.time + last, guns: false });
  return wait;
}

/** The guns get the order for a strike of `def` at (x, y) whose first impact is due in `timer` s. Returns by how many seconds it has to come later. */
export function orderFire(world: World, def: GunStrike, worldX: number, worldY: number, timer: number) {
  const wait = bringToBear(world, def, worldX, worldY, timer), until = world.time + timer + wait + lastShot(def);
  world.ship.orders.push({ x: worldX, y: worldY, until, down: until + (def.kind === 'rail' ? 0 : SHIP.falls.shell.flight), guns: true });
  return wait;
}

function bringToBear(world: World, def: GunStrike, worldX: number, worldY: number, timer: number) {
  const { ship } = world, place = { x: worldX, y: worldY }, from = ship.then?.goal ?? ship.goal, goal = swingToBear(ship, from, worldX, worldY);
  const ready = Math.max(0, timer + firstShot(def) - GUNS.settle);
  if (isLeaping(ship)) { // it comes out of its jump with its guns on the place
    ship.leap.q = swingToBear({ home: ship.places[ship.leap.to] }, ship.leap.q, worldX, worldY);
    return kept(world, ready, 0);
  }
  let wait = 0;
  if (ship.then || !free(ship, goal)) { // the guns are busy at an angle that the ship has to keep
    const start = Math.max(ship.then?.at ?? 0, ...ship.orders.filter((order) => order.guns).map((order) => order.until)) - world.time, later = Math.max(0, timeToBear(ship, place, goal, start) - ready);
    if (later <= SWING.patience) {
      ship.then = { at: world.time + start, goal };
      wait = later;
    }
  } else {
    wait = clamp(timeToBear(ship, place, goal, 0) - ready, 0, SWING.patience);
    ship.goal = goal;
  }
  return wait;
}

/** The guns are wanted at (x, y) soon: the ship may already begin to swing, unless they are firing. */
export function expectFire({ ship }: World, def: StrikeDef, worldX: number, worldY: number) {
  if (!ship.orders.some((order) => order.guns) && !ship.then && !isLeaping(ship) && byGuns(def)) ship.goal = swingToBear(ship, ship.goal, worldX, worldY);
}

/** One step of its jump. */
function leap({ ship, time, events }: World, jump: NonNullable<GunShip['leap']>) {
  const elapsed = time - jump.at;
  if (elapsed >= 0 && !jump.begun) {
    jump.begun = true;
    events.emit('shipLeaps', { x: ship.x, y: ship.z, h: ship.y, fires: jump.fires });
  }
  if (elapsed >= JUMP_MOVES && !jump.done) {
    jump.done = true;
    moveShip(ship, jump.to, jump.q);
    ship.goal = jump.q;
    events.emit('shipComes', { x: ship.x, y: ship.z, h: ship.y });
  }
  if (elapsed > JUMP_TIME + JUMP.settle) ship.leap = null;
}

export function updateGunnery(world: World, dt: number) {
  const { ship, time, fleet } = world, turned = fleet?.call ? turnedWith(ship.home, fleet.call.t) : 0;
  ship.orders = ship.orders.filter((order) => order.down > time);
  if (ship.leap) leap(world, ship.leap);
  if (ship.then && ship.then.at <= time) Object.assign(ship, { goal: ship.then.goal, then: null });
  if (ship.swing.q === ship.goal && !ship.swing.v && turned === ship.turned) return;
  ship.turned = turned;
  swingStep(ship.swing, ship.goal, dt);
  swingShip(ship, ship.swing.q);
}

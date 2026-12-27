// Bringing the guns of 등대 to bear. They reach only the bearings of their arc (SHIP.guns.arc); for a place outside it the ship swings
// until they do, and the strike comes that much later for everyone: its beacon's timer, the HUD, the sounds and the pictures.
// The rest of the simulation needs nothing of the ship.
import { GAME, SHIP } from '../config/index.js';
import { clamp } from '../core/math.js';
import { offArc, shipOver, swingShip, swingStep, swingToBear } from '../core/ship.js';
import { opensAt, salvoCount, salvoSpan } from './salvo.js';

const { guns: G, swing: S } = SHIP, STEP = GAME.fixedDt;
const LONGEST = 30; // s a swing is looked ahead at most

/** Is it the ship's guns that fire this strike? */
export const byGuns = (def) => def.kind === 'rail' || (salvoCount(def) > 0 && !def.jet);

/** Seconds from the first impact of a strike of the guns until their first shot (< 0: before it), and until their last. */
const firstShot = (def) => (def.kind === 'rail' ? 0 : (def.split ? opensAt(def, 0) : 0) - SHIP.falls.shell.flight);
const lastShot = (def) => (def.kind === 'rail' ? (def.shots - 1) * def.gap : salvoSpan(def) - SHIP.falls.shell.flight);

/**
 * world.ship: the ship (core/ship.js) with goal: the swing it is on its way to; then: null or {at (time), goal}: the one after that;
 * orders: [{x, y, until (time of the last shot)}], what its guns are firing at or about to; there: the time from which on its hangar is open,
 * after its jump from the drop (core/opening.js).
 */
export const createGunShip = (arena) => ({ ...shipOver(arena), goal: 0, then: null, orders: [], there: 0 });

const bears = (ship, q, { x, y }) => Math.abs(offArc(ship, q, x, y)) <= G.arc.half;
const free = (ship, q) => ship.orders.every((o) => !bears(ship, ship.goal, o) || bears(ship, q, o));

/** Seconds until the guns bear on a place, if the ship swings from now, or from `start` s on, toward `goal`. */
function timeToBear(ship, place, goal, start) {
  const swing = { ...ship.swing };
  let t = 0;
  for (; t < start; t += STEP) swingStep(swing, ship.goal, STEP);
  for (; t < start + LONGEST && !bears(ship, swing.q, place); t += STEP) swingStep(swing, goal, STEP);
  return t;
}

/** The guns get the order for a strike of `def` at (x, y) whose first impact is due in `timer` s. Returns by how many seconds it has to come later. */
export function orderFire(world, def, x, y, timer) {
  const { ship } = world, place = { x, y }, from = ship.then?.goal ?? ship.goal, goal = swingToBear(ship, from, x, y);
  const ready = Math.max(0, timer + firstShot(def) - G.settle);
  let wait = 0;
  if (ship.then || !free(ship, goal)) { // the guns are busy at an angle that the ship has to keep
    const start = Math.max(ship.then?.at ?? 0, ...ship.orders.map((o) => o.until)) - world.time, later = Math.max(0, timeToBear(ship, place, goal, start) - ready);
    if (later <= S.patience) {
      ship.then = { at: world.time + start, goal };
      wait = later;
    }
  } else {
    wait = clamp(timeToBear(ship, place, goal, 0) - ready, 0, S.patience);
    ship.goal = goal;
  }
  ship.orders.push({ x, y, until: world.time + timer + wait + lastShot(def) });
  return wait;
}

/** The guns are wanted at (x, y) soon: the ship may already begin to swing, unless they are firing. */
export function expectFire({ ship }, def, x, y) {
  if (!ship.orders.length && !ship.then && byGuns(def)) ship.goal = swingToBear(ship, ship.goal, x, y);
}

export function updateGunnery({ ship, time }, dt) {
  ship.orders = ship.orders.filter((o) => o.until > time);
  if (ship.then && ship.then.at <= time) Object.assign(ship, { goal: ship.then.goal, then: null });
  if (ship.swing.q === ship.goal && !ship.swing.v) return;
  swingStep(ship.swing, ship.goal, dt);
  swingShip(ship, ship.swing.q);
}

// Machines on fire: a burst of flame sets everything it can get at alight, what burns keeps losing hull wherever it runs, and in a crowd
// the fire leaps on to whoever stands beside it.
import { ENEMIES, WEAPON_RULES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { armorOf, penetration } from './armor.js';
import { damageEnemy, engage } from './damage.js';

const { burnTick: TICK, body: BODY, reach: REACH, leap: LEAP } = WEAPON_RULES;

/** Whether flames `radius` wide at (x, y) get at e. */
const within = (e, x, y, radius) => dist2(e.x, e.y, x, y) <= (radius + ENEMIES[e.type].radius * BODY) ** 2;

/** Set e alight. fire: {burn (a gun's, WEAPONS), mult (of its damage), owner}, shared by all it lights; leaps: how often it still leaps on. */
function light(e, fire, leaps) {
  const dps = fire.burn.dps * fire.mult * penetration(fire.burn.ap, armorOf(e, ENEMIES[e.type].armor));
  if (!dps) return false;
  if (!(e.burn > 0 && e.burnLeaps > 0)) e.burnNext = LEAP.after; // under steady fire it still leaps in time
  e.burn = fire.burn.time;
  e.burnDps = dps;
  e.burnBy = fire;
  e.burnLeaps = leaps;
  return true;
}

/** Set the machines within burn.radius of (x, y) alight. */
export function ignite(world, x, y, burn, mult, owner) {
  const fire = { burn, mult, owner };
  world.forEnemiesNear(x, y, burn.radius + REACH, (e) => {
    if (e.dead || !within(e, x, y, burn.radius)) return;
    engage(world, e, owner);
    light(e, fire, LEAP.times);
  });
  world.events.emit('ignite', { x, y, r: burn.radius });
}

// the machine whose fire leaps on (one at a time, no closure for each) and how many it may still light
let from = null, left = 0;
const catchFire = (e) => {
  if (left <= 0 || e.dead || e.burn > 0 || !within(e, from.x, from.y, LEAP.radius)) return;
  if (light(e, from.burnBy, from.burnLeaps - 1)) left--;
};

/** The fire of e gets at those beside it that do not burn yet, once. */
function leapOn(world, e) {
  from = e;
  left = LEAP.most;
  world.forEnemiesNear(e.x, e.y, LEAP.radius + REACH, catchFire);
  e.burnLeaps = 0;
}

/** One step of a burning machine. */
export function smoulder(world, e, dt) {
  if (e.burnLeaps > 0 && (e.burnNext -= dt) <= 0) leapOn(world, e);
  if ((e.burnT += dt) >= TICK) {
    e.burnT -= TICK;
    const { flash } = e;
    damageEnemy(world, e, e.burnDps * TICK, 0, 0, 0, e.burnBy.owner);
    e.flash = flash; // the flames show it; no white flash with every bite
  }
  e.burn = Math.max(0, e.burn - dt); // last, so that the last bite still comes from a burning machine
}

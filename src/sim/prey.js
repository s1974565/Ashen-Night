// What a strike that aims for itself goes for (`seek` in STRIKES: the rail gun, the lance): the machine with the most hull near its beacon, or a shield, but only what a beam from where the ship hangs gets at.
import { ENEMIES, EXPLOSION, STRIKE_RULES } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { barredTo } from './reach.js';
import { shieldMark } from './shields.js';

/** Calls fn(e) for each living enemy whose body overlaps the circle. */
export function forEnemiesIn(world, x, y, r, fn) {
  world.forEnemiesNear(x, y, r + STRIKE_RULES.fieldReach, (e) => {
    if (e.dead) return;
    const rr = r + ENEMIES[e.type].radius * EXPLOSION.body;
    if (dist2(e.x, e.y, x, y) <= rr * rr) fn(e);
  });
}

/** Out of reach of a beam from there: under a base's shield or behind the roof, or behind the screen of its furnaces. */
export const covered = (world, e, from) => e.screened || e.sheltered || (from !== null && barredTo(world, e.x, e.y, from));

/** The same prey, unless it has fallen or a beam from there does not get at it any more. */
export const stillPrey = (world, prey, from) => (prey && !prey.dead && !barredTo(world, prey.x, prey.y, from) ? prey : null);

/** The giant with the most hull within the `seek` of `def` around (x, y) that nothing covers, or any machine of the kinds with `least` hp or more, or a shield that has more; one that furnaces still feed only where there is nothing else. from: where the ship is by then; null: whatever the roof bars. Null: none. */
export function preyOf(world, { x, y }, def, from) {
  let best = null;
  const giant = (e) => !!ENEMIES[e.type].strides, isBetter = (e) => !best || giant(e) > giant(best) || (giant(e) === giant(best) && e.hp > best.hp);
  forEnemiesIn(world, x, y, def.seek, (e) => { if (isBetter(e) && !(ENEMIES[e.type].hp < def.least) && !covered(world, e, from)) best = e; });
  if (best && giant(best)) return best;
  const shield = shieldMark(world, x, y, def.seek, { asleep: true, lit: !best, open: (sx, sy) => from === null || !barredTo(world, sx, sy, from) });
  return shield?.hp > (best?.hp ?? 0) ? shield : best;
}

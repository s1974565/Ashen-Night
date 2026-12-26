// Machines on fire: a burst of flame sets everything it can get at alight, and what burns keeps losing hull wherever it runs.
import { ENEMIES, WEAPON_RULES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { armorOf, penetration } from './armor.js';
import { damageEnemy } from './damage.js';

const TICK = WEAPON_RULES.burnTick;

/** Set the machines within burn.radius of (x, y) alight. burn: a gun's (WEAPONS), mult: of its damage. */
export function ignite(world, x, y, burn, mult, owner) {
  world.forEnemiesNear(x, y, burn.radius + WEAPON_RULES.reach, (e) => {
    const { radius, armor } = ENEMIES[e.type];
    if (e.dead || dist2(e.x, e.y, x, y) > (burn.radius + radius * WEAPON_RULES.body) ** 2) return;
    const dps = burn.dps * mult * penetration(burn.ap, armorOf(e, armor));
    if (!dps) return;
    e.burn = burn.time;
    e.burnDps = dps;
    e.burnBy = owner;
  });
  world.events.emit('ignite', { x, y, r: burn.radius });
}

/** One step of a burning machine. */
export function smoulder(world, e, dt) {
  e.burn = Math.max(0, e.burn - dt);
  e.burnT += dt;
  if (e.burnT < TICK) return;
  e.burnT -= TICK;
  const { flash } = e;
  damageEnemy(world, e, e.burnDps * TICK, 0, 0, 0, e.burnBy);
  e.flash = flash; // the flames show it; no white flash with every bite
}

// What a supply station does to whoever of the player's side stands in it: the player, an ally, a turret (STRIKE_RULES.station). It repairs, and for as long as `overcharge` (s, on each of them) lasts their
// weapons hit harder and are loaded faster. Everything that fires asks here for its share.
import { STRIKE_RULES } from '../config/index.js';

const S = STRIKE_RULES.station;

const charged = (one) => one.overcharge > 0;
/** × the damage of its weapons. */
export const boostOf = (one) => (charged(one) ? S.boost : 1);
/** × how fast its magazine, its rockets or its next shell are loaded. */
export const loadOf = (one) => (charged(one) ? S.load : 1);
/** × the rate of fire of a weapon that is never loaded. */
export const paceOf = (one) => (charged(one) ? S.pace : 1);

/** One step in a station. whose: 'own', the player's, or 'other'. */
export function serve(one, whose, dt) {
  one.overcharge = S.afterglow[whose];
  if (one.hp < one.maxHp) one.hp = Math.min(one.maxHp, one.hp + one.maxHp * S.repair[whose] * dt);
}

/** One step anywhere: what is left of it runs out. */
export function fade(one, dt) {
  if (one.overcharge > 0) one.overcharge = Math.max(0, one.overcharge - dt);
}

import type { Player, Ally, Sentry } from './types.ts';
// What a supply station does to whoever of the player's side stands in it: the player, an ally, a turret (STRIKE_RULES.station). It repairs, and for as long as `overcharge` (s, on each of them) lasts their
// weapons hit harder and are loaded faster. Everything that fires asks here for its share.
import { STRIKE_RULES } from '../config/index.ts';

const STATION = STRIKE_RULES.station;

const charged = (one: Player | Sentry | Ally) => one.overcharge > 0;
/** × the damage of its weapons. */
export const boostOf = (one: Player | Sentry | Ally) => (charged(one) ? STATION.boost : 1);
/** × how fast its magazine, its rockets or its next shell are loaded. */
export const loadOf = (one: Player | Sentry | Ally) => (charged(one) ? STATION.load : 1);
/** × the rate of fire of a weapon that is never loaded. */
export const paceOf = (one: Player | Sentry | Ally) => (charged(one) ? STATION.pace : 1);

/** One step in a station. whose: 'own', the player's, or 'other'. */
export function serve(one: Player | Sentry | Ally, whose: string, dt: number) {
  one.overcharge = STATION.afterglow[whose as keyof typeof STATION.afterglow];
  if (one.hp < one.maxHp) one.hp = Math.min(one.maxHp, one.hp + one.maxHp * STATION.repair[whose as keyof typeof STATION.repair] * dt);
}

/** One step anywhere: what is left of it runs out. */
export function fade(one: Player | Sentry | Ally, dt: number) {
  if (one.overcharge > 0) one.overcharge = Math.max(0, one.overcharge - dt);
}

import type { Tuning } from '../records.ts';
// What the battlefield itself does: the far flashes of a storm and the names of places.

/**
 * A storm flashes far behind its clouds and nothing strikes the field (core/world/farflash.ts): once in every `every` s, up to `jitter` s late, so that two are never nearer than half a minute.
 * rise: how high over the horizon, share of up in its direction; strength: 0..1.
 */
export const FAR_FLASH = { every: 45, jitter: 15, rise: [0.1, 0.35], strength: [0.35, 0.65] } satisfies Tuning;

/** Zones (map.zones): how it is told that the player walks into one ('zoneEnter'). */
export const ZONE_RULES = {
  check: 0.25, // s between zone checks
  repeat: 25, // s before the same zone is announced again
};

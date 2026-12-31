import type { Catalog, Tuning } from '../records.ts';
// Side objectives: optional jobs on the map with a reward (sim/director/sides.ts).
import { T, worded } from '../../text/index.ts';
import { POSITIONS } from './positions.ts';

const position = () => ({ r: 170, limit: 0, near: 'position', score: 150, reward: { kind: 'position' } });
const switches = Object.fromEntries(Object.keys(POSITIONS.places).map(kind => [kind, position()])) as
  Record<keyof typeof POSITIONS.places, ReturnType<typeof position>>;

/**
 * Side objectives (world.sides): optional jobs on the map with a reward. `progress` fills while the player stands inside r,
 * whoever else is in there; `limit` s to finish (0: none). `near`:
 * 'building' puts it at a house or block (r grows by the footprint), 'position' at the switch of the old position of that name (POSITIONS). `guard`: machines already at the site. `score`: free-play points.
 * reward.kind: squad (stopped machines wake and join, `force` of them; for those the field has no room for a mech goes into reserve), position (what stands there wakes), strike (a free
 * salvo on the swarm nearby, cooldowns cut), salvage, reinforce. `some`, `none`: its name when only part of it could be given.
 */
const sidesConfig = worded({
  ...switches,
  survivors: {
    r: 80, limit: 150, near: 'building', guard: { mite: 8, leaper: 1 }, score: 150,
    reward: { kind: 'squad', force: { trooper: 12, launcher: 2 }, ring: 64 },
  },
  beacon: {
    r: 80, limit: 180, guard: { mite: 6, beetle: 1 }, score: 120,
    reward: { kind: 'strike', strike: 'barrage', cut: 0.35 },
  },
  cache: {
    r: 70, limit: 200, guard: { mite: 5 }, score: 100,
    reward: { kind: 'salvage', amount: 40 },
  },
}, () => T.sides);
export const SIDES = sidesConfig as Catalog<typeof sidesConfig>;

/** Where side objectives go and how they resolve (sim/director/sides.ts). */
export const SIDE_RULES = {
  hold: 4, // seconds inside the circle, retaining progress on leaving
  dist: [550, 1300], // from the player when the job comes up
  edge: 180, // kept this far inside the arena
  clear: 45, // free radius around an open-ground site (an enemy site uses its body radius)
  guardRing: [110, 220],
  buildings: ['house', 'shop', 'church', 'barn', 'apartment', 'building', 'warehouse'],
  strikeReach: 800, // a free strike falls on the machine nearest the site within this
  strikeMargin: 60, // and its outermost blast stays this far from the player
  linger: 4, // s a finished or failed job stays in world.sides (HUD fade)
} satisfies Tuning;

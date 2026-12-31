import { canyonAt } from './canyon.ts';
import type { Catalog, Tuning } from '../records.ts';
// The nests of the canyon, in three grades: `nest` lies open; `greatnest` wears scutes all around that have to come off before anything can hurt it on that side
// (ENEMIES[type].scutes, sim/combat/scutes.ts); `mothernest` is far larger, with thicker scutes, a shield over it and a carpet of growth around it.
// Rules: sim/director/nests.ts. What is dug in around each: GARRISON. Their bodies: ENEMIES.
const nestsConfig = {
  /** Ground clearance, growth [radius, intensity] and spare mechs awarded for the objective. */
  nest: { clear: 180, growth: [640, 0.46] },
  greatnest: { clear: 250, growth: [1200, 0.7], reserve: 1 },
  mothernest: {
    clear: 640, growth: [1700, 0.85],
    /** Over it as long as its `glands` feed it: it wears under every fire, and with each of them that dies it loses its share at once. */
    shield: { r: 470, h: 560, hp: 40000 },
    /** The carpet: radius, its uneven rim (share of it, by lobes around it). */
    creep: { r: 940, lobes: [[3, 0.1], [5, 0.07], [11, 0.03]] },
  },
} satisfies Tuning;
export const NESTS = nestsConfig as Catalog<typeof nestsConfig>;

/**
 * Initial escort in the ash (mission.landing, sim/director/nests.ts). A squad and two guns with limited ammunition land
 * `after` seconds into the fight. Offsets are [beside, ahead] of the player, facing north.
 */
export const LANDING = {
  after: 0.8,
  squad: { force: { trooper: 10, launcher: 4, walker: 2 }, pods: 4 },
  guns: [[-125, 120], [125, 120]],
};

/** Where the swarm comes from: the `most` nearest rooms of the canyon whose rim is farther than `clear` from the player, looked up every so many s. */
export const NEST_HEADS = { every: 3, clear: 420, most: 3 };

/** How near (units from its middle) the player comes before the radio speaks of it. */
export const NEST_TOLD = { greatnest: 820, mothernest: 1750 };

/**
 * The colossi of the canyon come one at a time, up to `all` at normal swarm. The first walks along the top of the canyon, a shape in the ash over the walls, from the highest place within `top` of the first of `way` (shares of the arena) to that near the second, and climbs down to the third where the rock is least steep
 * (nav/gentle.ts); it turns toward the player there, once they come within `wakes`, or when they hit it. seen: s until the radio speaks of it.
 * Each time one falls the next comes `after` seconds later, from the approach farthest from the player.
 */
export const PROWLER = {
  enemy: 'colossus', all: 3, at: 40, after: 30,
  way: [canyonAt(1450, 2450), canyonAt(1550, 3100), canyonAt(1900, 4000)], top: 260, pace: 1.1, wakes: 760, seen: 14, from: [canyonAt(1750, 2000), canyonAt(3250, 2000)],
};

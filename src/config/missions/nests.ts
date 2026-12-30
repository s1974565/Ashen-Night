import type { Catalog, Tuning } from '../records.ts';
// The nests of the canyon, in three grades: `nest` lies open; `greatnest` wears scutes all around that have to come off before anything can hurt it on that side
// (ENEMIES[type].scutes, sim/combat/scutes.ts); `mothernest` is far larger, with thicker scutes, a shield over it and a carpet of growth around it.
// Rules: sim/director/nests.ts. What is dug in around each: GARRISON. Their bodies: ENEMIES.
const nestsConfig = {
  /** By grade: clear: ground kept free around it; growth: [radius, how much more grows there]; breed: how slowly it hatches (× its spawnEvery); reserve: mechs the ship can spare once it has fallen. */
  nest: { clear: 180, growth: [640, 0.46], breed: 2.4 },
  greatnest: { clear: 250, growth: [1200, 0.7], breed: 2.2, reserve: 1 },
  mothernest: {
    clear: 640, growth: [1700, 0.85], breed: 1.7,
    /** Over it as long as its `glands` feed it: it wears under every fire, and with each of them that dies it loses its share at once. */
    shield: { r: 470, h: 560, hp: 40000 },
    /** The carpet: radius, its uneven rim (share of it, by lobes around it). */
    creep: { r: 940, lobes: [[3, 0.1], [5, 0.07], [11, 0.03]] },
  },
} satisfies Tuning;
export const NESTS = nestsConfig as Catalog<typeof nestsConfig>;

/**
 * What the ship sends down with the player, nobody knowing what is in the ash (mission.landing, sim/director/nests.ts): `after` s from the start of the fight a squad as the strike brings it, and guns of the strike's
 * that never run dry and last as long as they stand, [beside, ahead] of the player, with their front to the north, where the swarm comes from. No supply station: that is for the player to take along.
 */
export const LANDING = { after: 0.8, guns: [[-125, 120], [125, 120]] };

/** Where the swarm comes from: the `most` nearest rooms of the canyon whose rim is farther than `clear` from the player, looked up every so many s. */
export const NEST_HEADS = { every: 3, clear: 420, most: 3 };

/** How near (units from its middle) the player comes before the radio speaks of it. */
export const NEST_TOLD = { greatnest: 820, mothernest: 1750 };

/**
 * The colossi of the canyon, `all` of them in the night and never more than `most` at once. The first walks along the top of the canyon, a shape in the ash over the walls, from the highest place within `top` of the first of `way` (shares of the arena) to that near the second, and climbs down to the third where the rock is least steep
 * (nav/gentle.ts); it turns toward the player there, once they come within `wakes`, or when they hit it. seen: s until the radio speaks of it. `after` s after one has fallen as many come together as there is room for, over the rock at the places `from`, the one farthest from the player first.
 */
export const PROWLER = {
  enemy: 'colossus', all: 3, most: 2, after: 60, at: 40, way: [[0.29, 0.29], [0.31, 0.42], [0.38, 0.6]], top: 260, pace: 1.1, wakes: 760, seen: 14, from: [[0.35, 0.2], [0.65, 0.2]],
};

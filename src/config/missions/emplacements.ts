import type { Tuning } from '../records.ts';
// The guns people set up around the places they live in (sim/worldgen/emplacements.ts puts them on the map, sim/director.ts
// mans them for the night). They buy time and no more: a gun drops a few mites a second, where a turret from orbit (STRIKES.sentry)
// drops a score. They never run dry, but a broken one stays down until morning.
import { T, worded } from '../../text/index.ts';
import { DEFENCE, FRONT } from './defence.ts';

/** radius: how near a machine has to come to hit it. */
const GUN = { gun: 'light', rate: 10, damage: 8, pierce: 0, ap: 2, range: 520, hp: 1000, radius: 38 };

export const EMPLACEMENTS = worded({
  gun: GUN,
  /** Those along the edge of the walls of a fortress: on places that stand out from it: they fire at what is still some way off and leave alone what they would have to look down on (STRIKE_RULES.sentry.turret.tilt), `arc` rad to either side of their front. plates: as those of DEFENCE.turrets. */
  turret: { gun: 'turret', rate: 2.5, damage: 10, pierce: 0, ap: 3, range: 1500, spread: 0.02, arc: FRONT, hp: 1000, radius: 26, plates: { n: 4, over: 3.2, share: 0.5 } },
  /** Guns per settlement; `small`: in the hamlets and camps between the places a night is about. */
  count: {
    main: { village: 4, farmstead: 2, town: 5, city: 6, industrial: 4, outpost: 3, mining: 3 },
    small: { village: 2, farmstead: 1, industrial: 2, outpost: 2, mining: 1 },
  },
  ring: [0.8, 1.7], metroR: 0.24, // how far out they stand, share of the settlement's radius; of a city without an edge: this share of the arena
  sector: 0.8, tries: 90, // every gun looks for its place in its own part of the circle (share of it), the best of so many tries
  site: 50, apart: 220, edge: 130, fromCache: 90, slope: 14, // clear ground around it, distances kept, most its ground may rise across `site`
  view: { rays: [-0.9, -0.45, 0, 0.45, 0.9], step: 60, reach: 420, over: 22 }, // what it overlooks (rad off its front); it fires over what is lower than `over`
  /** What is piled up before it (worldgen/hasty.ts), low enough to fire over: `at` from its middle, `over` rad around its front, farther out than the swarm's teeth reach a gun, so they have to get through first. */
  barricade: { at: 66, over: 3.7, pieces: [['wall', 4, 'barricade', { hh: [6, 8], h: [14, 17] }], ['sandbag', 1], ['wall', 1, 'junk', { hh: [7, 9], h: [13, 17] }]] },
} satisfies Tuning, () => ({ gun: T.townGun, turret: T.turret }));

/**
 * What people throw up around the building of the night (mission.defendTarget): a ring of whatever is at hand (HASTY), guns behind it
 * (sim/worldgen/hasty.ts) and the care they take of it (sim/director/objectives.ts).
 */
export const STRONGPOINT = worded({
  // a ring `r` from the middle with so many openings, each `gap` wide (a mech and the flow field need 110)
  ring: { r: 160, openings: 3, gap: 124 },
  gun: GUN,
  guns: { r: 112, turns: [-0.42, 0.42] }, // behind every stretch of the ring: how far from the middle, rad off the middle of the stretch
  care: { guard: 0.012, warnAt: DEFENCE.warnAt }, // as for a gate (DEFENCE), sim/director/care.ts
}, () => ({ gun: T.townGun }));

/** The stand of a gun behind a barricade it could not fire over from the ground (sim/worldgen/gunstand.ts); how high it is depends on what is in front (WORKS.stand, STATION.line.stand, RINGS.stand). half: half its width. */
export const STAND = { half: 17 };

/** The two more a town sets up where the player starts, on nights the story has it do so. */
export const TOWN_SENTRY = worded({ ...GUN, place: 'start', offsets: [[-160, 120], [160, 120]] } satisfies Tuning, () => T.townGun);

// The guns people set up around the places they live in (sim/worldgen/emplacements.js puts them on the map, sim/director/emplacements.js
// mans them for the night). They buy time and no more: a gun drops a few mites a second, where a turret from orbit (STRIKES.sentry)
// drops a score. They never run dry, but a broken one stays down until morning.
import { T, worded } from '../text/index.js';
import { DEFENCE } from './defence.js';

/** radius: how near a machine has to come to hit it, over the sandbags. */
const GUN = { gun: 'light', rate: 10, damage: 8, pierce: 0, ap: 2, range: 520, hp: 1500, radius: 38 };

export const EMPLACEMENTS = worded({
  gun: GUN,
  /** Guns per settlement; `small`: in the hamlets and camps between the places a night is about. */
  count: {
    main: { village: 4, farmstead: 2, town: 5, city: 6, industrial: 4, outpost: 3, mining: 3 },
    small: { village: 2, farmstead: 1, industrial: 2, outpost: 2, mining: 1 },
  },
  ring: [0.8, 1.7], metroR: 0.24, // how far out they stand, share of the settlement's radius; of a city without an edge: this share of the arena
  sector: 0.8, tries: 90, // every gun looks for its place in its own part of the circle (share of it), the best of so many tries
  site: 50, apart: 220, edge: 130, fromCache: 90, slope: 14, // clear ground around it, distances kept, most its ground may rise across `site`
  view: { rays: [-0.9, -0.45, 0, 0.45, 0.9], step: 60, reach: 420, over: 22 }, // what it overlooks (rad off its front); it fires over what is lower than `over`
  bags: { at: 34, turns: [-1.35, 0, 1.35], hw: 24, hh: 7, height: 12 }, // sandbags around its front
}, () => ({ gun: T.townGun }));

/**
 * What people throw up around the building of the night (mission.defendTarget): a ring of barricades, guns behind it
 * (sim/worldgen/strongpoint.js) and the care they take of it (sim/director/objectives.js).
 */
export const STRONGPOINT = worded({
  // a ring `r` from the middle with so many openings, each `gap` wide (a mech and the flow field need 110); hw: about half a barricade's length
  ring: { r: 160, openings: 3, gap: 116, hw: 27, hh: 8, height: 16, style: 'barricade' },
  gun: { ...GUN, hp: 2400 },
  guns: { r: 112, turns: [-0.42, 0.42] }, // behind every stretch of the ring: how far from the middle, rad off the middle of the stretch
  care: { guard: 0.012, repair: DEFENCE.repair, warnAt: DEFENCE.warnAt }, // as for a gate (DEFENCE), sim/director/care.js
}, () => ({ gun: T.townGun }));

/** The two more a town sets up where the player starts, on nights the story has it do so. */
export const TOWN_SENTRY = worded({ ...GUN, offsets: [[-160, 120], [160, 120]] }, () => ({ ...T.townGun, place: T.town }));

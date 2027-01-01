import type { Tuning } from './records.ts';

/** Shared by the mech, fixed emplacements and orbital gatling pods. */
export const GATLING_AP = 2;

export const LIGHT_MG = { gun: 'light' as const, rate: 10, damage: 8, pierce: 0, ap: 2, range: 1000 };

export const GATLING = {
  gun: 'gun' as const, rate: 36, damage: 18, pierce: 0, ap: GATLING_AP,
  range: 1000, speed: 4000, spread: 0.02,
};

export const GATLING_TURRET = { ...GATLING, radius: 26, hp: 1500 };

export const ROCKET_TURRET = {
  gun: 'rocket' as const, hp: 1500, rate: 1.4, damage: 200, splash: 80, ap: 5,
  rocketSpeed: 2400, range: 2000, prefers: 3, plain: true, source: 'turretRocket',
};

/** Angles in radians. Plates leave a gap for the barrels. The arc extends to either side of the front. */
export const PLATE_GAP = 0.7;
export const FRONT = Math.PI / 2;

export const WALL_CANNON = {
  gun: 'turret' as const, rate: 2.5, damage: 10, pierce: 0, ap: 3, range: 2000, spread: 0.02,
  arc: FRONT, hp: 1000, radius: 26, plates: { n: 4, over: 3.2, share: 0.5 },
} satisfies Tuning;

/**
 * The two barrels alternate. Hull damage slows reloading.
 * Direct and blast hits have separate penetration. Keep the muzzle offsets in sync
 * with VISUALS.sentries.siege so the shell starts at the visible barrel.
 */
export const SIEGE_GUN = {
  gun: 'siege' as const, hp: 10000, every: 6, worn: { below: 0.5, every: 8 },
  damage: 1000, ap: 8, blast: 600, apBlast: 5, splash: 300, knock: 500,
  reach: [400, 9000], arc: FRONT, clear: [520, 200], speed: 3000, gravity: 300,
  muzzle: { up: 81, ahead: 145.8, beside: 14.04 }, spread: 0.02,
  heavy: 5, favours: { crowd: 6, far: [500, 1700], near: 0.3 },
  rest: 1, last: 1.6, lay: 0.6, turn: 0.5, pitch: [-0.58, 0.6], radius: 82,
  plates: { n: 8, over: 2 * Math.PI - PLATE_GAP, share: 0.5 },
} satisfies Tuning;

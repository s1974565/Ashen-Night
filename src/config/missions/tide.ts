import * as pigment from '../../theme/effects.ts';
import type { Tuning } from '../records.ts';
// The tide (sim/tide.ts): a swarm that comes from the horizon. Out there every body is only a place on its way toward the town; at the door it becomes a machine like
// any other. Angles are rad off north as seen from the middle of the town (map.plateau), distances from there too.

export const TIDE = {
  room: 40000, // bodies out there at once
  every: 0.25, // s between two lots that set off
  /** What walks in it; each is seen from afar as a plain body of its own size (render/tide.ts). */
  types: ['mite', 'leaper', 'bomber', 'flyer', 'beetle', 'spitter', 'charger', 'brood', 'reaver'],
  /**
   * They set off `far` out, up to `spread` farther, and walk straight for a point `aim` from the middle at `squeeze` of their angle, at the pace of a pack
   * (ENEMY_AI.march). door: nearer than this they are machines, and also within `near` of the player.
   */
  far: 9600, spread: 400, aim: 1500, squeeze: 0.75, door: 4400, near: 1800,
  /** The field takes only so many machines (ENEMY_AI.maxAlive): with less room than `ease` left the whole tide walks slower: at a share between `full` of its pace, the first as soon as `ahead` of them (below) are on before the others, the second when nobody is. settle: how fast that changes (1/s). */
  ease: 160, settle: 2.5, full: [0.06, 0.5], ahead: 1500,
  /**
   * So that nobody is seen to wait along a line then, those in front break away from the mass and run on at full pace, each from somewhere in `from` (distance from the middle) on, packs of them sooner than others,
   * until they are, each at a place of their own, within `to` of the middle or within `off` of the player; over the last `slow` units they slow down, and become machines there, the first of them as soon as somebody falls.
   */
  run: { from: [4700, 6000], to: [3500, 4300], off: [1700, 2700], slow: 500 },
  clumps: { across: 7, along: 0.35, least: 0.3 }, // noise along the arc and in time that leaves gaps between the packs; least: share that comes where it is thinnest
  looks: 6, // at how many bodies the wall's guns and the ark look for the thickest place
  /**
   * Bosses walk in over the plain, the vanguard (`van`) first and a good way behind it the `herd`, seen on the skyline all the while; those of the great assault of the last night (`assault`) set off as far away and stride out: `r` [nearest, farthest] out they show, each at a
   * `gait` of its own (× GIANT.way.pace), `apart` rad from its neighbours, many of them closer, so that no more than `wide` lie between the outermost. Never in rank and file: up to `stray` of that gap off their place and `turn` rad off the way; squeeze: as above.
   * `host`: all that step onto the skyline at once before the fleet comes; `late`: those that go on coming under its guns, one after another, untold: nobody speaks of them any more.
   */
  giants: {
    van: { r: [6900, 7500], gait: [1.15, 1.28], apart: 0.42 }, herd: { r: [9100, 10700], gait: [0.84, 0.96], apart: 0.17 },
    assault: { r: [8800, 9900], gait: [1.36, 1.46], apart: 0.17 }, host: { r: [6900, 9300], gait: [1, 1.15], apart: 0.17 }, late: { r: [6900, 7500], gait: [1.3, 1.5], apart: 0.5, untold: true },
    wide: 1.26, stray: 0.36, turn: 0.05, squeeze: 0.7,
  },
} satisfies Tuning;

/** What it looks like (render/tide.ts): bob: how high they hop as they walk; leastEye: radians an eye of one always covers, gain: of its light; lit, shade: of the hull by the moon and without it, rim: the red the models have at their edges. */
export const TIDE_LOOK = {
  bob: 0.1, leastEye: 0.0007, gain: 1.9, lit: 0.9, shade: 0.35, rim: pigment.flame307,
  ground: { cells: 256, reach: 11500 }, // the map of the ground they walk on: texels a side, how far from the middle of the town it goes
};

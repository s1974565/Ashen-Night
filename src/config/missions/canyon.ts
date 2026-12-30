import type { Tuning } from '../records.ts';
// The canyon of the nests (night 3 of `MISSIONS`): rooms of open ground in high rock, and between them ways so narrow that nothing as wide as a 산괴 gets through.
// Units of the arena, which is 5000 × 5000; the player lands in the south. Its ground is laid by sim/worldgen/valley.ts, like that of the valley below the dam.
const START = [2500, 4060], MIDDLE = [2500, 3080], POST = [2500, 2150], MOTHER = [2500, 760];
const WEST = [1330, 3030], WEST_TOWN = [800, 2010], WEST_NEST = [860, 940], SOUTH_WEST = [850, 4090];
const EAST = [3670, 3080], EAST_TOWN = [4210, 2050], EAST_NEST = [4140, 940], SOUTH_EAST = [4170, 4110];
const LEFT = [1870, 2330], RIGHT = [3130, 2330], FAR_LEFT = [690, 2960], FAR_RIGHT = [4330, 3010]; // side rooms with a nest each
/** A way from room to room by the points between, `half` wide to both sides all along. */
const way = (half: number, ...points: number[][]) => points.map(([x, y]) => [x, y, half]);

export const CANYON = {
  /** Open ground: [middle, radius]. */
  rooms: [[START, 300], [MIDDLE, 370], [POST, 330], [MOTHER, 900], [WEST, 300], [WEST_TOWN, 320], [WEST_NEST, 420], [SOUTH_WEST, 350], [EAST, 300], [EAST_TOWN, 320], [EAST_NEST, 420], [SOUTH_EAST, 380],
    [LEFT, 215], [RIGHT, 215], [FAR_LEFT, 215], [FAR_RIGHT, 215]] satisfies [number[], number][],
  /** And the ways between them, [x, y, half the width] from point to point. */
  ways: [
    way(112, START, [2440, 3570], MIDDLE), way(112, MIDDLE, [2570, 2610], POST), way(125, POST, [2440, 1660], MOTHER),
    way(112, MIDDLE, [1900, 2960], WEST), way(108, WEST, [1000, 2560], WEST_TOWN), way(115, WEST_TOWN, [900, 1480], WEST_NEST), way(112, WEST_NEST, [1430, 830], MOTHER),
    way(112, MIDDLE, [3110, 3180], EAST), way(108, EAST, [4010, 2590], EAST_TOWN), way(115, EAST_TOWN, [4110, 1490], EAST_NEST), way(112, EAST_NEST, [3580, 830], MOTHER),
    way(108, WEST, [1120, 3580], SOUTH_WEST), way(108, EAST, [3880, 3600], SOUTH_EAST), way(108, START, [1700, 4230], SOUTH_WEST), way(108, START, [3310, 4220], SOUTH_EAST),
    way(108, WEST, FAR_LEFT), way(108, EAST, FAR_RIGHT), way(108, POST, LEFT), way(108, POST, RIGHT),
  ],
  rocks: [], join: 36, // how far two of them flow into one another
  wander: { scale: [520, 130], amount: [46, 30], calm: [0, 1] }, // of its edge, as in VALLEY
  ground: 'dirt', // on the ledges and on top
  /**
   * The rock: how high it stands over the floor by scale, how wide its face is, layers in it, how uneven the top; far: beyond the arena it climbs on. `foot`: scree; closed: from so far in on stand the circles that keep machines out, their rim where the face goes up.
   */
  mesa: {
    rise: [300, 470], scale: 900, width: [46, 120], strata: { step: 58, share: 0.7 },
    top: { scale: 420, amp: 90 }, ledge: { at: 0.45, deep: 60 }, foot: { reach: 46, slope: 0.35 }, closed: 112,
    far: { from: 700, full: 2600, amp: 900 }
  },
} satisfies Tuning;

import type { Tuning } from '../records.ts';
// The fourth night (mission 3). The old supply tracks meet below the pass. The swarm has taken
// the galleries between the checkpoint and the quarries. The player lands in the south.
export const CANYON_ARENA = [5000, 6000];
export const canyonAt = (x: number, y: number): [number, number] => [x / CANYON_ARENA[0], y / CANYON_ARENA[1]];

const START = [2500, 5060], MIDDLE = [2500, 4080], POST = [2500, 3150], MOTHER = [2500, 1760];
const WEST = [1330, 4030], WEST_TOWN = [800, 3010], WEST_NEST = [860, 1940], SOUTH_WEST = [850, 5090];
const EAST = [3670, 4080], EAST_TOWN = [4210, 3050], EAST_NEST = [4140, 1940], SOUTH_EAST = [4170, 5110];
const LEFT = [1870, 3330], RIGHT = [3130, 3330], FAR_LEFT = [690, 3960], FAR_RIGHT = [4330, 4010]; // side rooms with a nest each

const REAR = [2500, 5440], RIDGE_WEST = [1680, 4600], RIDGE_EAST = [3100, 4500];
const NORTH_WEST = [1630, 870], NORTH = [2500, 535], NORTH_EAST = [3370, 870];
const WEST_SPUR = [370, 2550], EAST_SPUR = [4640, 2550];
const SHELF = [665, 5050], FIELD = [4290, 5230];
const GALLERY_OFFSETS = [0, -30, 30, -60, 60, -90, 90];
type Remnant = [kind: string, along: number, across: number, scale: number];

export const CANYON = {
  /** Open ground [centre, radius]. Keep the original sixteen rooms in order. */
  rooms: [
    [START, 300], [MIDDLE, 370], [POST, 410], [MOTHER, 900],
    [WEST, 300], [WEST_TOWN, 325], [WEST_NEST, 420], [SOUTH_WEST, 365],
    [EAST, 330], [EAST_TOWN, 360], [EAST_NEST, 465], [SOUTH_EAST, 430],
    [LEFT, 215], [RIGHT, 245], [FAR_LEFT, 255], [FAR_RIGHT, 215],
    [REAR, 280], [RIDGE_WEST, 275], [RIDGE_EAST, 265],
    [NORTH_WEST, 285], [NORTH, 290], [NORTH_EAST, 285],
    [WEST_SPUR, 275], [EAST_SPUR, 275],
  ] satisfies [number[], number][],
  /** [x, y, half-width]. Each way joins two room centres. Its first and last legs orient the barricades. */
  ways: [
    // The village road narrows below the checkpoint, then skirts the house by the northern basin.
    [[...START, 225], [2390, 4650, 190], [2460, 4430, 150], [...MIDDLE, 235]],
    [[...MIDDLE, 245], [2610, 3670, 158], [...POST, 180]],
    [[...POST, 185], [2420, 2680, 155], [2380, 2440, 260], [...MOTHER, 320]],

    // The quarry tracks and the two galleries above them. Each gallery now holds a nest.
    [[...MIDDLE, 195], [1900, 3980, 145], [...WEST, 180]],
    [[...MIDDLE, 220], [3000, 4180, 210], [3290, 4150, 155], [...EAST, 155]],
    [[...POST, 165], [2110, 3190, 133], [...LEFT, 180]],
    [[...LEFT, 145], [1670, 3690, 125], [...WEST, 135]],
    [[...POST, 160], [2920, 3310, 155], [...RIGHT, 205]],
    [[...RIGHT, 190], [3450, 3500, 170], [...EAST, 145]],
    [[...WEST, 140], [940, 4120, 130], [...FAR_LEFT, 210]],
    [[...EAST, 175], [4080, 3920, 145], [...FAR_RIGHT, 150]],

    // The western track hugs the foot of the high shelf, leaving the crest above it intact.
    [[...WEST, 175], [1030, 3560, 145], [780, 3280, 180], [...WEST_TOWN, 240]],
    [[...WEST_TOWN, 210], [795, 2520, 140], [650, 2260, 165], [...WEST_NEST, 255]],
    [[...WEST_NEST, 240], [1330, 1650, 195], [1540, 1640, 145], [...MOTHER, 290]],
    [[...SOUTH_WEST, 245], [880, 4640, 165], [1030, 4440, 140], [...WEST, 170]],
    [[...START, 190], [1940, 5140, 145], [1460, 5420, 205], [...SOUTH_WEST, 250]],

    // East of the landing the valley sweeps round the farm and opens out beyond the quarry.
    [[...START, 230], [3000, 4860, 165], [3510, 4770, 235], [...SOUTH_EAST, 320]],
    [[...SOUTH_EAST, 285], [3800, 4580, 215], [...EAST, 185]],
    [[...EAST, 175], [4030, 3580, 195], [...EAST_TOWN, 260]],
    [[...EAST_TOWN, 255], [4290, 2560, 230], [...EAST_NEST, 195]],
    [[...EAST_NEST, 245], [3690, 2160, 195], [3410, 2130, 165], [...MOTHER, 325]],

    // Behind the drop and up both shoulders of the quarry tracks.
    [[...START, 175], [...REAR, 170]],
    [[...START, 170], [...RIDGE_WEST, 165]],
    [[...RIDGE_WEST, 165], [...WEST, 155]],
    [[...START, 170], [...RIDGE_EAST, 165]],
    [[...RIDGE_EAST, 165], [...EAST, 155]],

    // The high traverse climbs from the two nests and looks down into the mother's basin.
    [[...WEST_NEST, 210], [1190, 1320, 145], [...NORTH_WEST, 170]],
    [[...NORTH_WEST, 160], [2050, 630, 140], [...NORTH, 165]],
    [[...NORTH, 165], [2980, 690, 145], [...NORTH_EAST, 170]],
    [[...NORTH_EAST, 160], [3870, 1280, 145], [...EAST_NEST, 205]],
    [[...NORTH, 170], [2460, 1110, 150], [...MOTHER, 240]],

    // The outer shoulders of the tracks above the towns.
    [[...WEST_TOWN, 170], [...WEST_SPUR, 155]],
    [[...WEST_SPUR, 155], [...WEST_NEST, 190]],
    [[...EAST_TOWN, 170], [...EAST_SPUR, 155]],
    [[...EAST_SPUR, 155], [...EAST_NEST, 190]],
  ],
  // The ways through the skirts of the terraces form their ramps.
  terraces: [
    { at: REAR, flat: 220, rise: 0, skirt: 100 },
    { at: RIDGE_WEST, flat: 230, rise: 78, skirt: 345 },
    { at: RIDGE_EAST, flat: 225, rise: 78, skirt: 345 },
    { at: NORTH_WEST, flat: 235, rise: 165, skirt: 700 },
    { at: NORTH_EAST, flat: 235, rise: 170, skirt: 700 },
    { at: NORTH, flat: 245, rise: 190, skirt: 780 },
    { at: WEST_SPUR, flat: 230, rise: 115, skirt: 410 },
    { at: EAST_SPUR, flat: 230, rise: 115, skirt: 410 },
    // The quarry bend climbs two benches against the western wall. Across the valley
    // the last field stands on a low bank just beyond the farm gate.
    { at: [735, 5280], flat: 75, rise: 22, skirt: 148 },
    { at: SHELF, flat: 124, rise: 42, skirt: 205 },
    { at: FIELD, flat: 162, rise: 20, skirt: 150 },
  ],
  // Scraps on the quarry bench and the last furrows still visible under the ash.
  lots: [
    { at: SHELF, rot: 1.4, hw: 125, hh: 55, surface: 'gravel',
      remnants: [
        ['rubble', -98, 15, 1.4], ['rubble', -65, -10, 1], ['sign', -45, -42, 1.1],
        ['barrel', 38, 6, 1.2], ['barrel', 55, 12, 1], ['tire', 57, -18, 1.2],
        ['debris', 90, 21, 1.3],
      ] satisfies Remnant[],
    },
    { at: FIELD, rot: -0.32, hw: 140, hh: 86, surface: 'ash',
      furrows: { rows: [-56, 0, 56], half: 102, width: 23, depth: 3.5 },
      remnants: [
        ['stump', -123, -62, 1.2], ['log', -124, -26, 1.1], ['stump', -121, 58, 1],
        ['debris', -82, 23, 1.25], ['tire', 110, -64, 1.1], ['boards', 96, 30, 1],
      ] satisfies Remnant[],
    },
  ],
  // Sealed galleries. Local +X faces the valley. Search along the foot of the cliff,
  // to either side of the rear beacon and beyond the quarry tracks and the old road.
  galleries: {
    sites: [
      { at: REAR, face: -Math.PI / 2, offsets: [-95, 95, -110, 110, -125, 125], style: 'roadTunnel', scale: 1 },
      { at: SOUTH_WEST, face: 0.48, offsets: GALLERY_OFFSETS, style: 'roadTunnel', scale: 1 },
      { at: FAR_LEFT, face: 0, offsets: GALLERY_OFFSETS, style: 'mineTunnel', scale: 0.8 },
      { at: FAR_RIGHT, face: Math.PI, offsets: GALLERY_OFFSETS, style: 'mineTunnel', scale: 0.8 },
    ],
    from: 130, to: 550, step: 4, inset: 6, half: 75, depth: 18, height: 112, apron: 50,
  },
  // Ribs of the mesa divide the galleries from the roads. The last spur overlooks the farm.
  rocks: [
    [[2200, 3650, 145], [1970, 3700, 170]],
    [[2940, 3740, 150], [3140, 3820, 185]],
    [[3310, 2840, 300], [3610, 3200, 230], [3730, 3460, 130]],
    [[4650, 4620, 305], [4150, 4500, 170], [3990, 4340, 115]],
  ],
  join: 72,
  wander: { scale: [480, 145], amount: [110, 48], calm: [0, 1] },
  ground: 'dirt', // on the ledges and on top
  /**
   * The rock: how high it stands over the floor by scale, how wide its face is, layers in it, how uneven the top; far: beyond the arena it climbs on. `foot`: scree; closed: from so far in on stand the circles that keep machines out, their rim where the face goes up.
   */
  mesa: {
    rise: [300, 470], scale: 900, width: [46, 120], strata: { step: 58, share: 0.7 },
    // Worn steps up the two broad mesas between the towns and the high pass.
    // Keep the sheer rock facing the checkpoint for a direct boosted climb.
    benches: {
      at: [2500, 2790], hw: 1480, hh: 730, blend: 200,
      lip: [49, 61], landing: 74, grade: 0.59, pitch: 125, step: 26, ramp: 105,
      pass: POST, rim: 680,
    },
    northRidge: { blend: [1640, 1260], climb: 480, height: [170, 215], rim: [180, 0], drop: 58 },
    top: { scale: 420, amp: 90 }, ledge: { at: 0.45, deep: 60 }, foot: { reach: 46, slope: 0.35 }, closed: 74,
    far: { from: 700, full: 2600, amp: 900 }
  },
} satisfies Tuning;

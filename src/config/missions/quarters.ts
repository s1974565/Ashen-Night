import * as swatch from '../../theme/materials.ts';
import type { Tuning } from '../records.ts';
// The settlement inside the fortress of Reedwater (RAMPART) for those who hold its walls: crews on their weeks of duty, the families who came along, the technicians who keep the machines
// going (sim/worldgen/quarters.ts, special.quarters). On the first night the last of them leave by bus (sim/director/evacuation.ts); on the last night it stands empty and battered.
// Places are [rad off the north, distance] from the middle of the walls (RAMPART.middle), or [beside, south of] it for the square. half: [half its depth, half its width], doors face +.
const PI = Math.PI;

export const QUARTERS = {
  /** Rows along the inner wall: at these places, turned to the wall (face 0) or away from it (PI); `door`: people come out of them. gone: not there on the last night. */
  rows: [
    { kind: 'building', style: 'quarters', half: [30, 104], height: 132, r: 1335, face: PI, at: [-0.83, -0.66, -0.49, -0.32, 0.24, 0.53, 0.7, 0.87] },
    { kind: 'house', style: 'prefab', half: [40, 44], height: 52, r: 1150, face: 0, at: [-0.94, -0.83, -0.72, -0.61, -0.5, -0.39, 0.39, 0.5, 0.61, 0.72, 0.83, 0.94] },
  ],
  street: { r: 1240, half: 34, from: 0.24, to: 1.02 }, // between the two
  gardens: { r: 1085, beds: 3 }, // behind the homes, with a line of washing
  /** Around the square, [beside, south of the middle, kind, style, half depth, half width, height, angle of the front]. */
  square: { at: [0, -649], r: 230 },
  town: [
    [-345, -690, 'building', 'mess', 66, 128, 58, 0], [345, -720, 'building', 'clinic', 50, 84, 66, PI], [430, -470, 'building', 'school', 48, 118, 52, PI],
    [-420, -400, 'warehouse', 'hangar', 84, 120, 112, 0], [-190, -330, 'shop', 'store', 34, 42, 50, 0], [190, -330, 'shop', 'diner', 34, 46, 48, PI], [-190, -210, 'shop', 'garage', 36, 46, 50, 0],
    [190, -205, 'building', 'laundry', 36, 60, 42, PI], [-700, -560, 'watertower', undefined, 32, 32, 210, 0], [-620, -690, 'building', 'block', 46, 72, 74, 0],
    [660, -720, 'greenhouse', undefined, 60, 26, 34, 0], [660, -640, 'greenhouse', undefined, 60, 26, 34, 0], [660, -800, 'greenhouse', undefined, 60, 26, 34, 0],
    [-190, -90, 'house', 'cottage', 42, 46, 66, 0], [190, -70, 'house', 'cottage', 42, 46, 66, PI], [-190, 50, 'house', 'brick', 42, 46, 70, 0], [190, 60, 'house', 'cottage', 42, 46, 66, PI],
  ],
  playground: [560, -480],
  /**
   * Where the first night makes its last stand: on the square, 760 north of the middle, with open ground before it; only low cover to both sides of the street, over which a machine fires
   * toward the inner gate. [beside, south of the middle, half long, angle off the line across the street].
   */
  stand: { cover: [[-262, -985, 46, 0.16], [-160, -1010, 40, 0.06], [160, -1010, 40, -0.06], [262, -985, 46, -0.16], [-205, -850, 36, -0.2], [205, -850, 36, 0.2]], hh: 8, height: 15 },
  /** Between the walls, as `rows`, but one by one: [kind, style, rad off the north, r, half depth, half width, height, face]. */
  yard: [
    ['building', 'repair', -0.265, 2085, 46, 58, 118, 0], ['building', 'repair', 0.265, 2065, 46, 58, 118, 0], ['crane', undefined, 0.33, 2235, 15, 15, 330, 0], ['crane', undefined, -0.5, 2235, 15, 15, 330, 0],
    ['watchtower', undefined, -0.155, 2245, 18, 18, 140, 0], ['watchtower', undefined, 0.21, 2160, 18, 18, 140, 0],
    ['container', 'green', -0.17, 1745, 21, 48, 50, 0], ['container', 'blue', -0.235, 1745, 21, 48, 50, 0], ['container', 'rust', 0.17, 1745, 21, 48, 50, 0], ['container', 'green', 0.235, 1745, 21, 48, 50, 0],
    // steps up to those four: from the ground onto them, from them onto the boxes and from there onto the inner wall
    ...[-0.235, -0.17, 0.17, 0.235].map((angle) => ['wall', 'concrete', angle, 1788, 17, 40, 26, 0]),
    ['kiosk', undefined, -0.062, 2115, 13, 18, 30, 0], ['car', 'pickup', -0.335, 1985, 22, 11, 17, 0], ['car', 'van', 0.35, 1985, 22, 11, 17, 0], ['car', 'pickup', 0.375, 1985, 22, 11, 17, 0],
  ],
  tents: { at: [-0.45, -0.405, 0.405, 0.45, 0.6, -0.6], r: 1790, half: [40, 26], height: 34 },
  /** Shells beside every great gun of the outer wall, on pallets: on its far side from the gate, so far behind the wall. */
  ammo: { beside: [78, 120, 162], back: [128, 172], half: [17, 13], height: 24 },
  speakers: [[-0.045, 2060], [0.14, 2180], [-0.24, 2200], [0.16, 1285], [-0.16, 1285]], // masts with horns, [rad, r]
  lamps: { every: 210, off: 62, behind: 128 }, // along the main street; behind: beside the middle of it where buses stop, behind those who wait
  /** What the first night has left of it: how many craters, burnt patches, heaps, pieces of luggage and fires lie about the square and the streets within r of the square; share of the lamps that still burn. */
  wrecked: { r: 620, craters: 12, burnt: 14, heaps: 26, luggage: 30, fires: 5, lamps: 0.16 },
};

/**
 * The evacuation of the first night (map.anchors.evacuation: {way [[x, y], ...] south, stops [s along the way], doors [[x, y], ...]}). stops: [south of the middle of the walls, s at which
 * that bus leaves: first the one by the square, where the player comes down, whose neighbour's place is empty, then from the south on; the last ones after the first stretch of the wall has fallen]: all along the main street of the village; `curb` beside the middle of the road, on its left;
 * in the lane `lane` beside it they drive; long, half, height: of a bus.
 */
export const EVACUATION = {
  stops: [[-640, 20], [310, 60], [185, 90], [60, 120], [-65, 155], [-190, 200], [-315, 245]],
  curb: -60, lane: -21, over: 220, speed: 170, gain: 46, long: 108, half: 15, height: 36, // over: so far on it is in the lane; gain: units/s² as it sets off
  gone: 40, // it is gone so far before the end of the way
  /** Who they are: so many to a bus, half of them there so many s before their turn (`early`), `walk` units/s, a queue `step` apart beside it, boarding one every `board` s; the last is in `shut` s before it leaves. child: share of small ones; bag: of those with luggage. One in a `vest` waves them on at every door. */
  people: { each: 29, early: [40, 170], walk: [17, 25], step: 11, board: 0.62, shut: 2.5, reach: 1000, child: 0.24, bag: 0.5, vest: swatch.orange711, height: [16, 18.6] },
  shy: 46, // they keep so far from the player's machine
} satisfies Tuning;

import type { Tuning } from '../records.ts';
// Where the evacuation drives to (night 5): the west side of Reedwater, the fortress of the first and the last night (config/missions/rampart.ts), just beyond the border the convoy's road leaves by.
// A stretch of the outer wall that bends away out of sight on both sides, its gate wide open with the lights on. Nobody fights over it: a carrier that is over the border is safe
// (sim/director/convoy.ts) and still seen to drive in. Built by sim/worldgen/arrival.ts; the measures of the wall itself are RAMPART.outer's.
// Units: 10 cm. A place is [beside the road (to the right of who drives in), behind the outside of the wall].
export const ARRIVAL = {
  out: 170, // from the border to the outside of the wall at the gate
  driveOut: 1400, // from the border until the carrier is inside the hall
  reach: 8, // pieces of the wall to either side of the gate
  gate: { way: 92, closeTime: 3, tower: { hw: 56, hh: 40, height: 236 } },
  /** The ground is as high as the road's end from behind the wall to `level` before it, and even with the land again `fade` farther out; so far out nothing stands or grows `clear` before it. */
  ground: { level: 120, fade: 620, clear: 330 },
  yard: { paved: 420, half: 460 }, // concrete so far behind the wall, and gravel on along the way in, so far to each side
  /** The hall at the end of the way in, which takes the carriers up. */
  hall: { at: 1150, hw: 200, hh: 90, height: 130 },
  /** What stands behind the wall: [kind, style, place, hw, hh, height], with the long side along the way in where hw is the larger one. */
  yardPieces: [
    ['bunker', 'concrete', [-190, 230], 56, 40, 40], ['bunker', 'concrete', [190, 230], 56, 40, 40],
    ['building', 'block', [-230, 470], 92, 46, 118], ['building', 'block', [230, 470], 92, 46, 118],
    ['building', 'quarters', [-250, 800], 104, 30, 132], ['building', 'quarters', [250, 800], 104, 30, 132],
    ['warehouse', 'hangar', [640, 430], 150, 90, 130], ['warehouse', 'hangar', [-900, 430], 150, 90, 130],
  ],
  command: { at: [-560, 640], radius: 62, height: 430 }, // the tower one sees from everywhere, as RAMPART.command
  trucks: [[-136, 385], [-136, 640], [140, 375], [136, 660]], // carriers of the crews, beside the way in
  /** Lamps along the way in, on both sides: at these distances behind the wall (below 0: before it), so far beside the middle. */
  lamps: { at: [-900, -720, -560, -400, -240, 150, 400, 700, 960], beside: 104 },
} satisfies Tuning;

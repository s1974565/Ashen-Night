import type { Tuning } from '../records.ts';
// 물막이 골짜기, the river valley below the city's great dam (the story's third night and the defence): the shape of its ground (sim/worldgen/valley.ts) and the measures
// of the dam and of the flood doors (render/props/dam.ts, doors.ts). Where the ways run and the doors stand is DEFENCE's business (config/missions/defence.ts).
// The ground is natural throughout: a floor wherever a way runs, and from its edge cliffs, scree and wooded shoulders climb into the mountains. The doors stand
// where it happens to be narrow. `d` below: units from the edge of the floor into the rock.

export const DAM_ARCH = {
  radius: 8600, halfSpan: 2850,
  gorge: { from: 4200, full: 5500, floor: 290, half: 780, slope: 1800, power: 1.25 },
  shoulder: { from: 2500, full: 3120, height: 4190, weight: 0.78 },
  bed: { near: [6200, 2580], middle: [7250, 2490], far: [8200, 1990], depth: 210, rise: 540 },
};

export const VALLEY = {
  join: 170, // ways that meet flow into each other over so many units
  wander: { scale: [520, 130], amount: [230, 60], calm: [330, 700] }, // the edge of the floor wanders, by large and small bends; not within calm[0] of a door, fully from calm[1] on
  spur: { beside: 246, deep: 110, taper: 1.3, reach: 640 }, // rock that runs up to a door from both sides: so far beside its opening, `deep` to either side of its line, `reach` long
  foot: { reach: 70, slope: 0.4 }, // scree at the foot of the walls
  /** The wall over it: rise of its face, how wide that is where it is a cliff and where a slope, and which it is. */
  face: { rise: [130, 330], width: [70, 330], scale: 460, cliff: [0.4, 0.56] },
  shoulder: { from: 130, slope: [0.28, 0.62], most: 620, scale: 700 }, // wooded ground above the faces
  ridge: { from: 380, full: 1500, amp: 1150, scale: 900 }, // and the mountains behind
  crags: { scale: [260, 75], amp: [150, 46] }, // how broken it all is, by large and small edges
  /**
   * A curtain is a wall of rock from each end of a line of doors to the next door or out of the field: it begins `beside` an opening, stands `front` before its line,
   * `half` to each side [its crest, its foot], `rise` over the ground, `wander` [units, over so many] off the straight, not within calm[0] of a door, fully from calm[1] on; `core` is the radius of the ridge samples taken above `seen`. rim: along the field's border the ground goes up by `rise`, `at` [from, to] it, wandering by `wander`; it has all its height `into` [from, to] the rock.
   */
  curtain: { beside: 272, front: 64, half: [30, 58], rise: 340, wander: [70, 260], calm: [260, 620], core: 30, seen: 120 },
  rim: { rise: 300, at: [150, 70], wander: [120, 300], into: [40, 110] },
  hills: { reach: 760, wide: 1.09, uneven: [16, 60], apron: { beside: 252, front: 360, back: 668 } }, // beside the doors (DEFENCE.barrage.hill): how far around a door they are looked for, how much wider than told they run out into the rock, how rough their backs are [units, over so many]
  strata: { step: 74, share: 0.45 }, // layers that show in the faces
  gorge: { from: 4700, full: 5750, reach: [60, 700], rise: 3700, uneven: [0.6, 1.35], scale: 1150 }, // by y: toward the dam the walls stand higher and closer, `uneven` [least, most] × that over `scale` units
  // Beyond the last trees, break the shoulders into high ridges. Behind the arch the lake cuts into them, its uneven banks inside the water mesh.
  highland: {
    beyond: [960, 1380], scale: 970, rise: 1800,
    bank: [-550, 100], wander: [170, 560], depth: 180, shore: 370, peaks: [0, 1100], farInset: 390,
    // Ridge heights relative to lake level, with smaller crags rising above them.
    foothills: {
      reach: 2600, full: 6500, blend: 1050, bank: [150, 1470],
      base: 0.94, rangeScale: 3450, rangeRise: 0.49, scale: 1530, rockRise: 0.18, crags: 190,
    },
  },
  river: { depth: 20, drop: 14, straight: 170, step: 24, wild: 0.3 }, // depth of its bed, how far its level lies under the floor beside it; it runs `straight` before and behind a door; a point every `step` units; how white it is (0..1)
  block: { from: 58, r: 62, step: 62, deep: [220, 175, 230], margin: 330 }, // nobody walks up the walls: circles of rock from `from` on; deep: [from, radius, step] of those farther in
  stones: { every: 74, off: [12, 60], r: [20, 54] }, // broken rock along the foot of the walls
  paint: { face: 0.8, foot: 0.34, gravel: 0.6, woods: 1.05 }, // slopes from which on it is bare rock and gravel; how much of the river's edge is gravel
} satisfies Tuning;

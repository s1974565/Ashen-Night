import type { Tuning } from '../records.ts';
// The two places outside the city that the second night is about (mission.defendTarget), neither of them a fortress: Newfield Station with its evacuation trains
// (sim/worldgen/station.ts, sim/director/train.ts, sim/director/exodus.ts) and the power complex (sim/worldgen/powerplant.ts), and what people throw up around both in a hurry (sim/worldgen/hasty.ts).

/**
 * Whatever could be dragged there: pieces [kind, weight, style?] end to end, each askew by up to `skew` rad and out of line by up to `stray`, `gap` apart.
 */
export const HASTY = {
  pieces: [['car', 3.4], ['container', 2], ['sandbag', 2.6], ['truck', 1.2], ['bus', 0.7], ['wall', 2.2, 'barrier']], skew: 0.22, stray: 8, gap: 3,
};

/**
 * The line around the station, made in a day by people who had nothing to make it of: sandbags, cars pushed across, and what they tore out of the houses beside it (`torn` [x, y, rot]: those stand
 * there half taken apart): doors, panels, beams, the benches of the hall. around: its corners from the middle of the hall, clockwise; open: ways through each side (by its number, shares of its
 * length), `gap` wide, and the sides that stay open for the trains; pieces as in HASTY, with {hh, h} of their own; behind: what props it up; forecourt gatlings and track guns [x, y, aim] on stands `stand` high. It has given way
 * (sim/director/objectives.ts, sim/ward.ts) once so many of the swarm are within it at once.
 */
const LINE = {
  around: [[-430, -500], [430, -500], [620, -300], [620, 1240], [430, 1460], [-430, 1460], [-620, 1240], [-620, -300]],
  open: { closed: [4], at: { 0: [0.5], 1: [0.5], 2: [0.24, 0.62], 6: [0.38, 0.76], 7: [0.5] } }, gap: 128,
  pieces: [['wall', 5, 'junk', { hh: [8, 11], h: [20, 34] }], ['sandbag', 3], ['car', 2], ['bus', 0.25]], behind: [['sandbag', 1], ['wall', 1, 'junk', { hh: [7, 9], h: [16, 24] }]],
  stand: 42,
  forecourt: [[-160, -446, -1.7], [160, -446, -1.44], [-480, -330, -2.3], [480, -330, -0.84], [-560, 40, Math.PI], [560, 40, 0]],
  tracks: [[-560, 420, Math.PI], [560, 420, 0], [-560, 980, Math.PI], [560, 980, 0]],
  // Two wings of stopped traffic outside the barricades, leaving the central road and both side entrances open.
  roadblocks: {
    front: [88, 405, -545], sides: [[-245, -20], [160, 555], [755, 960]], flank: 665,
    pieces: [['car', 5], ['truck', 2], ['bus', 1]],
  },
  torn: [
    [-560, -620, 0.3], [-330, -690, -0.2], [340, -680, 0.15], [580, -600, -0.35], [-760, -120, 1.4],
    [-790, 330, 1.7], [780, -90, 1.5], [790, 420, 1.75], [-770, 900, 1.6], [770, 980, 1.5]
  ],
} satisfies Tuning;

/**
 * Those who do not fit into the hall camp before it: tarpaulins, tents and fires in clusters [x, y, tents, how far around]; an aid post, the tables where names are taken down, a cistern and
 * pallets of water [kind, x, y, rot]; `left`: so much of what people could not carry lies about, thickest along these stretches [x, y, x2, y2, how far to the sides, how many].
 */
const CAMP = {
  clusters: [[-330, -260, 7, 74], [-210, -360, 6, 66], [220, -350, 7, 70], [345, -250, 7, 74], [-420, -340, 4, 52], [420, -330, 4, 52], [-90, -400, 3, 44], [110, -410, 3, 44]],
  posts: [['aid', -390, -150, 0.2], ['desk', -74, -236, 0], ['desk', 74, -236, 0], ['cistern', 300, -165, 0], ['cistern', -255, -190, 0.4], ['aid', 400, -160, -0.15]],
  left: [
    [-420, -300, 420, -300, 150, 120], [-60, -480, 60, -120, 60, 46], [-460, -120, 460, -110, 34, 60],
    [-30, -900, 30, -520, 90, 60], [-440, 60, -400, 900, 40, 40], [440, 60, 410, 900, 40, 36]
  ],
};

/**
 * Cars left where the roads into the station would take no more: along these stretches [x, y, x2, y2, rows, share of the places that are taken, bearing off the stretch]; a way of `lane` stays open every `every`
 * cars. Some still have their lamps on (`lit`), most a door open; `dregs`: share that still goes up, small, when it burns.
 */
const JAM = {
  runs: [[-1250, -640, -170, -676, 4, 0.92, 0], [1250, -575, 170, -700, 4, 0.92, 0], [-44, -930, -40, -640, 1, 0.9, 0], [44, -640, 48, -1000, 1, 0.8, 0], [-1000, -560, -640, -590, 2, 0.6, 1.1], [1000, -540, 660, -580, 2, 0.6, 1.9],
    [-860, 40, -840, 420, 2, 0.6, 0.6], [860, 20, 850, 380, 2, 0.6, -0.5], [-700, -830, -160, -850, 2, 0.6, 0.9], [160, -850, 760, -820, 2, 0.6, 0.7], [-130, -1240, -60, -960, 1, 0.8, 0], [120, -960, 100, -1260, 1, 0.8, 0]],
  long: 54, beside: 27, lane: 118, every: 5, lit: 0.22, dregs: 0.24,
};

/**
 * Newfield Station: the terminus of the whole region. Places from the middle of its hall, whose back looks south over the tracks. lines: x of each track; buffers: so far south of the hall
 * they end; platforms [x, lines beside it], each `long` and half as wide as `half`; shed: the roof over their heads, so long and high; canopies: along what lies in the open; wings of the hall
 * [beside it, half depth, half width, height]; siding: x of a track with freight cars at these places; masts: units between those that carry the line; past: how far beyond the border it goes on.
 */
export const STATION = {
  lines: [-186, -62, 62, 186], buffers: 262, pad: 760, platforms: {
    long: 1090, half: 36,
    at: [[-248, [0]], [-124, [0, 1]], [0, [1, 2]], [124, [2, 3]], [248, [3]]] satisfies [number, number[]][]
  },
  hall: { half: 108, depth: 66, high: 172 }, shed: { long: 430, high: 128, half: 312 }, canopies: { high: 46, half: 36, len: 200, at: [560, 800, 1020] }, wings: { at: 246, depth: 58, wide: 182, height: 112 },
  siding: { x: 356, wagons: [70, 210, 350, 760, 900] }, masts: 270, past: 1350,
  yard: [
    [-480, -170, 'bus'], [-500, -230, 'bus'], [500, -200, 'bus'], [480, -120, 'military'], [-500, -110],
    [505, -60], [-505, -50], [440, -420, 'cargo'], [-430, -430, 'cargo']
  ], // what brought them, left before the hall
  line: LINE, camp: CAMP, jam: JAM, heads: [[-1500, -1450], [-500, -1650], [600, -1650], [1550, -1450], [-1980, -250], [1980, -300]], // heads: where the swarm comes from; not from the city
} satisfies Tuning;

/**
 * The trains, one to each line of the station, from the city in the south and back to it: `cars` between two power cars, each `car` long. The first comes in `first` s after the night begins (it
 * may stand there already), the next line's `stagger` s later; it takes `run` s over the last `far` units, stands for `stand` s while it fills with up to `seats` people, is off again, and `away`
 * s later the next one follows on that line. hp: of its hull, a commuter train with whatever plate could be welded on; half, height: of its body; crush: damage to a machine it runs into.
 * lost: what goes up with it: radius within which nobody lives. A wreck stays where it is, and its line is shut for the night.
 */
export const TRAIN = {
  first: -10, stagger: 10.5, run: 9, stand: 21, away: 3, far: 3600, cars: 6, car: 134, seats: 216, hp: 3400, warnAt: [0.6, 0.3],
  half: 17, height: 50, crush: 900, knock: 520, shove: 300, doors: [-0.32, 0.32], lost: 62,
} satisfies Tuning;

/**
 * Who leaves through Newfield: thousands from the mines, the waterworks and the farms round about have gone since the morning (`gone`), the last ones wait or are still on their way (`waiting`).
 * At most `present` of them are out of doors, `flow` a second come out of the hall for the platforms; `forecourt`: so many stand in line before it as the night begins, `camp`: so many around each fire; late: groups that still come in by
 * the roads, every so many s until `until`, so many in each, from these places. held: share of those who waited that has to be away for the night to count as held.
 */
export const EXODUS = {
  kin: { yard: 0.3, camp: 0.4, road: 0.3, platform: 0.14, two: 0.25, pram: 0.16 }, // share of the grown-ups with a child, by where they wait; two: of those with two; pram: with a pram
  gone: 8640, waiting: 3900, present: 1320, flow: 48, forecourt: 280, camp: [18, 28], late: { every: 17, until: 130, n: [4, 8], from: [[-420, -900], [360, -930], [820, -250], [-860, -120]] }, held: 0.4,
  enter: 5, alert: { near: 1150, count: 10, every: 0.25 },
  boarding: { run: [52, 56], doorsOpen: 0.4, row: 0.38, jitter: 0.3, close: 1.2 },
} satisfies Tuning;

/** After the night (sim/director/aftermath.ts): so long after the last machine within `near` of the hall, `each` come out every `every` s, `most` in all; child: share with one; look: s beside each. */
export const AFTERMATH = { near: 900, wait: 2, each: 3, every: 0.6, most: 150, child: 0.25, look: 5 };

/**
 * The power complex, places from the middle of its control building: cooling towers [x, y], turbine halls [x, y, half width, half depth], stacks; the switchyard with so many
 * rows of transformers and gantries; lines of pylons from there south to the city, `step` apart, `past` the border. The wall around it and what is built inside it: WORKS.
 */
export const POWERPLANT = {
  pad: 1420, grounds: 1200, // grounds: so far from its middle nobody has fields
  towers: { r: 124, height: 470, at: [[-880, -520], [-880, -170], [-880, 180], [-620, -370]] },
  halls: [[-120, -470, 300, 92], [640, -540, 200, 84]], stacks: { r: 27, height: 620, at: [[245, -560], [320, -560], [395, -560]] },
  yard: { at: [700, -60], hw: 230, hh: 270, rows: 3, each: 4 }, racks: [[-120, -340, 100]], tanks: [[-430, 330], [-560, 330]],
  lines: { from: [[520, 260], [760, 260]], step: 330, past: 1300 },
} satisfies Tuning;

/** When the line around the station has given way (sim/director/objectives.ts): so many machines within it at once (`many`, by difficulty) for `long` s. */
export const OUTER_LINE = { many: { story: 130, normal: 110, hard: 24 }, long: 2,
  // where no strike falls (sim/ward.ts): before the hall and beside the platforms until the line gives way, `inset` within it; the hall [half its width, from, to (y from its middle)] and the ground over the tracks `beside` them all night
  inset: 170, hall: [345, -26, 74], beside: 58 };

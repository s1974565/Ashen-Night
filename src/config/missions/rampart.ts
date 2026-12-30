import type { Tuning } from '../records.ts';
// Reedwater, a fortress on the edge of the high ground (sim/worldgen/rampart.ts): an outer and an inner wall from cliff to cliff, a terrace behind each, and the slope before them as the
// only way up. One place in two states: whole on the first night, on which the swarm breaks through (sim/director/rampart.ts), a wreck on the last (recipe.special.rampart.damage).
// Pieces of a wall are counted from the north gate, k 0, to the east; piece k stands at k × `each` rad from north.
const EACH = 0.64 / 6;

export const RAMPART = {
  middle: [0.5, 0.895], // share of the arena
  /**
   * r: of the outside of a wall; foot: how far before its crown the slope of its armour ends; each: rad a piece covers; reach: pieces to either side of the middle one; hh: half as thick as what stands in the way, thick: how far the wall itself stands out before that; height: from the ground outside to
   * the top; gates: pieces that stand open. The outer one's gates are where the roads cross it, and shut.
   */
  outer: { r: 2450, each: EACH, reach: 6, hh: 11, thick: 6, foot: 64, height: 166, style: 'rampart' },
  inner: { r: 1640, each: 0.16, reach: 7, hh: 11, thick: 6, foot: 34, height: 92, style: 'bulwark', gates: [-4, 0, 4] },
  /** Height of the ground behind the outer wall and behind the inner one, where the town lies; it is even with the land again `fade` south of the middle. Between cliffs `half` to each side. */
  terrace: { outer: -22, inner: 52, half: 1560, fade: [400, 1500] },
  way: 96, // an open gate is so wide to each side of its middle: the city shows through it
  parapet: 10, // so far a wall stands over the terrace behind it
  /**
   * One walks on top of every piece of a wall that stands and is shut: `over` the terrace, up from it between `ramp` [from, to] before its outside and as far as what holds everybody back.
   * rail: how far out that stands (its middle, `hh` thick to either side); brim: however wide somebody is, it lets the middle of them come so near: to the last of the brow, from where one looks and fires straight down
   * at whoever is at the foot of the wall. taper: beside a hole the top runs down to the slope within so far.
   */
  crown: { over: 3, ramp: [-60, -40], rail: 47, brim: 8, taper: 30 },
  /** Where a road climbs to a gate: `road` wide to each side, banks beside it. */
  ramp: { slope: 0.27, road: 66, bank: 0.55 },
  cliffs: { least: 236, r: [95, 135], out: 60 }, // along both sides, from the ends of the outer wall south; out: beyond the edge of the terrace
  open: 620, // nothing stands so far outside
  reeds: { n: 420, from: 2350, to: 3700, arc: 0.6 },
  lamp: 170, // so far behind the wall, at every end of a piece
  /**
   * The guns stand up on the walls, over the parapet, each `up` over the terrace: the great ones (DEFENCE.turrets.siege, `gunHp` hull) at these k in housings built into the wall (barbette: half as wide
   * and deep as they are there; drop: how far they reach down before it; step: the block behind one from which one jumps on top), small ones (EMPLACEMENTS.turret) on bastions
   * that stand out from every piece, about so far beside its middle: they keep `housing` from the middle of a housing and are `apart` from each other. ahead: of the middle of the wall, so that whoever walks to the brim has room, and no barrel the wall under
   * it. bastion: a round floor `r` wide and `thick`, `over` the parapet, on a bracket that goes `deep` down the wall, `half` as wide.
   */
  cannons: { outer: [-6, -4, -2, 2, 4, 6], inner: [-5.5, -1.9, 1.9, 5.5], back: 34, up: 58, step: { hw: 34, hh: 22, height: 30 } },
  gunHp: 9000,
  /**
   * A gun that was lost on the first night stands again on the last (sim/director/mounts.ts), with this share of its `hull` and without these of its plates (`gaps`). usual: which ones, where nobody knows how the first night went. cradle: those whose wall is
   * gone stand in the yard, `at` rad off the north and r from the middle, on a bed of girders.
   */
  patched: { hull: 0.5, gaps: [2, 5, 6], usual: ['great:0:-2', 'great:0:2', 'great:0:-4', 'great:1:-1.9'], cradle: { at: 0.262, r: 2050, hw: 84, hh: 78, height: 26 } },
  barbette: { hw: 80, hh: 74, drop: 160 },
  turrets: {
    beside: [-92, 92], ahead: 72, housing: 136, apart: 76,
    bastion: { r: 37, over: 2, thick: 11, deep: 84, half: 17 },
    ready: { outer: [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6], inner: [-6, -5, -2, -1, 1, 2, 5, 6] }
  }, // ready: the pieces with one of them on the first night, on which nobody expects much; by the last all have been set up
  /** One crew of the garrison behind each of these pieces: [type, beside, behind]. ranks: how those stand who have gone back to a place farther in, so many abreast. */
  crew: { pieces: [-3, -1, 0, 1, 3], posts: [['trooper', -50, 44], ['trooper', 0, 44], ['trooper', 50, 44]], ranks: { abreast: 3, apart: 80, deep: 40 } },
  /** What stands between the walls, [kind, style, rad off the north, r, half width, half depth, height]: it faces the wall. */
  yard: [
    ['warehouse', 'hangar', -0.52, 1990, 170, 96, 130], ['warehouse', 'hangar', 0.5, 1990, 170, 96, 130], ['warehouse', 'hangar', 0.72, 2010, 130, 90, 116],
    ['bunker', 'concrete', -0.2, 1900, 56, 44, 40], ['bunker', 'concrete', 0.2, 1900, 56, 44, 40], ['building', 'block', -0.32, 1905, 92, 46, 74], ['building', 'block', 0.32, 1905, 92, 46, 74],
    ['building', 'block', -0.72, 1960, 92, 46, 74], ['tank', 'fuel', -0.62, 2200, 40, 0, 62], ['tank', 'fuel', 0.62, 2215, 40, 0, 62],
  ],
  command: { t: 0.37, r: 1440, radius: 62, height: 430 }, // the tower one sees from everywhere
  depots: { t: [-0.42, -0.1, 0.1, 0.42], r: 2130, trucks: 3 },
  /** The town that was here before the walls: hamlets in ruins on the slope and at its foot, [rad off the north, r, radius]. */
  ruins: [[-0.3, 3280, 300], [0.27, 3420, 320], [0.02, 4080, 340], [-0.52, 4300, 330], [0.55, 4380, 330]],
  /** Where the swarm climbs out: at r from the middle, so many rad off the north. */
  heads: { r: 4180, at: [-0.34, -0.17, 0, 0.17, 0.34] },
  /**
   * How the first night begins (sim/director/prelude.ts), s of world.time: the player comes down in the village; the night stands still `at` s after its start until the calm is over, which lasts `calm` s from when they are at
   * the wall (no more than `near` behind its outside) or, wherever they are, from `most` on. again: how long it is for whoever has lost the night before.
   * strays: a few on their way to the wall `every` so many s, of whom the radio speaks `few` s after that. drill: `n` mites within `spread` of a place on the slope, r from the middle and no more than `within` rad off the north, on which the radio asks for a `strike`
   * `after` s on the wall; look: s the calm lasts at least once a strike has come down.
   */
  prelude: {
    at: 13, near: 150, most: 70, calm: 60, few: 4, again: 15,
    strays: { every: 11, send: { n: 6, over: 3, from: -0.3, to: 0.3, r: 4600, mix: { mite: 1 } } },
    drill: { strike: 'strafe', n: 16, r: 3345, spread: 85, within: 0.3, after: 12, look: 6 },
  },
  /**
   * The alarm as the mass shows on the horizon, s, one blow after the other: somebody sees it (seen), the people are to leave (flee), the sirens (surge), the great guns are to be manned (guns), and they swing and
   * open fire on what is still far out (fire). holds: the wall is as good as ever.
   */
  calls: { seen: 16.5, flee: 24, surge: 27.5, guns: 30.5, fire: 33, holds: 88 },
  /**
   * What the outer wall takes on the first night (sim/director/wallwear.ts), as shares of the hull of one piece: `ram` a charger that runs into it, `burst` a bomber that goes off at its foot,
   * `teeth` a second for each of those who gnaw at a third of it or press on them from no farther than `press`, by weight (ENEMIES mass, no more than `most`), and twice that for each once `pack` of them do; near: how close to it somebody leans on it. What a colossus takes: `cutters.cut`; the player's own
   * strikes: `own` in OBSTACLE_TUNING. The pieces within `hole` of the north gate stand where the crowd comes up and are its weak ones, they are patched on the last night: hull [theirs, that of the
   * others], × what such a wall has on other nights. cracks: what is left of the first one that is about to go when one hears of it; groans: from here on it is heard to give way; sheds: the harm at
   * which a third of a piece loses one more part of its armour, and at last of its crest.
   */
  wear: { ram: 0.0066, burst: 0.011, teeth: 0.000015, most: 3, near: 40, press: 200, pack: 10, hull: [0.6, 1.8], cracks: 0.45, groans: 0.4, sheds: [0.18, 0.36, 0.54, 0.75] },
  hole: 2,
  /**
   * What the swarm is after once it is over the wall: the shelter before the town (STRUCTURES.refuge). The night is lost with it. care: see DEFENCE.guard. yields: with so many stretches gone
   * nobody serves the guns of the outer wall any more, and with so many the garrison leaves the inner one as well, for its last stand `stand` north of the shelter, where a supply station waits: at three places, one ahead
   * and one `beside` it to each side, `back` of that and turned `turn` rad outward.
   */
  refuge: {
    kind: 'refuge' as const, height: 50, care: { guard: 0.018, warnAt: [0.75, 0.5, 0.25] },
    yields: { yard: 3, inner: 4 }, stand: 170, posts: { beside: 190, back: 60, turn: 0.5 },
    station: { life: 400, radius: 330 }, closed: 130
  },
  town: { r: 330, back: 130 }, // where people live: a circle its middle so far north of the town's; no strike falls there all night, nor within `closed` of the shelter
  /**
   * The slope of rubble where a piece fell: from so far behind the wall to so far before it. slabs: the large pieces of the wall that lie on it, with ground on their tops (sim/terrain/slabs.ts): one at
   * each of `rows` (behind the wall) by `cols` (beside the middle of the piece) but for `gaps` of them, moved by as much as `stray` [beside, back] and turned by `turn` rad; half: [least, most] of
   * their half width and half depth; proud: so high their middle stands over the slope, tilt: off its lie by at most; thick: how thick they are; lip: the ground rises to their edge from so far
   * outside to so far inside, so that nobody stumbles over it. road: where a road went through the gate, its paving lies in the middle, half as wide and deep. broken: a road ends so far inside the slope.
   */
  breach: { back: 150, ahead: 190, blend: 46, broken: 26,
    slabs: {
      rows: [52, -32, -114], cols: [-82, 0, 82], gaps: 2, stray: [12, 12], turn: 0.34,
      half: [[34, 46], [26, 36]], proud: [6, 11], tilt: 0.07, thick: 30, lip: [16, 4], road: [40, 34]
    } },
  /**
   * The colossi that come for the wall (sim/director/cutters.ts): the `first`, so many by difficulty, set off together at t s, one hears of them once one is `seen` from the middle; `after` s after one
   * has fallen and left fewer than `atOnce` another sets off, `most` in all and none in the `last` s of the night. Each burns into a piece of its own, one of the first of the lists `at` that still has any. beam: from `range` before the wall, `windup` s to get out of its way, `time` s it burns, `rest` s until the next; cut: the share of a piece's hull
   * that one shot takes; glow: s from the first round that bounces off one until somebody sees where they can be hurt. The radio asks for the `strike` on one that stands within `reach` of the player.
   */
  cutters: {
    enemy: 'colossus', strike: 'barrage', t: 104, first: { story: 5, normal: 5, hard: 8 }, atOnce: { story: 1, normal: 2, hard: 2 }, most: { story: 7, normal: 11, hard: 14 }, after: 10, last: 75, at: [[-2, 2], [-1, 0, 1], [-4, -3, 3, 4]], seen: 6200, cut: 0.45, glow: 5, reach: 1350,
    beam: { range: 1080, w: 110, windup: 4.5, time: 2.6, rest: 5, dps: 220 },
  },
  ram: { from: 380, back: 900 }, // a charger so near the wall runs straight at it and is thrown back so hard
  crash: {
    back: 260, near: 200, shove: 420, r: 260, damage: 90, others: 12, out: 80
  }, // around a piece that falls, so far out before it: it throws back who stands nearer than `near`; back: how far inside the inner gate everybody gathers; others: s until the other towns report
  /** The last night: how battered what still stands is (0..1), share of the buildings that are ruins, how many of the small guns on it still have a place to stand (`turrets`; with those on its rubble and on the inner wall 50, RINGS), craters and wrecks strewn about. */
  wrecked: { hull: [0.45, 1], houses: 0.5, turrets: 11, craters: 34, wrecks: 16, burnt: 26, fires: 15,
    /**
     * What people have set up where the wall is gone, in the time they had: makeshift barricades along the upper edge of the slope of rubble and along its foot, one fires over them; in `rows` [r from the middle, rad to each side of the north, how far they are shifted along it], each `long` with `gap`
     * between them, wide enough for everybody. pieces as in HASTY (config/missions/outskirts.ts). It holds nobody up for long.
     */
    barricades: {
      rows: [[2400, 0.25, 0], [2655, 0.23, 90]], long: 160, gap: 76,
      pieces: [['wall', 5, 'patch', { hh: [9, 12], h: [42, 54] }], ['wall', 2, 'junk', { hh: [10, 14], h: [36, 48] }], ['sandbag', 1]]
    },
  },
} satisfies Tuning;

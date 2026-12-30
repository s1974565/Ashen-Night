import type { Tuning } from '../records.ts';
// The breakthrough (MISSIONS.breach and the story's sixth night; sim/director/breach.ts, sim/worldgen/stronghold.ts): the three-line defence
// turned round. The swarm holds three walls, the player starts in the south and breaks through one after another to the large base
// behind them. An energy shield stands over every gate and the two furnaces right behind it: it has to be shot down first, then the way in is free and the furnaces can be hit. With both
// out that gate is taken and the panel of the roof over it comes down, while the others of its wall hold on under shields of their own. One is enough to go on.
// Smaller bases stand before each wall and pour out raids without end until they are broken or their field is won; what else comes, by the
// wall that stands, is `stages` in config/missions/campaign.ts. The player's side gets fresh machines from orbit all the time.
import { DEFENCE } from './defence.ts';
import { T, worded } from '../../text/index.ts';

const WIDTH = 4200, HEIGHT = 7800; // the player comes from the south (y = HEIGHT)
const START = 7130;

/** Dug in at every gate: the furnaces, seen through its shield. `away`: on the far side of the wall. */
const FEED = { furnace: { n: 2, ring: [214, 214], arc: 1.86, away: true } };
const GUNS = (count: number) => ({ mortar: { n: count, ring: [330, 390], arc: 1.6, away: true } });
const THORNS = (count: number) => ({ thorn: { n: count, ring: [190, 240], arc: 2.6 } });
const MINES = (count: number) => ({ mine: { n: count, ring: [130, 520], arc: 2 } });
const CLEAR = { step: 30, reach: 300 }; // what stands far out from a base looks for open ground so near by
const { gun: GUN, rocket: ROCKET, heavy: HEAVY } = DEFENCE.turrets;

export const BREACH = worded({
  arena: [WIDTH, HEIGHT],
  start: { x: WIDTH / 2, y: START }, // the middle of the first camp; the player starts at its rally point
  gate: DEFENCE.gate,
  furnace: 20000, // hull of each of the two at a gate
  shield: { r: 235, h: 230, back: 95 }, // over each gate (sim/shields.ts), its middle `back` behind the wall: over the opening and both furnaces, not over what stands guard before it
  /**
   * The vault over the pit (core/world/roof.ts, sim/roof.ts, render/roof.ts), a section for each wall, a panel of it on the furnaces of each gate, with which it comes down: it begins `behind` the wall, so that what guards a
   * gate stays in reach of strikes; only the first juts out `ahead` of its wall, over the shields of all its gates and farther than any blast on the open ground before it reaches, so that they have to be shot down from below. It breaks from `behind` the gate on
   * all the same. The last one ends at y `end`. An arch: its underside `foot` high `beyond` the sides of the arena, `rise` more in its middle, bulging by
   * `rough`; thick: from its back to its underside, least and most. torn: how far the line strays where two panels meet, over so many units; lip: how the edge of every section does: `arc` farther south at the sides than in the middle, and in waves [how far, over so much].
   * fall: s it cracks before it gives way; early: so much before that tanks, which are too slow for it, begin to leave where a massif will break through (at a gate: once no more than its last furnace holds it up); groans: s before that at which it is heard to crack again; `lands`: s from then until the first pieces are on the ground, speed: units/s at which that runs on over the panel from where it broke. crush: share of the full hull that
   * who lies under them then loses: the player's mech, a machine of theirs, a large one of the swarm's (small ones are gone; a pilot on foot dies); early: so near before that front they are hit already.
   * sky: how somewhere to come down beside it is looked for: in rings of `step`, up to `reach` away, open for `room` around. stun: s that
   * what stands under a panel is stunned as it falls. bursts: who is too tall for it and breaks through whatever still stands where they walk.
   */
  roof: {
    behind: 480, ahead: 500, end: -160, foot: 400, rise: 430, beyond: 420, rough: 90, thick: [90, 190], torn: { scale: 420, by: 420 }, lip: { arc: 210, waves: [[60, 410], [35, 173]] }, sky: { step: 60, reach: 3600, room: 90 }, stun: 2.5, bursts: ['massif'],
    fall: { cracks: 7, groans: [4.8, 2.8, 1.2], lands: 3, early: 8, speed: 950 }, crush: { mech: 0.8, ally: 0.7, large: 0.5, early: 14 },
  },
  /** Colossi come by a clock of their own: the first `begin` s into the night, then every `every` s in these `turns`, two together now and then, well apart from each other, and no more than `most` at once, by level. As the massifs come `escort` come beside them, if none is left on the field; none sets off after that while a massif is about; once the last of these has fallen it begins anew, by `late`: sooner, more of them and more often until the base is gone. `last`: the same with the last assault, until all of that is out. */
  colossi: { begin: 30, every: 40, most: { story: 2, normal: 3, hard: 4 }, turns: [2, 1, 1], escort: 1,
    late: { begin: 10, every: 25, most: { story: 4, normal: 5, hard: 6 }, turns: [3, 2, 2] },
    last: { begin: 18, every: 25, most: { story: 4, normal: 5, hard: 6 }, turns: [3, 2, 2] } },
  headStart: 850, // the swarm climbs out this far behind the wall that stands
  /**
   * From the outside in: y of the wall, its `gates` {name (as one comes at them), x, force (a garrison, GARRISON)}, `dividers` as in
   * DEFENCE.lines, shield: strength of the one over each of its gates, bases: [x, y, size] in the field before it.
   */
  lines: [
    {
      y: 5900, shield: 15000, dividers: [[1410, 6200], [2790, 6200]], bases: [[1410, 6620, 'small'], [2790, 6620, 'small']] satisfies [number, number, string][],
      gates: [
        { x: 720, force: { ...FEED, ...MINES(26), ...THORNS(1) } },
        { x: 2100, force: { ...FEED, ...THORNS(4) } },
        { x: 3480, force: { ...FEED, ...GUNS(3), ...THORNS(1) } },
      ],
    },
    {
      y: 4250, shield: 17000, dividers: [[2100, 4600]], bases: [[2100, 5080, 'medium'], [520, 5050, 'small']] satisfies [number, number, string][],
      gates: [
        { x: 1190, force: { ...FEED, ...THORNS(3), ...GUNS(2) } },
        { x: 3010, force: { ...FEED, ...MINES(22), ...GUNS(2), ...THORNS(1) } },
      ],
    },
    {
      y: 2600, shield: 19000, dividers: [], bases: [[900, 3450, 'medium'], [3300, 3450, 'medium']] satisfies [number, number, string][],
      gates: [{ x: 2100, force: { ...FEED, ...THORNS(4), ...GUNS(3), ...MINES(18) } }],
    },
  ],
  base: { x: 2100, y: 1000, size: 'large' },
  baseHeads: [[490, 800], [3710, 800], [2100, 200]], // where the swarm climbs out once every wall is down
  /**
   * What the bases here are otherwise than elsewhere (BASES.sizes). tough: × the hull of the core; raids: without limit, the first one `raidAfter` s after their field is reached.
   * The great furnaces of the large one stand outside its shield, before it and to both sides, and it lives off them: each that goes out takes the share `takes` of its full strength along. What it has lost never comes back (`mends`).
   */
  sizes: {
    small: { tough: 12, raid: { size: 70, every: [16, 24] }, reward: { salvage: 4, cooldownCut: 0.1 } },
    medium: { tough: 12, raid: { size: 110, every: [17, 25] }, reward: { salvage: 8, cooldownCut: 0.15 } },
    large: {
      core: { hp: 20 }, shield: { r: 440, h: 400, hp: 1000000, mends: false }, takes: 0.3, raid: { size: 220, every: [12, 18] },
      defences: {
        greatfurnace: { n: 3, ring: [590, 640], arc: 3.9, room: CLEAR }, mortar: { n: 5, ring: [250, 330] },
        thorn: { n: 9, ring: [500, 720], room: CLEAR }, mine: { n: 40, ring: [660, 1080] }
      },
    },
  },
  raidAfter: [4, 12],
  press: [20, 32], // s into the night until the first assault and the first group of big machines (MISSIONS stages)
  /**
   * Squads for the push, dropped at the rally point. They push on by themselves (ALLY_AI.push), only those the player calls follow. atOnce: how many of them there are at most, by the gates that are open: [gates, squads].
   * The first ones come down `first` s into the night; from then on the next follows from the reserve each time as many machines of theirs are missing as one holds; that holds `charges` here, by level, and another is ready every `refill` s (elsewhere RESERVES). tanks: fewer of the player's tanks than `keep` ([walls broken, tanks]) stand: a squad from the reserve brings along those that are missing, `atOnce` at most, out of a stock of their own that holds `charges`, one more every `refill` s. What is in one has nothing to do with
   * the player's upgrades.
   */
  squads: {
    first: 6, charges: { story: 7, normal: 7, hard: 5 }, refill: 30,
    tanks: { keep: [[0, 3], [2, 5]], atOnce: 2, charges: 4, refill: 60 }, atOnce: [[0, 4], [1, 5]],
    squad: { force: { trooper: 16, launcher: 4, walker: 2 }, pods: 4, mode: 'push' as const }
  },
  guns: { // of the kinds of DEFENCE.turrets, but with barrels that reach the next wall and what comes out before it: they lob their rounds over the edges of the terraces. speed, spread: as in STRIKE_RULES.sentry; fall: units/s²
    gun: { ...GUN, range: 1950, speed: 2600, fall: 2600, spread: 0.018 },
    rocket: { ...ROCKET, range: 1950, rocketSpeed: 1100, fall: 1000, spread: 0.018 },
    heavy: { ...HEAVY, range: 2100, rocketSpeed: 1150, fall: 1050, spread: 0.014 },
  },
  lastRounds: 75, // s of fire that each of them has left once the large base has fallen; until then nobody counts. Empty ones stay, and a supply station fills them (as in POSITIONS)
  /**
   * What the player's side sets up where it stands: the first where it starts, then one for each wall, in every gate of it that opens.
   * [.., dx, dy] from the middle of that gate (dy < 0: toward the enemy): guns (`guns`), crew, and barricades [dx, dy, length].
   */
  camps: [
    {
      turrets: [['gun', -130, -150], ['gun', 130, -150], ['rocket', 0, -60]],
      crew: [['trooper', -60, -190], ['trooper', 60, -190], ['launcher', -40, -100], ['launcher', 40, -100]],
      barricades: [[-140, -230, 162], [140, -230, 162]],
    },
    {
      turrets: [['gun', -130, -180], ['gun', 130, -180], ['rocket', -70, -80], ['rocket', 70, -80]],
      crew: [['trooper', -90, -205], ['trooper', -30, -200], ['trooper', 30, -200], ['trooper', 90, -205], ['launcher', -40, -110], ['launcher', 40, -110], ['walker', 0, -140]],
      barricades: [[-140, -250, 162], [140, -250, 162], [0, -330, 108]],
    },
    {
      turrets: [['gun', -150, -190], ['gun', -80, -190], ['gun', 80, -190], ['gun', 150, -190], ['rocket', -70, -80], ['rocket', 70, -80], ['heavy', 0, -50]],
      crew: [['trooper', -120, -215], ['trooper', -50, -210], ['trooper', 0, -205], ['trooper', 50, -210], ['trooper', 120, -215],
        ['launcher', -110, -110], ['launcher', 0, -110], ['launcher', 110, -110], ['walker', -50, -145], ['walker', 50, -145]],
      barricades: [[-140, -250, 162], [140, -250, 162], [0, -340, 162]],
    },
    {
      turrets: [['gun', -145, -190], ['gun', -75, -195], ['gun', 0, -255], ['gun', 75, -195], ['gun', 145, -190], ['rocket', -150, -95], ['rocket', 150, -95],
        ['gun', -300, -270], ['gun', 300, -270], ['rocket', -235, -120], ['rocket', 235, -120], // out to both sides, over the way to the base
        ['heavy', -100, 20], ['heavy', 0, 0], ['heavy', 100, 20]],
      crew: [['trooper', -120, -215], ['trooper', -80, -215], ['trooper', -40, -210], ['trooper', 40, -210], ['trooper', 80, -215], ['trooper', 120, -215],
        ['launcher', -130, -130], ['launcher', -70, -120], ['launcher', 70, -120], ['launcher', 130, -130], ['walker', -60, -155], ['walker', 60, -155]],
      barricades: [[-140, -250, 162], [140, -250, 162], [0, -340, 162]],
      tanks: 2,
    },
  ],
  tank: 'tank', // the heavy one: a carrier brings one to every gate that opens, or as many as the `tanks` of its camp
  tankAtStart: { after: 2.7, beside: [230, -230] }, // and two more that stay with the player: s into the night until their carriers set out (the ship is in its place by then, OPENING.jump), units to the right of the player where each comes down
  /** A camp is lost with `full` machines of the swarm within `r` of its middle, or a giant whose body comes that close (`giant`), and won back after `calm` s with `clear` at most; looked at every `every` s (sim/director/camps.ts). */
  hold: { r: 350, full: 40, clear: 15, giant: 80, calm: 6, every: 0.5 },
  rally: 170, // the place reinforcements drop, this far behind the middle of a camp
  station: { radius: 190, life: 60 }, // the supplies of a gate that has just opened, smaller than one that is called
  lull: 12, // s without new machines after a line has fallen, then the assault that answers it
  // a field that holds the player up for long wears the swarm out, too little to notice: `after` s before the same wall or base its assaults and surges
  // lose the share `step`, and as much again every `every` s, `most` in all
  wane: { after: 240, every: 60, step: 0.1, most: 0.3 },
  reward: { reinforce: 2, cooldownCut: 0.25, salvage: 8 }, // for each line
  scream: { after: 4.2, answer: 16, hold: 12 }, // s after the large base fell until something cries out below and until others answer; s that the last horde waits for it
  touch: 0.5, // s between two sparks of a screen the player leans on
  score: { line: 1500, base: 5000, dawn: 2000, par: 900, perSecond: 6 }, // perSecond: for each one the base fell before `par`
} satisfies Tuning, () => T.breach);

/**
 * The ground of it all: an open-pit mine of the company's (sim/worldgen/pit.ts; its measures are PIT). It goes down from the first camp to the large base,
 * which sits before the mouth of the mine. growth: how far the swarm has taken it over (sim/worldgen/growth.ts): by y, more of it around `spots` [x, y, r, how much]. floor: [y, height] of the ground, level where there are gates, camps and bases; rim: height of its edge;
 * hauls: a road from the rim down to the floor along a side, from [y, height] to [y, height]; track: where it went on over the floor, worn into the ground and lost under the ash here and there; bays: dug `deep` into a side around `at`, half their length
 * and what was left there; shelves: benches
 * `up` above the floor, from `from` to `to` outside the arena, each with an excavator turned by `turn` from straight outward.
 */
const PIT_SITE = {
  floor: [[0, 0], [1480, 2], [2280, 214], [2900, 220], [3180, 296], [3680, 304], [4000, 390], [4560, 398], [4860, 480], [5320, 488], [5640, 574], [6300, 584], [7000, 768], [HEIGHT, 780]],
  rim: 1330,
  hauls: [{ side: 'w', from: [7500, 1290], to: [2150, 190] }],
  track: [[60, 6890], [420, 6960], [1250, 7060], [1900, 7010], [2230, 6700], [2120, 6330], [2100, 6080]],
  bays: [
    { side: 'n', at: WIDTH / 2, half: 900, deep: 800, corner: 90, kind: 'mouth' },
    { side: 'e', at: 2110, half: 250, deep: 270, kind: 'graveyard' },
    { side: 'w', at: 3180, half: 330, deep: 290, kind: 'crusher' },
    { side: 'w', at: 4980, half: 400, deep: 320, kind: 'crusher' },
    { side: 'e', at: 6480, half: 790, deep: 520, kind: 'excavator' },
    { side: 'w', at: 6680, half: 310, deep: 260, kind: 'yard' },
  ],
  shelves: [{ side: 'e', at: 3980, half: 760, from: 380, to: 940, up: 640, turn: -1.7 }],
  growth: {
    depth: [[0, 1], [2300, 0.97], [3000, 0.78], [4250, 0.56], [5200, 0.36], [5900, 0.18], [6300, 0.05], [6800, 0]],
    spots: [...BREACH.lines.flatMap(({ y, gates, bases }) => [
      ...gates.map((gate) => [gate.x, y - 60, 430, 0.4]),
      ...bases.map(([x, y0, size]) => [x, y0, size === 'small' ? 330 : 560, 0.55])
    ])],
  },
};
/** Spoil heaps along the sides, [x, y, r, h]. */
const SPOIL = [[270, 6190, 170, 40], [3950, 6560, 190, 46], [3860, 6330, 120, 26], [240, 5330, 150, 36], [3960, 5420, 150, 34], [330, 4640, 130, 26], [3890, 3860, 170, 40],
  [250, 3760, 160, 38], [420, 3890, 100, 20], [3960, 2960, 180, 44], [300, 2060, 200, 46], [520, 1880, 120, 24], [3880, 2120, 170, 38], [330, 420, 190, 42], [3800, 560, 210, 48], [3590, 380, 120, 22]];

const at = (x: number, y: number) => [x / WIDTH, y / HEIGHT];
const { base, lines: walls } = BREACH, HOME = BREACH.start.y + BREACH.rally;

/** Names the camp whose middle is (x, y): what worldgen lays ready for it (obstacles with `camp`) and the sim sets up. */
export const campAt = (x: number, y: number) => `${Math.round(x)}:${Math.round(y)}`;

/** What worldgen builds it from (a recipe like the nights'). */
export const BREACH_RECIPE = worded({
  biome: 'hive', place: 'pit', weather: { kind: 'ash', intensity: 0.8 }, time: 'dusk', country: false, poles: false,
  anchors: { player: at(WIDTH / 2, HOME), bossSpawn: at(WIDTH / 2, 200),
    bases: [[base.x, base.y, base.size] as [number, number, string], ...walls.flatMap(({ bases }) => bases)].map(([x, y, size]) => [...at(x, y), size]) },
  relief: { amp: 13 },
  apart: true, // no road leads here any more, from the capital least of all
  // two cuts through the wall of the pit, to both sides of the last base, and how far each turns off (rad): the giants' ways, one for each, from far out where nobody goes
  valleys: [['w', 0.185, 0.3], ['e', 0.15, -0.22]],
  special: { stronghold: BREACH, pit: PIT_SITE, slag: SPOIL.map(([x, y, radius, height]) => [...at(x, y), radius, height]) },
  water: { lakes: 0, rivers: 0 },
}, () => T.maps.breach);

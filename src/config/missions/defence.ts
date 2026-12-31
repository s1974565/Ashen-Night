import type { Tuning } from '../records.ts';
// The defence of the dam (MISSIONS.defence and the story's third night; sim/director/defence.ts, sim/worldgen/{valley,stronghold}.ts). A river valley leads up to the great
// dam that holds the city's water. Where it is narrow stand the city's flood doors, built against the water and shut against the swarm tonight: two at its mouth, where
// the river parts round a rock, one at the narrows and one before the dam. When a door breaks its whole line is given up and everybody falls back to the next; behind the
// last stands the control tower of the dam, which must see the dawn.
import { T, worded } from '../../text/index.ts';
import { GATLING_TURRET, ROCKET_TURRET, SIEGE_GUN } from '../turrets.ts';

const PLATES = { n: 4, over: 3, share: 0.5 };
const WIDTH = 3600, HEIGHT = 5700; // the enemy comes up the valley from the north (y = 0)

const defenceWords = () => ({ ...T.defence, turrets: { ...T.defence.turrets, ...T.calledTurrets } });

export const DEFENCE = worded({
  arena: [WIDTH, HEIGHT],
  gate: { half: 150, thick: 16, clear: 330 }, // half its width, where a gate has none of its own; how thick it is; open ground around it
  rallied: 420, // whoever is this close to the place to fall back to has arrived
  gather: 60, rank: 40, // crew without a post of its own waits this far apart in reserve; a second rank stands so far behind the first, where more of them come than there are posts
  /**
   * One row per line: hp of a gate; `gates` {x, y of its middle, half its width, rot (rad that its opening is
   * turned from west to east), head [x, y] (where machines climb out that come for it)}, and at every gate its `turrets` and `crew` [kind, along it, behind it].
   */
  lines: [
    {
      hp: 9700,
      gates: [{ x: 1200, y: 1660, half: 160, rot: 0.1, head: [1560, 420] }, { x: 2560, y: 1830, half: 125, rot: -0.3, head: [2330, 560] }],
      turrets: [['gun', -100, 14], ['gun', 100, 14]],
      crew: [['trooper', -60, 14], ['trooper', 60, 14], ['launcher', -30, 60], ['launcher', 30, 60]],
    },
    {
      hp: 17300,
      gates: [{ x: 2230, y: 3190, half: 150, rot: 0.34, head: [1760, 2230] }],
      turrets: [['gun', -120, 14], ['gun', 120, 14], ['rocket', 0, 74]],
      crew: [['trooper', -80, 14], ['trooper', 0, 14], ['trooper', 80, 14], ['launcher', -60, 60], ['launcher', 60, 60]],
    },
    {
      hp: 30200,
      gates: [{ x: 1480, y: 4480, half: 175, rot: -0.24, head: [1960, 3640] }],
      turrets: [['gun', -105, 14], ['gun', 105, 14], ['rocket', 0, 76]],
      crew: [
        ['trooper', -110, 14], ['trooper', -40, 14], ['trooper', 0, 14], ['trooper', 40, 14], ['trooper', 110, 14],
        ['launcher', -50, 60], ['launcher', 50, 60],
      ],
    },
  ],
  /**
   * A flood door is a barrage: steel leaves let down onto a sill between piers, a service bridge over them, and to both sides, against the rock, a hill that falls off sheer toward the enemy and
   * that one walks up from behind. `deck` [front edge, back edge] behind its line, `over` the ground behind it (and a step of the valley more over that before it: no jump gets there), its `rail`; the hills are `hill.wide` across, their tops reach as far back as `crest`, their feet `back` behind that. ramp: the way up a hill for whoever walks or drives: it begins `from` beside the opening and is `wide`, then come, past a kerb, `stair` for people on foot; where the river is at the foot of the hill the ramp goes on down to its bed. lip: so close to the edge one can walk. rally: where new machines do and whoever falls back gathers, so far beside the opening and behind it; waits: where its crew stands by while the door is still open, so far behind the bridge and from `beside` the opening on, `clear` short of the end of the hill.
   */
  barrage: {
    deck: [0, 92], over: 100, rail: 10, lip: 12, hill: { wide: 125, crest: 104, back: 330 },
    ramp: { from: 46, wide: 64, kerb: 4, stair: 14 }, rally: [84, 480],
    waits: { behind: 190, beside: 20, clear: 40 }
  },
  core: {
    kind: 'relay', x: 1840, y: 5240, hp: 11700, radius: 60, rally: 130, crew: [],
    turrets: [['gun', -90, -110], ['gun', 90, -110], ['gun', -130, 40], ['gun', 130, 40]],
  },
  turrets: {
    // spared: the swarm leaves them alone, so their hull only counts against the player's own strikes. plates: what stands around each, `n` over so many rad of its front, with this share of its hull (sim/combat/plates.ts)
    gun: { ...GATLING_TURRET, spared: true, plates: PLATES },
    rocket: { ...ROCKET_TURRET, spared: true, plates: PLATES },
    siege: SIEGE_GUN,
  },
  guard: 0.025, // a gate or the core loses at most this share of its hp a second, however many are at it: its fall can be seen coming
  warnAt: [0.5, 0.25], // shares of a gate's hp at which the player is told
  /**
   * Falling back from each line is a run for the next door, which stands open until then and shows the time that is left: `time` s (per line: the run from its far end, without a dash, and half of that
   * again; before the core there is no door). It comes down in the last `shut` s of them, but no farther than `half` of its way (render: a tall machine still walks under it) as long as the player or a machine of
   * ours that is on its way in is not `inside` behind it; meanwhile `leak` machines of the swarm a second, none higher than `under`, slip in below. Then it slams, in `slam` s. The machines hold it up no
   * longer than `patience` s once the player is in. With everybody inside sooner it comes down right away.
   */
  fallBack: { time: [17, 15, 10], inside: 130, shut: 3, half: 0.5, slam: 0.35, patience: 8, leak: 5, under: 60, reinforce: 1, cooldownCut: 0.3 },
  lean: 0.55, // share of all that comes that takes the way to the gate nearest to the player; the rest is spread evenly
  score: { line: 1500, dawn: 3000 }, // for each line never lost, and for seeing the dawn
} satisfies Tuning, defenceWords);

const at = (x: number, y: number) => [x / WIDTH, y / HEIGHT];

/** The ground of it all (sim/worldgen/valley.ts). */
const DAM_VALLEY = {
  /** Where there is floor: ways [x, y, half its width] from point to point, and the rocks left standing in it, [x, y, r] likewise. */
  ways: [
    [[1900, -1700, 700], [1830, -500, 820], [1800, 420, 1060], [1810, 900, 820]], // the mouth, wide and open
    [[1330, 900, 480], [1230, 1360, 350], [1200, 1660, 310], [1200, 1960, 340], [1500, 2420, 420]], // west of the rock
    [[2300, 900, 420], [2520, 1500, 300], [2560, 1830, 275], [2560, 2100, 310], [2230, 2430, 380]], // east of it
    [[1700, 2430, 460], [2060, 2620, 430], [2300, 2900, 350], [2230, 3190, 300], [2130, 3480, 350], [1930, 3820, 480]], // the narrows
    [
      [1930, 3820, 480], [1660, 4120, 420], [1500, 4300, 350], [1480, 4480, 325], [1510, 4700, 360],
      [1760, 5080, 560], [1830, 5330, 620], [1800, 6600, 820]
    ], // down to the bowl under the dam
  ],
  rocks: [[[1890, 1330, 130], [1870, 1700, 260], [1890, 1990, 170]]], // the one that parts the river
  gullies: [
    [2700, 2560, 4300, 2280, 150], [900, 3560, -900, 3180, 170], [700, 560, -900, 200, 210],
    [2300, 4240, 4200, 4050, 130]
  ], // side valleys [x, y, x, y, half], over which the walls are low
  step: 46, // so much higher lies the floor behind every line of doors: that is what they hold back
  /** The river, up from where the ground of the field ends to the basin under the dam, [x, y, half its width]: as wide as its doors. It goes through the middle of every one of them, straight (`door`: [line, gate]). */
  rivers: [
    [[1924, -1400, 165], [1700, -600, 165], [1980, 100, 165], [1600, 700, 165], [1290, 1180, 165], { door: [0, 0] }, [1270, 2100, 165], [1640, 2440, 165], [2060, 2600, 165], [2330, 2840, 160], { door: [1, 0] },
      [2050, 3640, 165], [1960, 3900, 165], [1640, 4120, 165], { door: [2, 0] }, [1450, 4920, 165], [1430, 5200, 165], [1500, 5420, 220], [1660, 5620, 420], [1790, 5800, 700], [1800, 6000, 780], [1800, 6260, 800]],
    [[1900, 240, 120], [2200, 760, 130], [2470, 1360, 130], { door: [0, 1] }, [2520, 2180, 130], [2300, 2480, 130], [2030, 2590, 120]],
  ],
  /** And on from there to the horizon, in a few long bends, the first the way it leaves the field. */
  outflow: [
    [1924, -1400, 165], [2500, -3700, 175], [1900, -8000, 195], [-900, -14500, 230], [-3600, -23500, 270],
    [-2500, -37000, 330], [6000, -60000, 420], [14000, -100000, 550], [2000, -170000, 700],
    [-30000, -280000, 900]
  ],
  /** The lake that the dam holds: its level, and its middle line [x, y, half its width] from the arch up between the mountains. */
  lake: { level: 3320, line: [[1800, 6370, 2630], [1800, 7250, 2640], [2010, 8150, 2280], [2300, 9450, 1660], [2670, 10800, 1090], [2710, 12200, 480], [2740, 12800, 50]] },
  dam: { x: 1800, y: 6320 }, // the middle of its foot
} satisfies Tuning;

/** The same place on the story's night there: nobody ever thought of putting a gun at a dam, so machines alone hold it, light ones: the tanks are built later (night 6). The crew of each line, as above; its doors and the core lose their hull far more slowly, for far more comes at them (MISSIONS 4). */
const row = (kind: string, offset: number, ...places: number[]) => places.map((place): [string, number, number] => [kind, place, offset]);
const CREWS = [
  [...row('trooper', 14, -108, -54, 0, 54, 108), ...row('launcher', 58, -72, 0, 72)],
  [...row('trooper', 14, -125, -75, -25, 25, 75, 125), ...row('launcher', 58, -105, -38, 38, 105), ...row('walker', 78, -128, 128)],
  [...row('trooper', 14, -150, -100, -50, 0, 50, 100, 150), ...row('launcher', 58, -130, -78, -26, 26, 78, 130), ...row('walker', 82, -152, -104, 104, 152)],
];
const unarmed = <Site extends { turrets: unknown }>({ turrets, ...place }: Site) => place;
const DAM = worded({ ...DEFENCE, guard: 0.0055, core: unarmed(DEFENCE.core), lines: DEFENCE.lines.map((line, index) => ({ ...unarmed(line), crew: CREWS[index] })) }, defenceWords);

/** What worldgen builds it from (a recipe like the nights'). */
export const DEFENCE_RECIPE = worded({
  biome: 'frost', place: 'valley', weather: { kind: 'snow', intensity: 0.2, open: true }, time: 'night', country: false, poles: false,
  anchors: { player: at(1060, 2230) /* on the dry bank behind the first gate */, bossSpawn: at(WIDTH / 2, 200) },
  relief: { amp: 7 },
  special: { stronghold: DEFENCE, valley: DAM_VALLEY },
  valleys: [['n', 0.51]], // open to the horizon: the giant's way
  water: { lakes: 0, rivers: 0 },
}, () => T.maps.defence);
export const DAM_RECIPE = worded({ ...DEFENCE_RECIPE, special: { ...DEFENCE_RECIPE.special, stronghold: DAM } }, () => T.maps.defence);

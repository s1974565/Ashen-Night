// The breakthrough (MISSIONS.breach and the story's sixth night; sim/director/breach.js, sim/worldgen/stronghold.js): the three-line defence
// turned round. The swarm holds three walls, the player starts in the south and breaks through one after another to the large base
// behind them. Every gate is shut by a screen that two furnaces right behind it feed: put out both and that gate opens, while the
// others of its wall stay shut until theirs are out. One open gate is enough to go on.
// Smaller bases stand before each wall and pour out raids without end until they are broken or their field is won; what else comes, by the
// wall that stands, is `stages` in missions.js. The player's side gets fresh machines from orbit all the time.
import { DEFENCE } from './defence.js';
import { T, worded } from '../text/index.js';

const W = 4200, H = 7800; // the player comes from the south (y = H)
const START = 7130;

/** Dug in at every gate: the furnaces, seen through its screen. `away`: on the far side of the wall. */
const FEED = { furnace: { n: 2, ring: [214, 214], arc: 1.86, away: true } };
const GUNS = (n) => ({ mortar: { n, ring: [330, 390], arc: 1.6, away: true } });
const THORNS = (n) => ({ thorn: { n, ring: [190, 240], arc: 2.6 } });
const MINES = (n) => ({ mine: { n, ring: [130, 520], arc: 2 } });

export const BREACH = worded({
  arena: [W, H],
  start: { x: W / 2, y: START }, // the middle of the first camp; the player starts at its rally point
  gate: DEFENCE.gate,
  headStart: 850, // the swarm climbs out this far behind the wall that stands
  /**
   * From the outside in: y of the wall, its `gates` {name (it tells what waits there), x, force (a garrison, GARRISON)}, `dividers` as in
   * DEFENCE.lines, tough: × the hull of its furnaces (one fully upgraded airstrike takes about a third of a gate's), bases: [x, y, size] in the field before it.
   */
  lines: [
    {
      y: 5900, tough: 8, dividers: [[1410, 6200], [2790, 6200]], bases: [[1410, 6620, 'small'], [2790, 6620, 'small']],
      gates: [
        { x: 720, force: { ...FEED, ...MINES(26), ...THORNS(1) } },
        { x: 2100, force: { ...FEED, ...THORNS(4) } },
        { x: 3480, force: { ...FEED, ...GUNS(3), ...THORNS(1) } },
      ],
    },
    {
      y: 4250, tough: 9, dividers: [[2100, 4600]], bases: [[2100, 5080, 'medium'], [520, 5050, 'small']],
      gates: [
        { x: 1190, force: { ...FEED, ...THORNS(3), ...GUNS(2) } },
        { x: 3010, force: { ...FEED, ...MINES(22), ...GUNS(2), ...THORNS(1) } },
      ],
    },
    {
      y: 2600, tough: 10, dividers: [], bases: [[900, 3450, 'medium'], [3300, 3450, 'medium']],
      gates: [{ x: 2100, force: { ...FEED, ...THORNS(4), ...GUNS(3), ...MINES(18) } }],
    },
  ],
  base: { x: 2100, y: 1000, size: 'large' },
  baseHeads: [[490, 800], [3710, 800], [2100, 200]], // where the swarm climbs out once every wall is down
  /** What the bases here are otherwise than elsewhere (BASES.sizes). tough: × the hull of core and furnaces; raids: without limit, the first one `raidAfter` s after their field is reached. */
  sizes: {
    small: { tough: 12, raid: { size: 70, every: [16, 24] }, reward: { salvage: 4, cooldownCut: 0.1 } },
    medium: { tough: 12, raid: { size: 110, every: [17, 25] }, reward: { salvage: 8, cooldownCut: 0.15 } },
    large: { tough: 4, raid: { size: 150, every: [18, 26] } },
  },
  raidAfter: [4, 12],
  press: [20, 32], // s into the night until the first assault and the first group of big machines (MISSIONS stages)
  /**
   * Fresh machines from orbit, dropped by the squad strike's pods at the rally point: the first after `first` s, then every `every` s. They
   * push on by themselves (ALLY_AI.push) and only those the player calls follow. By the walls that have fallen: who comes, in how many
   * pods, and `most`, the machines on the push at once: no drop while there are so many.
   */
  drop: {
    first: 6, every: 26,
    waves: [
      { force: { trooper: 14, launcher: 4, walker: 2 }, pods: 4, most: 56 },
      { force: { trooper: 17, launcher: 5, walker: 3 }, pods: 5, most: 78 },
      { force: { trooper: 20, launcher: 7, walker: 4 }, pods: 6, most: 100 },
      { force: { trooper: 28, launcher: 10, walker: 6 }, pods: 8, most: 140 },
    ],
  },
  /**
   * What the player's side sets up where it stands, by the walls that have fallen (the first where it starts, the others in the gate it broke
   * through), [.., dx, dy] from the middle of that gate (dy < 0: toward the enemy): guns (DEFENCE.turrets), crew, and barricades [dx, dy, length].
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
      turrets: [['gun', -150, -190], ['gun', -80, -190], ['gun', 80, -190], ['gun', 150, -190], ['rocket', -120, -90], ['rocket', 120, -90],
        ['heavy', -110, 20], ['heavy', -40, -50], ['heavy', 40, -50], ['heavy', 110, 20]],
      crew: [['trooper', -120, -215], ['trooper', -80, -215], ['trooper', -40, -210], ['trooper', 40, -210], ['trooper', 80, -215], ['trooper', 120, -215],
        ['launcher', -130, -130], ['launcher', -70, -120], ['launcher', 70, -120], ['launcher', 130, -130], ['walker', -60, -155], ['walker', 60, -155]],
      barricades: [[-140, -250, 162], [140, -250, 162], [0, -340, 162]],
    },
  ],
  tank: 'tank', // the heavy one: a carrier brings a single one for every wall that falls
  rally: 170, // the place reinforcements drop, this far behind the middle of a camp
  station: { radius: 190, life: 60 }, // the supplies of a new camp, smaller than one that is called
  lull: 12, // s without new machines after a line has fallen, then the assault that answers it
  reward: { reinforce: 2, cooldownCut: 0.25, salvage: 8 }, // for each line
  touch: 0.5, // s between two sparks of a screen the player leans on
  score: { line: 1500, base: 5000, dawn: 2000, par: 900, perSecond: 6 }, // perSecond: for each one the base fell before `par`
}, () => T.breach);

const at = (x, y) => [x / W, y / H];
const { base, lines: walls } = BREACH, HOME = BREACH.start.y + BREACH.rally;

/** Names the camp whose middle is (x, y): what worldgen lays ready for it (obstacles with `camp`) and the sim sets up. */
export const campAt = (x, y) => `${Math.round(x)}:${Math.round(y)}`;

/** What worldgen builds it from (a recipe like the nights'). */
export const BREACH_RECIPE = worded({
  biome: 'hive', weather: { kind: 'ash', intensity: 0.45 }, time: 'night', country: false, poles: false,
  anchors: { player: at(W / 2, HOME), bossSpawn: at(W / 2, 200),
    bases: [[base.x, base.y, base.size], ...walls.flatMap(({ bases }) => bases)].map(([x, y, size]) => [...at(x, y), size]) },
  relief: { amp: 10 },
  roads: [{ kind: 'dirt', exit: 's', via: [at(W / 2, HOME)], to: at(W / 2, walls[0].y + 200) }],
  valleys: [['n', 0.5]], // behind the base: the giant's way
  special: { stronghold: BREACH },
  water: { lakes: 0, rivers: 0 },
}, () => T.maps.breach);

// The breakthrough (MISSIONS.breach and the story's sixth night; sim/director/breach.js, sim/worldgen/stronghold.js): the three-line defence
// turned round. The swarm holds three walls, the player starts in the south and breaks through one after another to the large base
// behind them. Every gate is shut by a screen that two furnaces right behind it feed: put out both of one gate and its whole line gives way.
import { DEFENCE } from './defence.js';
import { T, worded } from '../text/index.js';

const W = 3600, H = 6500; // the player comes from the south (y = H)

/** Dug in at every gate: the furnaces, seen through its screen. `away`: on the far side of the wall. */
const FEED = { furnace: { n: 2, ring: [214, 214], arc: 1.86, away: true } };
const GUNS = (n) => ({ mortar: { n, ring: [330, 390], arc: 1.6, away: true } });
const THORNS = (n) => ({ thorn: { n, ring: [190, 240], arc: 2.6 } });
const MINES = (n) => ({ mine: { n, ring: [130, 520], arc: 2 } });

export const BREACH = worded({
  arena: [W, H],
  start: 6100, // y of the player's start
  gate: DEFENCE.gate,
  headStart: 850, // the swarm climbs out this far behind the wall that stands
  /**
   * From the outside in: y of the wall, its `gates` {name (it tells what waits there), x, force (a garrison, GARRISON)}, `dividers` as in
   * DEFENCE.lines, counter: the assault that answers its fall.
   */
  lines: [
    {
      y: 4900, counter: 340, dividers: [[1210, 5200], [2390, 5200]],
      gates: [
        { x: 620, force: { ...FEED, ...MINES(26), ...THORNS(1) } },
        { x: 1800, force: { ...FEED, ...THORNS(4) } },
        { x: 2980, force: { ...FEED, ...GUNS(3), ...THORNS(1) } },
      ],
    },
    {
      y: 3550, counter: 440, dividers: [[1800, 3900]],
      gates: [
        { x: 1020, force: { ...FEED, ...THORNS(3), ...GUNS(2) } },
        { x: 2580, force: { ...FEED, ...MINES(22), ...GUNS(2), ...THORNS(1) } },
      ],
    },
    {
      y: 2250, counter: 560, dividers: [],
      gates: [{ x: 1800, force: { ...FEED, ...THORNS(4), ...GUNS(3), ...MINES(18) } }],
    },
  ],
  base: { x: 1800, y: 900, size: 'large' },
  baseHeads: [[420, 700], [3180, 700], [1800, 180]], // where the swarm climbs out once every wall is down
  baseRaid: 25, // s until the large base sends its own once it lies open
  /** What the player's side sets up in a gate it has broken through [kind, dx, dy] (dy < 0: toward the enemy); its guns are DEFENCE.turrets. */
  camp: {
    rally: 170, // the place reinforcements drop from then on, this far behind the wall
    turrets: [['gun', -112, -60], ['gun', 112, -60]],
    crew: [['trooper', -70, -130], ['trooper', 70, -130], ['launcher', 0, -60]],
    station: { radius: 190, life: 30 }, // smaller and shorter than one that is called
  },
  lull: 14, // s without new machines after a line has fallen, then the counter-assault
  reward: { reinforce: 1, cooldownCut: 0.25, salvage: 8 }, // for each line
  touch: 0.5, // s between two sparks of a screen the player leans on
  score: { line: 1500, base: 5000, dawn: 2000, par: 600, perSecond: 6 }, // perSecond: for each one the base fell before `par`
}, () => T.breach);

const at = (x, y) => [x / W, y / H];

/** What worldgen builds it from (a recipe like the nights'). */
export const BREACH_RECIPE = worded({
  biome: 'badlands', weather: { kind: 'ash', intensity: 0.45 }, time: 'night', country: false, poles: false,
  anchors: { player: at(W / 2, BREACH.start), bossSpawn: at(W / 2, 200), bases: [[...at(BREACH.base.x, BREACH.base.y), BREACH.base.size]] },
  relief: { amp: 10 },
  roads: [{ kind: 'dirt', exit: 's', via: [at(W / 2, BREACH.start)], to: at(W / 2, BREACH.lines[0].y + 200) }],
  valleys: [['n', 0.5]], // behind the base: the giant's way
  special: { stronghold: BREACH },
  water: { lakes: 0, rivers: 0 },
}, () => T.maps.breach);

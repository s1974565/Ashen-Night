// The three-line defence (MISSIONS.defence and the story's fourth night; sim/director/defence.js, sim/worldgen/stronghold.js): a snowed-in pass closed by three
// walls. The first has three gates, the second two, the last one. When a gate breaks its whole line is given up and everybody
// falls back to the next; behind the last stands the homing mast that must see the dawn.
import { T, worded } from '../text/index.js';

const W = 3600, H = 5700; // the enemy comes from the north (y = 0)

export const DEFENCE = worded({
  arena: [W, H],
  gate: { half: 150, thick: 16, clear: 330 }, // half its width; how thick it is; open ground around it
  headStart: 1150, // machines climb out this far in front of the line that is held
  rallied: 420, // whoever is this close to the place to fall back to has arrived
  rally: 260, // the player's place, this far behind the middle gate; reinforcements drop there too
  gather: 60, // crew without a post of its own waits this far apart in reserve
  /**
   * One row per line: y of its wall, hp of a gate, `gates` (x of the middle), and at every gate its `turrets` and `crew` [kind, dx, dy]
   * (dy > 0: behind the wall). `dividers` [x, y0]: rock from y0 down to the wall that keeps the ways to two gates apart.
   */
  lines: [
    {
      y: 1650, hp: 4000, dividers: [[1210, -300], [2390, -300]],
      gates: [{ x: 620 }, { x: 1800 }, { x: 2980 }],
      turrets: [['gun', -112, 46], ['gun', 112, 46]],
      crew: [['trooper', -60, 120], ['trooper', 60, 120], ['launcher', 0, 170]],
    },
    {
      y: 3200, hp: 5600, dividers: [[1800, 2260]],
      gates: [{ x: 1020 }, { x: 2580 }],
      turrets: [['gun', -112, 46], ['gun', 112, 46], ['rocket', 0, 210]],
      crew: [['trooper', -80, 120], ['trooper', 0, 110], ['trooper', 80, 120], ['launcher', 60, 180]],
    },
    {
      y: 4650, hp: 7500, dividers: [],
      gates: [{ x: 1800 }],
      turrets: [['gun', -118, 44], ['gun', 118, 44], ['gun', -60, 90], ['gun', 60, 90], ['heavy', -110, 230], ['heavy', 110, 230], ['heavy', -330, 150], ['heavy', 330, 150]],
      crew: [
        ['trooper', -130, 130], ['trooper', -65, 150], ['trooper', 0, 130], ['trooper', 65, 150], ['trooper', 130, 130],
        ['launcher', -50, 240], ['launcher', 50, 240],
      ],
    },
  ],
  core: {
    kind: 'relay', x: 1800, y: 5200, hp: 6500, radius: 60, crew: [],
    turrets: [['gun', -90, -110], ['gun', 90, -110], ['gun', -130, 40], ['gun', 130, 40]],
  },
  turrets: {
    gun: { gun: 'gun', rate: 12, damage: 8, pierce: 1, ap: 3, range: 560 },
    rocket: { gun: 'rocket', rate: 0.6, damage: 60, pierce: 0, ap: 5, range: 720, splash: 90, rocketSpeed: 620 },
    heavy: { gun: 'rocket', rate: 0.6, damage: 110, pierce: 0, ap: 6, prefers: 4, range: 1050, splash: 90, rocketSpeed: 800 }, // for the thick ones: at the last gate, where the giant has to be stopped
  },
  guard: 0.025, // a gate or the core loses at most this share of its hp a second, however many are at it: its fall can be seen coming
  repair: { after: 6, rate: 0.012 }, // a gate left alone for `after` s mends itself, share of its hp a second
  warnAt: [0.5, 0.25], // shares of a gate's hp at which the player is told
  /** Falling back from each line: s without new machines; the ship shells the ground `cover.ahead` in front of the lost gates. */
  fallBack: { time: [16, 16, 10], cover: { strike: 'barrage', ahead: 260 }, reinforce: 1, cooldownCut: 0.3 },
  lean: 0.55, // share of all that comes that takes the way to the gate nearest to the player; the rest is spread evenly
  siteBias: 0.7, // share of the swarm that goes for the gates (ENEMY_AI.siteBias elsewhere)
  score: { line: 1500, dawn: 3000 }, // for each line never lost, and for seeing the dawn
}, () => T.defence);

const at = (x, y) => [x / W, y / H];
const [first] = DEFENCE.lines;

/** What worldgen builds it from (a recipe like the nights'); sim/worldgen/stronghold.js raises walls, gates and bunkers. */
export const DEFENCE_RECIPE = worded({
  biome: 'frost', weather: { kind: 'snow', intensity: 0.4 }, time: 'night', country: false, poles: false,
  anchors: { player: at(W / 2, first.y + DEFENCE.rally), bossSpawn: at(W / 2, 200) },
  relief: { amp: 10 },
  roads: [{ kind: 'dirt', exit: 'n', via: [at(W / 2, first.y), at(W / 2, first.y + 400)], to: at(DEFENCE.lines[1].gates[0].x, DEFENCE.lines[1].y) },
    { kind: 'dirt', from: at(DEFENCE.lines[1].gates[1].x, DEFENCE.lines[1].y), to: at(W / 2, DEFENCE.lines[2].y + 200) }],
  special: { stronghold: DEFENCE },
  water: { lakes: 0, rivers: 0 },
}, () => T.maps.defence);

import * as swatch from '../../theme/materials.ts';
import type { Tuning } from '../records.ts';
// The power complex on the second night (sim/worldgen/works.ts, sim/director/works.ts): no enemy has ever come here. Around it stands a wall that those who work there have put together today from
// what the place had: casings of old turbines, lengths of pipe, steel plate meant for repairs, gantry beams to prop it. Behind it they are still at it all night: turrets, an inner line, banks of earth.
// Places are [beside, south of] the middle of the control building, or an angle off the north (rad, + to the east) and a distance from the middle of the ring.
import { T, worded } from '../../text/index.ts';

const DEG = Math.PI / 180;

export const WORKS = worded({
  ring: { at: [0, -200], r: 1180, pieces: 60, hh: 9, height: 36, open: 640 }, // the outer wall; open: nothing stands so far before it
  hp: { story: 52000, normal: 32000, hard: 21000 }, // of one piece of it
  // what those do to a piece who press on it from no farther out than `reach`, on top of what the front rank bites: `push` of its hull a second for each, by weight (ENEMIES mass, no more than `most`), and twice
  // that for each once `pack` of them do (as RAMPART.wear on the first night)
  press: { reach: 200, push: 0.3, pack: 12, most: 3 },
  warnAt: [0.6, 0.3], // shares of a piece at which one hears of it
  crewed: [-64, -46, -28, -10, 10, 28, 46, 64, 118, 180, 242], // degrees: where a gun of the town's stands behind it
  gunBack: 66, stand: 50, // how far behind the wall, and how high: its rounds clear the top on their way to whatever is 6 m or more beyond it
  posts: { r: 1080, at: [-52, -36, -20, -4, 4, 20, 36, 52] }, // degrees: where the machines of the player's side hold
  heads: { r: 2080, at: [-54, -28, 0, 28, 54] }, // where the swarm climbs out
  lean: 0.3, // share of it that comes at the player's own stretch
  core: [ // what the night is about; no strike falls there at any time. [kind of structure, beside, south, radius of the closed ground]
    ['generator', 0, 0, 130], ['turbine', -330, -170, 118], ['transformer', 330, -170, 118],
  ] satisfies ['generator' | 'turbine' | 'transformer', number, number, number][],
  solid: {
    generator: [0.66, 0.88, 74], turbine: [0.98, 0.74, 70], transformer: [0.94, 0.78, 80]
  }, // what of it stands in the way: half its depth and width, shares of its radius, and its height; nobody stands on it (`vital`)
  lost: 2, // so many of them gone and the plant stands still
  exits: [[-120, -350], [560, -440], [-200, 330], [190, 330]], // doors that can be shut behind them: under the two halls, and the shelters in the south
  shelters: [[-200, 372], [190, 372]],
  /**
   * What is built, crew by crew, one job after the other: [kind, degrees, distance, s it takes, how far it has come at nightfall (0..1)]. pit: a turret, wall: a stretch of the inner line in
   * three plates, bank: earth pushed up by a bulldozer. work: how many hands; share of the whole that a job counts for.
   */
  crews: [
    { work: 8, jobs: [['pit', -10, 690, 62, 0.55], ['pit', -30, 690, 100, 0.1]] },
    { work: 8, jobs: [['pit', 10, 690, 84, 0.2], ['pit', 30, 690, 104, 0.1]] },
    { work: 9, jobs: [['wall', 0, 760, 66, 0.7], ['wall', -20, 760, 66, 0], ['wall', -40, 760, 70, 0]] },
    { work: 9, jobs: [['wall', 20, 760, 84, 0.34], ['wall', 40, 760, 104, 0]] },
    { work: 4, jobs: [['bank', -58, 850, 190, 0.25]] },
    { work: 4, jobs: [['bank', 58, 850, 190, 0.25]] },
  ],
  weight: { pit: 1.4, wall: 1, bank: 1 },
  wall: { half: 69, plates: 3, hh: 10, height: 34 },
  bank: { half: 92, lumps: 4, hh: 24, height: 30, haul: 140, speed: 34, blade: 30 }, // haul: how far the bulldozer backs off for the next load, out in front of it, units/s
  pit: { r: 34, up: 24, half: 27, crane: [-92, 34] }, // the crane beside the pit, [along the line, behind it]; up: the block the turret stands on, over the inner line beside it, half: half its width
  dozer: { long: 30, half: 17, height: 30 },
  floods: [[-4, 610], [-44, 640], [46, 700], [-22, 850], [22, 850], [-12, 990]],
  depot: [[-70, -700, 0.2], [70, -712, -0.3]], // lorries with what they need
  turret: { gun: 'gun', rate: 14, damage: 10, pierce: 1, ap: 3, range: 640, hp: 1000, radius: 24 },
  toldAt: 8, hitEvery: 9, // s into the night at which one hears what is going on here; least time between two warnings that something is at the core
  siren: 16, // s the siren goes once the line is broken
} satisfies Tuning, () => ({ turret: T.turret }));

export const WORKS_LOOK = {
  coats: [swatch.orange681, swatch.amber752, swatch.orange681, swatch.denim473, swatch.stone825], helmet: swatch.gold825,
};
export const degrees = (angle: number) => angle * DEG;

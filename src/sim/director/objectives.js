// The night's objective: what it puts on the map and when it is met. One entry per mission.objective; the HUD words them (ui/hud/goals.js).
import { GARRISON, STRONGPOINT, STRUCTURES } from '../../config/index.js';
import { spawnEnemy } from '../enemies.js';
import { addSentry } from '../sentries.js';
import { addSite } from '../sites.js';
import { bossesDue } from './bosses.js';
import { takeCare, tend } from './care.js';
import { convoyDone, setupConvoy } from './convoy.js';
import { breachDone, setupBreach } from './breach.js';
import { setupDefence, updateDefence } from './defence.js';
import { setupEndless } from './endless.js';
import { digIn } from './garrison.js';

/** How many of the night's nests still stand. */
export const nestsLeft = (world) => world.enemies.reduce((n, e) => n + (e.objective && !e.dead ? 1 : 0), 0);

/** {setup(world, mods)?, update(world, dt)? until dawn, met(world)?: the work is done that a night without a set length waits for} */
const OBJECTIVES = {
  survive: {},
  defend: {
    setup(world) {
      const kind = world.mission.defendTarget, { name, radius, hp } = STRUCTURES[kind], { anchors } = world.map, { w, h } = world.arena;
      const [x, y] = anchors.structures?.[kind] || anchors.structure || [w / 2, h / 2 - 140];
      takeCare(addSite(world, { kind, name, x, y, radius, hp }), STRONGPOINT.care);
      for (const { aim, ...at } of world.map.strongpoint ?? []) addSentry(world, STRONGPOINT.gun, at.x, at.y, { aim, town: true, place: name });
    },
    update(world, dt) {
      const [site] = world.structures;
      if (site.hp > 0) tend(world, site, dt);
    },
  },
  nests: {
    setup(world) {
      const { w, h } = world.arena, spots = world.map.anchors.nests || [[0.2 * w, 0.25 * h], [0.78 * w, 0.3 * h], [0.5 * w, 0.82 * h]];
      for (const [x, y] of spots.slice(0, world.mission.nests)) {
        const nest = spawnEnemy(world, 'nest', x, y);
        nest.objective = true;
        digIn(world, nest, GARRISON.nest);
      }
    },
    met: (world) => nestsLeft(world) === 0,
  },
  lines: { setup: setupDefence, update: updateDefence },
  breach: { setup: setupBreach, met: breachDone },
  convoy: { setup: setupConvoy, met: convoyDone },
  boss: { met: (world) => !bossesDue(world) },
  endless: { setup: setupEndless }, // free play ends with an extraction or a death
};

const objectiveOf = (world) => OBJECTIVES[world.mission.objective];

export const setupObjective = (world, mods) => objectiveOf(world).setup?.(world, mods);
export const updateObjective = (world, dt) => objectiveOf(world).update?.(world, dt);
export const objectiveMet = (world) => !!objectiveOf(world).met?.(world);

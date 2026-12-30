// The night's objective: what it puts on the map and when it is met. One entry per mission.objective; the HUD words them (ui/hud/goals.js).
import { STRONGPOINT, STRUCTURES } from '../../config/index.js';
import { addSentry } from '../sentries.js';
import { addSite } from '../sites.js';
import { takeCare, tend } from './care.js';
import { convoyDone, setupConvoy, updateBlocks } from './convoy.js';
import { breachDone, pitchFirstCamp, setupBreach } from './breach.js';
import { manStand, setupDefence, updateDefence } from './defence.js';
import { setupEndless } from './endless.js';
import { finaleDone, manLine, setupFinale } from './finale.js';
import { setupEvacuation, updateEvacuation } from './evacuation.js';
import { setupExodus, updateExodus } from './exodus.js';
import { updateAftermath } from './aftermath.js';
import { setupLine } from './outerline.js';
import { keepRefuge, keepWall, manRampart, setupRampart, updateRampart } from './rampart.js';
import { nestsLeft, setupNests, updateNests } from './nests.js';
import { isAboard, setupSignal, updateSignal } from './signals.js';
import { manWorks, setupWorks, updateWorks } from './works.js';
import { setupTrains, updateTrains } from './train.js';

/**
 * {setup(world, mods)?, man(world)?: whoever holds a post takes it, once the night's allies are there, update(world, dt)? until dawn, always(world, dt)? after it too,
 * met(world)?: the work is done that a night without a set length waits for}
 */
const OBJECTIVES = {
  rampart: {
    setup(world) {
      setupRampart(world);
      setupEvacuation(world);
    },
    man: manRampart,
    update(world, dt) {
      updateRampart(world, dt);
      updateEvacuation(world);
    },
    always(world, dt) {
      keepWall(world, dt);
      keepRefuge(world, dt);
    },
  },
  defend: {
    setup(world) {
      if (world.map.anchors.works) return setupWorks(world);
      const kind = world.mission.defendTarget, { name, radius, hp } = STRUCTURES[kind], { anchors } = world.map, { w, h } = world.arena;
      const [x, y] = anchors.structures?.[kind] || anchors.structure || [w / 2, h / 2 - 140];
      takeCare(addSite(world, { kind, name, x, y, radius, hp }), STRONGPOINT.care);
      for (const { aim, ...at } of world.map.strongpoint ?? []) addSentry(world, STRONGPOINT.gun, at.x, at.y, { ...at, aim, town: true, place: name });
      if (anchors.afield) world.heads = anchors.afield.map((p) => [...p]);
      setupTrains(world);
      setupExodus(world);
      setupLine(world);
    },
    man: (world) => { if (world.works) manWorks(world); },
    update(world, dt) {
      if (world.works) return updateWorks(world, dt);
      const [site] = world.structures;
      if (site.hp > 0) tend(world, site, dt);
      updateTrains(world, dt, site.hp > 0);
      updateExodus(world, dt, site.hp > 0);
    },
    always: updateAftermath,
  },
  nests: {
    setup(world) {
      setupNests(world);
      if (world.map.signal) setupSignal(world);
    },
    update(world, dt) {
      updateNests(world, dt);
      if (world.signal) updateSignal(world, dt, nestsLeft(world));
    },
    met: (world) => nestsLeft(world) === 0 && isAboard(world),
  },
  lines: { setup: setupDefence, man: manStand, update: updateDefence },
  breach: { setup: setupBreach, man: pitchFirstCamp, met: breachDone },
  convoy: { setup: setupConvoy, update: updateBlocks, met: convoyDone },
  finale: { setup: setupFinale, man: manLine, met: finaleDone },
  endless: { setup: setupEndless }, // free play ends with an extraction or a death
};

const objectiveOf = (world) => OBJECTIVES[world.mission.objective];

export const setupObjective = (world, mods) => objectiveOf(world).setup?.(world, mods);
export const manObjective = (world) => objectiveOf(world).man?.(world);
export const updateObjective = (world, dt) => objectiveOf(world).update?.(world, dt);
export const tendObjective = (world, dt) => objectiveOf(world).always?.(world, dt);
export const objectiveMet = (world) => !!objectiveOf(world).met?.(world);

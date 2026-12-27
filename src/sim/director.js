// Mission director: paces a battle from its first pack to its dawn. The parts live in director/: what the night asks for
// (objectives, convoy), what comes (packs, assault, ambush, bosses, bases, giant, horde, endless, defence, breach), what is dug in around what
// the swarm holds (garrison, furnaces), who helps against it (emplacements), what is on offer (sides, picks, extract), how it
// ends (dawn, result), and the storm.
import { updateMusters } from './crowd.js';
import { spawnGroup, updateBurrows } from './director/ambush.js';
import { startAssault, turnFront, updateAssault } from './director/assault.js';
import { bookBases, setupBases, updateBases } from './director/bases.js';
import { manEmplacements } from './director/emplacements.js';
import { bosses, foeOf, updateBosses } from './director/bosses.js';
import { updateConvoy } from './director/convoy.js';
import { bookGarrisons } from './director/garrison.js';
import { isRegrouping, stageOf, updateBreach } from './director/breach.js';
import { breakDawn, updateDawn, updateLastHorde } from './director/dawn.js';
import { isLull } from './director/defence.js';
import { endlessStream, updateEndless } from './director/endless.js';
import { updateExtract } from './director/extract.js';
import { setupGiant, updateGiant } from './director/giant.js';
import { dawnAt, updateHorde } from './director/horde.js';
import { objectiveMet, setupObjective, updateObjective } from './director/objectives.js';
import { newPacks, updatePacks } from './director/packs.js';
import { updatePicks } from './director/picks.js';
import { openSides, updateSides } from './director/sides.js';
import { updateStorm } from './director/storm.js';
import { HORDE, TOWN_SENTRY } from '../config/index.js';
import { earn } from './salvage.js';
import { addSentry } from './sentries.js';

export { bosses, foeOf };
export { isLeft, lastBoss } from './director/dawn.js';
export { dawnAt } from './director/horde.js';
export { isLull, manStand, standOf } from './director/defence.js';
export { fieldBases, pitchFirstCamp, wallOf } from './director/breach.js';
export { burning } from './director/furnaces.js';
export { giantDueIn } from './director/giant.js';
export { endlessScore, missionResult } from './director/result.js';
export { nestsLeft } from './director/objectives.js';
export { startSide } from './director/sides.js';

/** Put the night on the map. mods: the story's campaign modifiers; giant: true / false decides what the campaign seed would. */
export function setupDirector(world, { mods, campaignSeed, giant }) {
  world.packs = newPacks();
  setupBases(world);
  setupObjective(world, mods); // after the bases: one of them may be what the night is about
  turnFront(world); // after the objective: walls fix where the swarm comes from
  setupGiant(world, campaignSeed, giant);
  manEmplacements(world);
  if (mods.townSentries) {
    const [px, py] = world.map.anchors.player;
    for (const [dx, dy] of TOWN_SENTRY.offsets) addSentry(world, TOWN_SENTRY, px + dx, py + dy, { town: true, place: TOWN_SENTRY.place });
  }
}

/** What the steady stream sends now: the night's phase, the wall's stage or the free-play wave. */
function stream(world) {
  if (world.endless) return endlessStream(world);
  if (world.breach) return stageOf(world);
  const { phases, pack } = world.mission, { rate, mix } = phases.findLast((ph) => world.time >= ph.t);
  return { rate, mix, size: pack };
}

function runScript(world) {
  for (const ev of world.mission.events) {
    if (ev.done || world.time < ev.t || bosses(world).length > (ev.left ?? Infinity)) continue;
    ev.done = true;
    if (ev.assault) startAssault(world, ev.assault, ev.mix);
    else spawnGroup(world, ev.spawn, ev.count, ev.at);
  }
}

/** The last horde waits while a line is given up, and dawn with it: all of its waves come. */
function holdDawn(world, dt) {
  if (world.time > dawnAt(world) - HORDE.lead) world.held += dt;
}

/** Everything that brings new machines onto the field; none of it runs after dawn. The horde has the field to itself. */
function updateArrivals(world, dt) {
  updateObjective(world, dt);
  if (world.breach) updateBreach(world, dt);
  const lull = isLull(world) || isRegrouping(world);
  updateGiant(world, dt, lull);
  if (lull) return holdDawn(world, dt);
  updateLastHorde(world);
  updateHorde(world, dt);
  if (world.endless) updateEndless(world, dt);
  if (!world.horde) {
    runScript(world);
    updatePacks(world, stream(world), dt);
    openSides(world);
  }
  updateAssault(world, dt);
  updateMusters(world, dt);
  updateBurrows(world, dt);
  updateBases(world, dt);
}

/** The night's work is done, dawn comes: neither happens twice. */
function updateEnd(world) {
  if (world.metAt === null && objectiveMet(world)) {
    world.metAt = world.time;
    world.events.emit('objectiveMet', {});
  }
  if (world.time < dawnAt(world)) return;
  earn(world, 'night', world.mission.reward);
  breakDawn(world);
}

export function updateDirector(world, dt, input) {
  bookBases(world); // these two also after dawn
  bookGarrisons(world);
  updateBosses(world);
  if (world.dawn) {
    updateGiant(world, dt, false); // it fights on
    updateDawn(world, dt);
  } else updateArrivals(world, dt);
  if (world.endless) {
    updatePicks(world, input, dt);
    updateExtract(world, input, dt);
  }
  for (const s of world.structures) s.flash = Math.max(0, s.flash - dt);
  updateSides(world, dt);
  updateConvoy(world, dt);
  updateStorm(world, dt);
  if (world.status === 'running' && !world.dawn) updateEnd(world);
}

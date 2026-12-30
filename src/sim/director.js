// Mission director: paces a battle from its first pack to its dawn. The parts live in director/: what the night asks for
// (objectives, convoy), what comes (packs, assault, ambush, bosses, bases, giant, horde, endless, defence, breach), what is dug in around what
// the swarm holds (garrison, furnaces), who helps against it (emplacements), what is on offer (sides, picks, extract) and how it
// ends (dawn, lift, result).
import { updateMusters } from './crowd.js';
import { spawnGroup, updateBurrows } from './director/ambush.js';
import { startAssault, turnFront, updateAssault } from './director/assault.js';
import { bookBases, setupBases, updateBases } from './director/bases.js';
import { setupHives, updateHives } from './director/hives.js';
import { nestsLeft } from './director/nests.js';
import { manEmplacements } from './director/emplacements.js';
import { bosses, foeOf, foes, updateBosses, walking } from './director/bosses.js';
import { updateColossi } from './director/colossi.js';
import { convoyStage, updateConvoy } from './director/convoy.js';
import { bookGarrisons } from './director/garrison.js';
import { isEbbing, isRegrouping, stageOf, updateBreach } from './director/breach.js';
import { breakDawn, isLastFallen, updateDawn, updateLastHorde } from './director/dawn.js';
import { isLull } from './director/defence.js';
import { endlessStream, updateEndless } from './director/endless.js';
import { updateExtract } from './director/extract.js';
import { escortOf, isOwed, isPaid, setupGiant, updateGiant } from './director/giant.js';
import { updateLift } from './director/lift.js';
import { createLullaby, isListening, updateLullaby } from './director/lullaby.js';
import { dawnAt, leadOf } from './director/horde.js';
import { updateFinale } from './director/finale.js';
import { objectiveMet, setupObjective, tendObjective, updateObjective } from './director/objectives.js';
import { newPacks, updatePacks } from './director/packs.js';
import { updatePicks } from './director/picks.js';
import { createRelief, fallen, updateRelief } from './director/relief.js';
import { setupPositions, updatePositions } from './director/positions.js';
import { isSearching } from './director/signals.js';
import { openSides, updateSides } from './director/sides.js';
import { GIANT, TOWN_SENTRY } from '../config/index.js';
import { lerp } from '../core/math.js';
import { earn } from './salvage.js';
import { addSentry } from './sentries.js';

export { bosses, foeOf, foes, walking };
export { strikeWanted } from './director/prelude.js';
export { markedGiant } from './director/cutters.js';
export { eachLeft, lastBoss } from './director/dawn.js';
export { isSearching };
export { isQuiet } from './director/lift.js';
export { dawnAt, nightTime } from './director/horde.js';
export { isFallingBack, isLull, runLeft, standOf } from './director/defence.js';
export { breachDone, fieldBases, wallOf } from './director/breach.js';
export { burning } from './director/furnaces.js';
export { giantAfar, isOwed } from './director/giant.js';
export { endlessScore, missionResult } from './director/result.js';
export { convoyLeft, roadShare } from './director/convoy.js';
export { stillWaiting } from './director/exodus.js';
export { nestsLeft };
export { manObjective } from './director/objectives.js';
export { startSide } from './director/sides.js';

/** Put the night on the map. mods: the story's campaign modifiers; giant: true / false decides what the campaign seed would. */
export function setupDirector(world, { mods, campaignSeed, giant }) {
  world.packs = newPacks();
  if (world.mission.relief) world.relief = createRelief();
  setupBases(world);
  setupObjective(world, mods); // after the bases: one of them may be what the night is about
  setupHives(world); // after both
  turnFront(world); // after the objective: walls fix where the swarm comes from
  setupGiant(world, campaignSeed, giant);
  if (mods.echo) world.lullaby = createLullaby();
  manEmplacements(world);
  setupPositions(world);
  if (mods.townSentries) {
    const [px, py] = world.map.anchors.player;
    for (const [dx, dy] of TOWN_SENTRY.offsets) addSentry(world, TOWN_SENTRY, px + dx, py + dy, { town: true, place: TOWN_SENTRY.place });
  }
}

/** What the steady stream sends now: the night's phase, the stage of the wall, the road or the last night, or the free-play wave. */
function stream(world) {
  if (world.finale || world.rampart) return null; // everybody comes with the tide (tide.js)
  if (world.endless) return endlessStream(world);
  if (world.breach) return isEbbing(world) ? null : stageOf(world);
  if (world.convoy) return convoyStage(world);
  const { phases, pack, nests, ebb } = world.mission, { rate, mix } = phases.findLast((ph) => world.time >= ph.t);
  return { rate: escortOf(world) * (nests ? rate * lerp(ebb, 1, nestsLeft(world) / nests) : rate), mix, size: pack };
}

/** An event of a script comes true. */
function bring(world, ev) {
  if (ev.assault) startAssault(world, ev.assault, ev.mix);
  else spawnGroup(world, ev.spawn, ev.count?.[world.difficulty] ?? ev.count, ev.at);
}

function runScript(world) {
  for (const ev of world.mission.events) {
    if (ev.done || world.time < ev.t) continue;
    ev.done = true;
    bring(world, ev);
  }
}

/** The last horde waits while a line is given up, and dawn with it: all of its waves come. Without one dawn waits for the giant that is owed. */
function holdDawn(world, dt) {
  if (world.time > dawnAt(world) - (world.mission.horde ? leadOf(world) : GIANT.dawn)) world.held += dt;
}

/** Everything that brings new machines onto the field; none of it runs after dawn. The horde has the field to itself. */
function updateArrivals(world, dt) {
  updateObjective(world, dt);
  if (world.breach) updateBreach(world, dt);
  if (world.mission.relief) updateRelief(world, dt, world.mission.relief, fallen(world));
  if (world.lullaby) updateLullaby(world, dt);
  const lull = isLull(world) || isRegrouping(world) || isListening(world);
  if (lull || isOwed(world)) holdDawn(world, dt);
  updateGiant(world, dt, lull || isSearching(world));
  if (lull || isSearching(world)) return;
  updateLastHorde(world);
  if (world.endless) updateEndless(world, dt);
  if (world.finale) updateFinale(world, dt);
  if (!world.horde && !isPaid(world)) {
    runScript(world);
    if (world.mission.colossi) updateColossi(world);
    const flow = stream(world);
    if (flow) updatePacks(world, flow, dt);
    openSides(world);
  }
  updateAssault(world, dt);
  updateMusters(world, dt);
  updateBurrows(world, dt);
  updateBases(world, dt);
  updateHives(world, dt);
}

/** The night's work is done, dawn comes: neither happens twice. */
function updateEnd(world) {
  if (world.metAt === null && objectiveMet(world)) {
    world.metAt = world.time;
    world.events.emit('objectiveMet', {});
  }
  if (world.time < dawnAt(world) && !isLastFallen(world)) return;
  earn(world, 'night', world.mission.reward);
  breakDawn(world);
}

export function updateDirector(world, dt, input) {
  bookBases(world); // these two also after dawn
  bookGarrisons(world);
  updateBosses(world, dt);
  if (world.dawn) {
    updateGiant(world, dt, false); // it fights on
    updateDawn(world, dt);
    if (world.finale) updateFinale(world, dt); // whose machines hold on
    if (world.after) updateLift(world, input, dt);
  } else updateArrivals(world, dt);
  if (world.endless) {
    updatePicks(world, input, dt);
    updateExtract(world, input, dt);
  }
  for (const s of world.structures) s.flash = Math.max(0, s.flash - dt);
  tendObjective(world, dt);
  updateSides(world, dt);
  updatePositions(world, dt);
  updateConvoy(world, dt);
  if (world.status === 'running' && !world.dawn) updateEnd(world);
}

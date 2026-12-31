import type { Input, Mods, World } from './types.ts';
import type { ScriptEvent } from './director/types.ts';
// Mission director: paces a battle from its first pack to its dawn. The parts live in director/: what the night asks for
// (objectives, convoy), what comes (packs, assault, ambush, bosses, bases, giant, horde, endless, defence, breach), what is dug in around what
// the swarm holds (garrison, furnaces), who helps against it (emplacements), what is on offer (sides, picks, extract) and how it
// ends (dawn, lift, result).
import { updateMusters } from './crowd.ts';
import { spawnGroup, updateBurrows } from './director/ambush.ts';
import { startAssault, turnFront, updateAssault } from './director/assault.ts';
import { bookBases, setupBases, updateBases } from './director/bases.ts';
import { setupHives, updateHives } from './director/hives.ts';
import { nestsLeft } from './director/nests.ts';
import { bosses, foeOf, foes, updateBosses, walking } from './director/bosses.ts';
import { updateColossi } from './director/colossi.ts';
import { convoyStage, updateConvoy } from './director/convoy.ts';
import { bookGarrisons } from './director/garrison.ts';
import { isEbbing, isRegrouping, stageOf, updateBreach } from './director/breach.ts';
import { breakDawn, isLastFallen, updateDawn, updateLastHorde } from './director/dawn.ts';
import { isLull } from './director/defence.ts';
import { endlessStream, updateEndless, updateExtract, updatePicks } from './director/endless.ts';
import { escortOf, isOwed, isPaid, setupGiant, updateGiant } from './director/giant.ts';
import { updateLift } from './director/lift.ts';
import { createLullaby, isListening, updateLullaby } from './director/lullaby.ts';
import { dawnAt, leadOf } from './director/horde.ts';
import { updateFinale } from './director/finale.ts';
import { objectiveMet, setupObjective, tendObjective, updateObjective } from './director/objectives.ts';
import { newPacks, updatePacks } from './director/packs.ts';
import { createRelief, updateRelief } from './director/relief.ts';
import { setupPositions, updatePositions } from './director/positions.ts';
import { isSearching } from './director/signals.ts';
import { openSides, updateSides } from './director/sides.ts';
import { EMPLACEMENTS, GIANT, TOWN_SENTRY } from '../config/index.ts';
import { lerp } from '../core/math.ts';
import { earn } from './salvage.ts';
import { addSentry } from './sentries.ts';

export { bosses, foeOf, foes, walking };
export { strikeWanted } from './director/prelude.ts';
export { markedGiant } from './director/cutters.ts';
export { eachLeft, lastBoss } from './director/dawn.ts';
export { isSearching };
export { isQuiet } from './director/lift.ts';
export { dawnAt, nightTime } from './director/horde.ts';
export { isFallingBack, isLull, runLeft, standOf } from './director/defence.ts';
export { breachDone, fieldBases, wallOf } from './director/breach.ts';
export { burning } from './director/furnaces.ts';
export { giantAfar, isOwed } from './director/giant.ts';
export { prepareLastStand } from './director/finale.ts';
export { endlessScore, missionResult } from './director/result.ts';
export { approachConvoy, convoyLeft, roadShare } from './director/convoy.ts';
export { stillWaiting } from './director/exodus.ts';
export { nestsLeft };
export { manObjective } from './director/objectives.ts';
export { startSide } from './director/sides.ts';

/** Put the night on the map. mods: the story's campaign modifiers; giant: true / false decides what the campaign seed would. */
export function setupDirector(world: World, { mods, campaignSeed, giant }: { mods: Mods, campaignSeed?: number, giant?: boolean }) {
  world.packs = newPacks();
  if (world.mission.relief) world.relief = createRelief();
  setupBases(world);
  setupObjective(world, mods); // after the bases: one of them may be what the night is about
  setupHives(world, campaignSeed);
  turnFront(world); // after the objective: walls fix where the swarm comes from
  setupGiant(world, campaignSeed, giant);
  if (mods.echo) world.lullaby = createLullaby();
  for (const { x: positionX, y: positionY, aim, place } of world.map.emplacements ?? []) addSentry(world, EMPLACEMENTS.gun, positionX, positionY, { aim, town: true, place });
  setupPositions(world);
  if (mods.townSentries) {
    const [px, py] = world.map.anchors.player;
    for (const [dx, dy] of TOWN_SENTRY.offsets) addSentry(world, TOWN_SENTRY, px + dx, py + dy, { town: true, place: TOWN_SENTRY.place });
  }
}

/** What the steady stream sends now: the night's phase, the stage of the wall, the road or the last night, or the free-play wave. */
function stream(world: World) {
  if (world.finale || world.rampart) return null; // everybody comes with the tide (tide.ts)
  if (world.endless) return endlessStream(world, world.endless);
  if (world.breach) return isEbbing(world) ? null : stageOf(world, world.breach);
  if (world.convoy) return world.convoy.lull > 0 ? null : convoyStage(world);
  const { phases, pack, nests, ebb } = world.mission;
  const phase = phases.findLast((row) => world.time >= row.t);
  if (!phase || !pack) throw new Error('Missing pack definition for active mission');
  let rate = phase.rate;
  if (nests) {
    if (ebb === undefined) throw new Error('Missing ebb for nest mission');
    rate *= lerp(ebb, 1, nestsLeft(world) / nests);
  }
  return { rate: escortOf(world) * rate, formation: phase.formation, size: pack };
}

/** An event of a script comes true. */
function bring(world: World, ev: ScriptEvent) {
  if ('assault' in ev) return startAssault(world, ev.assault, ev.formation);
  const count = typeof ev.count === 'number' ? ev.count : ev.count[world.difficulty];
  spawnGroup(world, ev.spawn, count, ev.at);
}

function runScript(world: World) {
  for (const ev of world.mission.events) {
    if (ev.done || world.time < ev.t) continue;
    ev.done = true;
    bring(world, ev);
  }
}

/** The last horde waits while a line is given up, and dawn with it: all of its waves come. Without one dawn waits for the giant that is owed. */
function holdDawn(world: World, deltaTime: number) {
  if (world.time > dawnAt(world) - (world.mission.horde ? leadOf(world) : GIANT.dawn)) world.held += deltaTime;
}

/** Everything that brings new machines onto the field before dawn. */
function updateArrivals(world: World, deltaTime: number) {
  updateObjective(world, deltaTime);
  if (world.breach) updateBreach(world, world.breach, deltaTime);
  if (world.mission.relief && world.relief) {
    updateRelief(world, deltaTime, world.mission.relief, world.stats.allyLosses - world.relief.paid);
  }
  if (world.lullaby) updateLullaby(world, deltaTime);
  const lull = isLull(world) || isRegrouping(world) || isListening(world);
  if (lull || isOwed(world)) holdDawn(world, deltaTime);
  updateGiant(world, deltaTime, lull || isSearching(world));
  if (lull || isSearching(world)) return;
  if (world.signal?.state !== 'clearing') scheduleWaves(world, deltaTime);
  updateAssault(world, deltaTime);
  updateMusters(world, deltaTime);
  updateBurrows(world, deltaTime);
  updateBases(world);
  updateHives(world, deltaTime);
}

function scheduleWaves(world: World, deltaTime: number) {
  updateLastHorde(world);
  if (world.endless) updateEndless(world, world.endless, deltaTime);
  if (world.finale) updateFinale(world, deltaTime);
  if (!world.horde && !isPaid(world)) {
    runScript(world);
    if (world.mission.colossi) updateColossi(world);
    const flow = stream(world);
    if (flow) updatePacks(world, flow, deltaTime);
    openSides(world);
  }
}

/** The night's work is done, dawn comes: neither happens twice. */
function updateEnd(world: World) {
  if (world.metAt === null && objectiveMet(world)) {
    world.metAt = world.time;
    world.events.emit('objectiveMet', {});
  }
  if (world.time < dawnAt(world) && !isLastFallen(world)) return;
  earn(world, 'night', world.mission.reward);
  breakDawn(world);
}

export function updateDirector(world: World, deltaTime: number, input: Input) {
  bookBases(world); // these two also after dawn
  bookGarrisons(world);
  updateBosses(world, deltaTime);
  if (world.dawn) {
    updateGiant(world, deltaTime, false); // it fights on
    updateDawn(world, deltaTime);
    if (world.finale) updateFinale(world, deltaTime); // whose machines hold on
    if (world.after) updateLift(world, input, deltaTime);
  } else updateArrivals(world, deltaTime);
  if (world.endless) {
    updatePicks(world, input, deltaTime);
    updateExtract(world, world.endless, input, deltaTime);
  }
  for (const structure of world.structures) structure.flash = Math.max(0, structure.flash - deltaTime);
  tendObjective(world, deltaTime);
  updateSides(world, deltaTime);
  updatePositions(world, deltaTime);
  updateConvoy(world, deltaTime);
  if (world.status === 'running' && !world.dawn) updateEnd(world);
}
export type {
  DirectorState, Mission, Structure, Truck, Train, MissionResult, Gate, Base, Mother, PlatformSpot, Spot, Side,
  PositionState, RestingMachine, RestingGun, Lift, Load, Dozer, Bus, Block, Camp, Road, Piece, Rampart, Stand
} from './director/types.ts';

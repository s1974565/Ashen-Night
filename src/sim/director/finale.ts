import type { World } from '../types.ts';
import type { Aim } from '../terrain.ts';
import type { Finale, Stage } from './types.ts';
import type { Variant } from '../../config/records.ts';
// The last night (config/missions/finale.ts): one stage after another, from what is left of the swarm to the flood that cannot be held, and the fleet
// that is called when it is almost lost (sim/fleet.ts). The village has dug in behind the hole in its wall (RINGS): that is the only line, and nobody falls back from it; from the flood on a pilot who falls
// always gets another mech.
// world.finale: {index, stage (its row), t (s since its quiet ended, < 0 before), events (of its own, `done` once), over: the last
// one has ended, though they go on coming, waiting: the stage counts only from the beacon for the fleet on, rings [{posts [{x, y, aim}], guns (sentries), great (the siege guns behind it)}], lost, step, held, filled (line.ts), since: world.time as the stage began, sent: how often each row of `press` has in it, due: how many of it were to come at the usual number of machines,
// flow: what sets off on the horizon meanwhile (tide.ts sendTide)}.
// Events: stage {id, index}, those of line.ts, and those of the fleet.
import { ARMADA, DEFENCE, EMPLACEMENTS, FINALE, FRONT, GIANT, RINGS, type Formation } from '../../config/index.ts';
import { nextShare, scaled } from '../../core/battle/heads.ts';
import { squadNow, strengthOf } from '../squad/room.ts';
import { launchStrike, quicken } from '../calls.ts';
import { flowOf, planWave } from '../kinds.ts';
import { gainReinforcement } from '../perks.ts';
import { addSentry } from '../sentries.ts';
import { sendTide } from '../tide.ts';
import { bringBosses, walking } from './bosses.ts';
import { rouseGiant } from './giant.ts';
import { updateLine } from './line.ts';
import { manGreat, manTurrets, standsAt } from './mounts.ts';
import { manPosts } from './posts.ts';
import { setupReturn, updateReturn } from './returned.ts';
import { setupStands, updateStands } from './stands.ts';

const { stages: STAGES, press: PRESS } = FINALE;

/** The guns of every ring stand from the first moment on, and until they are destroyed. */
function armRing(world: World, posts: Aim[], index: number) {
  const { guns } = RINGS.rows[index];
  return {
    posts,
    great: manGreat(world, index).map((group) => group.gun),
    guns: posts.map((post, slot) => {
      const kind = guns[slot % guns.length];
      const gun = kind === 'light' ? EMPLACEMENTS.gun : DEFENCE.turrets[kind];
      const def = { ...gun, arc: FRONT, spared: false };
      return addSentry(world, def, post.x, post.y, standsAt(world, post));
    }),
  };
}

export function setupFinale(world: World) {
  const { rings } = world.map.anchors;
  if (!rings) throw new Error('Missing gun rings for the final line');
  world.heads = FINALE.heads.map(([x, y]) => [x * world.arena.w, y * world.arena.h]);
  const finale: Finale = {
    index: 0, flow: null, lost: null, step: 0, held: 0, filled: false,
    rings: rings.map((posts, index) => armRing(world, posts, index)),
    ...stageAt(world, 0),
  };
  world.finale = finale;
  manTurrets(world, 0); // what still stands on the outer wall; the ring on the inner one has its own
  world.rally = [RINGS.middle[0] * world.arena.w, RINGS.middle[1] * world.arena.h - RINGS.rows[0].r + RINGS.rally]; // a new mech comes down behind the line
  setupReturn(world, world.mods.returned);
  setupStands(world);
  enter(world, finale);
}

/** From now on as many set off on the horizon as `tide` says; without one nobody does. */
function flow(world: World, finale: Finale, tide: Stage['tide']) {
  if (finale.flow) finale.flow.over = 0;
  if (!tide) {
    finale.flow = null;
    return;
  }
  const { mix, per } = flowOf(world, tide.formation);
  finale.flow = sendTide(world, { rate: tide.rate * per, mix, from: tide.arc[0], to: tide.arc[1] });
}

function stageAt(world: World, index: number) {
  const stage: Stage = STAGES[index];
  return {
    stage, t: -stage.quiet, events: (stage.events ?? []).map((event) => ({ ...event })),
    over: false, waiting: !!stage.waits, since: world.time,
    sent: PRESS.walk.map(() => 0), due: PRESS.walk.map(() => 0),
  };
}

function enter(world: World, finale: Finale, index = 0) {
  if (index) Object.assign(finale, { index }, stageAt(world, index));
  const { stage } = finale;
  flow(world, finale, stage.tide);
  world.events.emit('stage', { id: stage.id, index });
  if (index) quicken(world, 1); // the ship makes every strike ready for what comes
  rouseGiant(world, stage.id);
  if (stage.id === 'flood') beginFlood(world);
}

function beginFlood(world: World) {
  world.lifeline = true;
  gainReinforcement(world, FINALE.reserve);
}

/** Fast-forward a fresh benchmark world to the last line. Let the normal director call the fleet and run relief. */
export function prepareLastStand(world: World) {
  const { finale } = world;
  const flood = STAGES.findIndex((stage) => stage.id === 'flood');
  if (!finale || flood < 0) throw new Error('Missing final line');
  world.returning = null;
  enter(world, finale, flood);
  const { song, stand, fleet } = FINALE.line.steps;
  finale.step = 2;
  finale.held = fleet.latest;
  finale.lost = stand.from + finale.held;
  finale.t = song.from + finale.lost;
  updateLine(world, 0);

  const last = finale.rings.length - 1;
  for (const [index, ring] of finale.rings.entries()) {
    if (index < last) for (const gun of ring.guns) gun.dead = true;
    if (index < last - 1) for (const gun of ring.great) gun.dead = true;
  }
  world.sentries = world.sentries.filter((gun) => !gun.dead);
}

function sendPack(world: World, { budget, formation, over, r, arc: [from, to] }: { budget: number; formation: Formation; over: number; r: number; arc: number[] }) {
  sendTide(world, { ...planWave(world, budget, formation), over, r, from, to });
}

function runEvents(world: World, finale: Finale) {
  for (const ev of finale.events) {
    if (ev.done || finale.t < ev.t || walking(world).length > scaled(ev.left ?? Infinity, world.swarm)) continue;
    ev.done = true;
    if (ev.send) sendPack(world, ev.send);
    else if (ev.walk && ev.count !== undefined) bringBosses(world, ev.walk, scaled(ev.count, world.swarm), ev.as);
  }
}

/** The crew of the line takes its posts. */
export function manLine(world: World) {
  const { finale, rally } = world;
  if (!finale || !rally) return;
  const sites = finale.rings[0].posts.filter((_, index) => index % RINGS.manned === 0);
  manPosts(world, { sites, crew: RINGS.crew, rally });
}

/** After the great assault more and more of them (FINALE.press), and under the guns of the fleet still (`press` of its stage). */
function pressOn(world: World, finale: Finale) {
  const plan = finale.stage.id === 'flood' ? PRESS : finale.stage.press;
  if (!plan) return;
  const { walk, atOnce, pack, as }: Variant<typeof plan> = plan;
  const now = finale.stage.waits ? world.time - finale.since : finale.t;
  walk.forEach(({ enemy, from, every, count }, index) => {
    if (now < from + finale.sent[index] * every) return;
    const due = count[finale.lost === null ? 0 : 1], largest = enemy === GIANT.enemy; // of the largest there are as many at any setting of the numbers
    const coming = largest ? due : nextShare(finale.due[index], due, world.swarm);
    const limit = largest ? Math.max(atOnce, scaled(atOnce, world.swarm)) : scaled(atOnce, world.swarm);
    const arrivals = Math.min(coming, limit - walking(world).length);
    finale.due[index] += due;
    if (arrivals > 0) bringBosses(world, enemy, arrivals, as ?? (largest ? 'assault' : 'van'));
    if (!index && pack) sendPack(world, { ...pack, budget: pack.budget + pack.more * finale.sent[index] });
    finale.sent[index]++;
  });
}

/** The fleet is in place: everything is ready, and what it brings along is there for whoever falls. */
function relieve(world: World, finale: Finale) {
  gainReinforcement(world, ARMADA.reserve);
  enter(world, finale, STAGES.length - 1);
}

const { ships: SHIPS, squads: SQUADS } = ARMADA;

/** One after the other, from one ship and from the other in turn. */
function dropGuards(world: World, deltaTime: number) {
  const { fleet } = world;
  if (!fleet?.firing || fleet.squads >= SHIPS * SQUADS.each || (fleet.squadT -= deltaTime) > 0) return;
  const count = fleet.squads++;
  const [east, north] = SQUADS.at[count % SQUADS.at.length];
  const { x, y } = world.player;
  const { force } = squadNow(world, SQUADS);
  fleet.squadT = SQUADS.every;
  if (!count) world.events.emit('allyDrop', { x, y, n: SHIPS * SQUADS.each * strengthOf(force) });
  launchStrike(world, 'squad', x + east, y - north, 0, -1, {
    force, pods: SQUADS.pods, mode: 'follow', returned: true, guard: true, ship: (count % SHIPS) + 1,
  });
}

export function updateFinale(world: World, deltaTime: number) {
  const { finale } = world;
  if (!finale) return;
  updateStands(world);
  updateReturn(world);
  dropGuards(world, deltaTime);
  if (world.dawn) return; // nobody new comes any more
  finale.waiting &&= !world.fleet?.call;
  if (finale.waiting) return pressOn(world, finale);
  finale.t += deltaTime;
  if (finale.t < 0) return;
  if (finale.over) return pressOn(world, finale);
  runEvents(world, finale);
  pressOn(world, finale);
  if (!world.fleet) updateLine(world, deltaTime);
  if (finale.stage.id === 'flood') {
    if (world.fleet?.firing) relieve(world, finale);
  } else if (finale.stage.ends !== undefined && finale.t >= finale.stage.ends) {
    if (finale.index === STAGES.length - 1) finale.over = true;
    else enter(world, finale, finale.index + 1);
  }
}

/** The bombardment has gone on for its time: day breaks over it, and whoever still comes is the prey of the fleet. */
export const finaleDone = (world: World) => !!world.finale?.over && !!world.fleet?.call;

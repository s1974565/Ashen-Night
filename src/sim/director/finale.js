// The last night (config/finale.js): one stage after another, from what is left of the swarm to the flood that cannot be held, and the fleet
// that is called when it is almost lost (sim/fleet.js). The village has dug in behind the hole in its wall (RINGS): that is the only line, and nobody falls back from it; from the flood on a pilot who falls
// always gets another mech.
// world.finale: {index, stage (its row), t (s since its quiet ended, < 0 before), events (of its own, `done` once), over: the last
// one has ended, though they go on coming, waiting: the stage counts only from the beacon for the fleet on, rings [{posts [{x, y, aim}], guns (sentries), great (the siege guns behind it)}], lost, step, held, filled (line.js), since: world.time as the stage began, sent: how often each row of `press` has in it, due: how many of it were to come at the usual number of machines,
// flow: what sets off on the horizon meanwhile (tide.js sendTide)}.
// Events: stage {id, index}, those of line.js, and those of the fleet.
import { ARMADA, DEFENCE, FINALE, FRONT, GIANT, RINGS } from '../../config/index.js';
import { nextShare, scaled } from '../../core/heads.js';
import { quicken } from '../calls.js';
import { crowding } from '../crowd.js';
import { handful } from '../enemies.js';
import { gainReinforcement } from '../perks.js';
import { addSentry } from '../sentries.js';
import { sendTide } from '../tide.js';
import { bosses, bringBosses, walking } from './bosses.js';
import { rouseGiant } from './giant.js';
import { dropGuards } from './guards.js';
import { updateLine } from './line.js';
import { manGreat, manTurrets, standsAt } from './mounts.js';
import { manPosts } from './posts.js';
import { setupReturn, updateReturn } from './returned.js';
import { setupStands, updateStands } from './stands.js';

const { stages: STAGES, press: PRESS } = FINALE;

/** The guns of every ring stand from the first moment on, and until they are destroyed. */
function armRing(world, posts, i) {
  const { guns } = RINGS.rows[i], { turrets } = DEFENCE, arm = (def, post) => addSentry(world, def, post.x, post.y, standsAt(world, post));
  return { posts, great: manGreat(world, i).map((g) => g.gun), guns: posts.map((post, k) => arm({ ...turrets[guns[k % guns.length]], hp: RINGS.hp, arc: FRONT, spared: false }, post)) };
}

export function setupFinale(world) {
  world.heads = FINALE.heads.map(([x, y]) => [x * world.arena.w, y * world.arena.h]);
  world.finale = { index: -1, flow: null, lost: null, step: 0, held: 0, filled: false, rings: world.map.anchors.rings.map((posts, i) => armRing(world, posts, i)) };
  manTurrets(world, 0); // what still stands on the outer wall; the ring on the inner one has its own
  world.rally = [RINGS.middle[0] * world.arena.w, RINGS.middle[1] * world.arena.h - RINGS.rows[0].r + RINGS.rally]; // a new mech comes down behind the line
  setupReturn(world, world.mods.returned);
  setupStands(world);
  enter(world, 0);
}

/** From now on as many set off on the horizon as `tide` says; without one nobody does. */
function flow(world, f, tide) {
  if (f.flow) f.flow.over = 0;
  f.flow = tide ? sendTide(world, { rate: tide.rate * crowding(world, tide.mix), mix: tide.mix, from: tide.arc[0], to: tide.arc[1] }) : null;
}

function enter(world, index) {
  const stage = STAGES[index], f = Object.assign(world.finale, {
    index, stage, t: -stage.quiet, events: (stage.events ?? []).map((ev) => ({ ...ev })), over: false, waiting: !!stage.waits, since: world.time, sent: PRESS.walk.map(() => 0), due: PRESS.walk.map(() => 0),
  });
  flow(world, f, stage.tide);
  world.events.emit('stage', { id: stage.id, index });
  if (index) quicken(world, 1); // the ship makes every strike ready for what comes
  rouseGiant(world, stage.id);
  if (stage.id === 'flood') beginFlood(world);
}

function beginFlood(world) {
  world.lifeline = true;
  gainReinforcement(world, FINALE.reserve);
}

function sendPack(world, { n, over, r, arc: [from, to], mix }) {
  sendTide(world, { n: handful(world, n, mix), over, r, mix, from, to });
}

function runEvents(world, f) {
  for (const ev of f.events) {
    if (ev.done || f.t < ev.t || walking(world).length > scaled(ev.left ?? Infinity, world.swarm)) continue;
    ev.done = true;
    if (ev.send) sendPack(world, ev.send);
    else bringBosses(world, ev.walk, scaled(ev.count, world.swarm), ev.as);
  }
}

/** The crew of the line takes its posts. */
export const manLine = (world) => manPosts(world, { sites: world.finale.rings[0].posts.filter((_, k) => k % RINGS.manned === 0), crew: RINGS.crew, rally: world.rally });

/** After the great assault more and more of them (FINALE.press), and under the guns of the fleet still (`press` of its stage). */
function pressOn(world, f) {
  const plan = f.stage.id === 'flood' ? PRESS : f.stage.press;
  if (!plan) return;
  const { walk, atOnce, pack, as } = plan, now = f.stage.waits ? world.time - f.since : f.t;
  walk.forEach(({ enemy, from, every, count }, i) => {
    if (now < from + f.sent[i] * every) return;
    const due = count[f.lost === null ? 0 : 1], largest = enemy === GIANT.enemy; // of the largest there are as many at any setting of the numbers
    const n = Math.min(largest ? due : nextShare(f.due[i], due, world.swarm), (largest ? Math.max(atOnce, scaled(atOnce, world.swarm)) : scaled(atOnce, world.swarm)) - walking(world).length);
    f.due[i] += due;
    if (n > 0) bringBosses(world, enemy, n, as ?? (largest ? 'assault' : 'van'));
    if (!i && pack) sendPack(world, { ...pack, n: pack.n + pack.more * f.sent[i] });
    f.sent[i]++;
  });
}

/** The fleet is in place: everything is ready, and what it brings along is there for whoever falls. */
function relieve(world) {
  gainReinforcement(world, ARMADA.reserve);
  enter(world, STAGES.length - 1);
}

export function updateFinale(world, dt) {
  const f = world.finale;
  updateStands(world);
  updateReturn(world);
  dropGuards(world, dt);
  if (world.dawn) return; // nobody new comes any more
  f.waiting &&= !world.fleet.call;
  if (f.waiting) return pressOn(world, f);
  f.t += dt;
  if (f.t < 0) return;
  if (f.over) return pressOn(world, f);
  runEvents(world, f);
  pressOn(world, f);
  if (!world.fleet) updateLine(world, dt);
  if (f.stage.id === 'flood') {
    if (world.fleet?.firing) relieve(world);
  } else if (f.t >= f.stage.ends) {
    if (f.index === STAGES.length - 1) f.over = true;
    else enter(world, f.index + 1);
  }
}

/** The bombardment has gone on for its time: day breaks over it, and whoever still comes is the prey of the fleet. */
export const finaleDone = (world) => world.finale.over && !!world.fleet?.call;

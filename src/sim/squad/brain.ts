// Decisions. think() runs on each ally's own clock (perception, then which tactic and goal); act() runs every step and
// sets the pace, queued goals and idle habits. Machines never hide: whatever they do, the weapon fires when it can.
//
// Every machine has a post: its place in the line of its group (ranks.ts), or the one it defends. Tactics (also ally.state):
// 'idle' | 'move' calm (at its post, idle scanning), 'fight' (around its post, stepping out until the enemy is in reach),
// 'kite' (a melee swarm is on top of it: step back, still firing), plus 'flee' set by the step itself.
import { ALLY_AI } from '../../config/index.ts';
import { clamp, dist, norm } from '../../core/math.ts';
import { clearApproach, lineOfSight, overlapsObstacle } from '../terrain.ts';
import { perceive } from './perceive.ts';
import { callout } from './callouts.ts';
import { squadState, roll } from './state.ts';
import { startReload } from './weapon.ts';
import { approachBridge } from './bridge.ts';
import type { AllyDef, AllyMind, Ally, Group, World } from '../types.ts';

const AI = ALLY_AI, FORMATION = AI.formation, KITE = AI.kite, IDLE = AI.idle, STEER = AI.steer;

/** Set the next goal at once (cancelling any queued one). */
function goTo(ai: AllyMind, pointX: number, pointY: number) {
  ai.gx = pointX;
  ai.gy = pointY;
  ai.queued = false;
}

/** Queue a goal that takes effect after `delay` s, so they do not all set off together; a queued goal only moves. */
function queueGoal(ai: AllyMind, pointX: number, pointY: number, delay: number) {
  if (!ai.queued) ai.moveDelay = delay;
  ai.qx = pointX;
  ai.qy = pointY;
  ai.queued = true;
}

// ---------------------------------------------------------------- think

/** Perceive and choose a tactic (on the ally's own clock) with its group. */
export function think(world: World, ally: Ally, def: AllyDef, group: Group) {
  const ai = ally.ai, roams = ally.mode !== 'hold'; // its post moves on
  ai.think = roll(ai, AI.think);
  perceive(world, ally, def, group);
  ai.engaged = !!ai.threat;
  if (ai.stuckN >= STEER.giveUp) { // no way there: stay put and look again later
    ai.stuckN = 0;
    ai.restT = roll(ai, STEER.rest);
    goTo(ai, ally.x, ally.y);
  }
  const off = dist(ally.x, ally.y, ai.postX, ai.postY);
  if (ai.back) { // a run for the next line (sim/director/defence.ts): nothing else counts, and it knows the way
    ai.far = true;
    ai.useNav = !!ai.way;
    ai.tactic = 'move';
    return goTo(ai, ai.postX, ai.postY);
  }
  if (ai.boards) { // to a carrier that fetches it (sim/director/ferry.ts): the same, and by the way there until it is near
    ai.far = off > FORMATION.catchUp;
    ai.useNav = !!ai.way && (!ai.nears || !clearApproach(world.map, ally, ai.postX, ai.postY));
    ai.tactic = 'move';
    return goTo(ai, ai.postX, ai.postY);
  }
  ai.far = roams && off > FORMATION.catchUp;
  if (ai.bridge) {
    ai.useNav = false;
    ai.tactic = ai.engaged ? 'fight' : 'move';
    return goTo(ai, ...approachBridge(ally, ai.bridge));
  }
  // whoever is stuck goes by the way there: a line that is free to the eye may be too narrow for its hull, beside a gate
  ai.useNav = roams && off > FORMATION.navUse[ally.mode] && (ally.mode === 'stand' ? !ai.nears : ai.stuckN > 0 || !clearApproach(world.map, ally, ai.gx, ai.gy));
  if (!ai.engaged) return calm(world, ally);
  if (ai.role !== 'heavy' && ai.close && off < AI.leash) return kite(world, ally);
  if (ai.kiteT > 0) return;
  ai.tactic = 'fight';
  if (ai.restT > 0) return;
  const { x: pointX, y: pointY } = ai.threat!, short = lineOfSight(world.map, ally.x, ally.y, pointX, pointY) ? dist(pointX, pointY, ai.postX, ai.postY) - def.range * AI.near : 0;
  const step = clamp(short, 0, AI.stepOut[ally.mode]), [ux, uy] = norm(pointX - ai.postX, pointY - ai.postY);
  goTo(ai, ai.postX + ux * step, ai.postY + uy * step);
}

/** Step away from the melee machines around it, drawn toward its post and never past the leash. */
function kite(world: World, ally: Ally) {
  const { ai } = ally, [ux, uy] = norm(ai.awayX, ai.awayY), [hx, hy] = norm(ai.postX - ally.x, ai.postY - ally.y);
  let gx = ally.x + (ux + hx * KITE.home) * KITE.step - ai.postX, gy = ally.y + (uy + hy * KITE.home) * KITE.step - ai.postY;
  const distance = Math.hypot(gx, gy);
  if (distance > AI.leash) { gx *= AI.leash / distance; gy *= AI.leash / distance; }
  goTo(ai, ai.postX + gx, ai.postY + gy);
  if (ai.tactic !== 'kite') callout(world, ally, 'moving');
  ai.tactic = 'kite';
  ai.kiteT = roll(ai, KITE.hold);
}

/** Calm: back to the post, after a short breather if a fight just ended. */
function calm(world: World, ally: Ally) {
  const { ai } = ally;
  if (ai.tactic !== 'fight' && ai.tactic !== 'kite') return;
  goTo(ai, ally.x, ally.y);
  queueGoal(ai, ai.postX, ai.postY, roll(ai, FORMATION.regroup));
  ai.tactic = 'move';
}

// ---------------------------------------------------------------- act

/** Turn the tactic into this step's intent: ai.gx/gy (goal) and ai.pace (share of full speed). */
export function act(world: World, ally: Ally, def: AllyDef, dt: number) {
  const ai = ally.ai;
  if (ai.queued && (ai.moveDelay -= dt) <= 0) goTo(ai, ai.qx, ai.qy);
  ai.kiteT -= dt;
  ai.restT -= dt;
  const calmNow = ai.tactic === 'idle' || ai.tactic === 'move';
  if (calmNow && !ai.bridge) keepStation(ally, def);
  const distance = dist(ally.x, ally.y, ai.gx, ai.gy);
  ai.pace = ai.far ? def.sprint : ai.tactic === 'kite' ? KITE.pace : distance > FORMATION.runDist ? 1 : def.walkFrac;
  if (!calmNow) { ai.lookA = null; return; }
  ai.tactic = distance > STEER.arrive * 2 || ai.queued ? 'move' : 'idle';
  if (ai.mag < def.mag * AI.topUp) startReload(world, ally, def, false);
  if (ai.tactic === 'idle' && !ai.bridge && !(ai.back && ally.mode === 'follow')) idle(world, ally, dt); else ai.lookA = null;
}

/**
 * Off to the post once it is somewhere else than where the machine was going: its line moved on, it was given another one, or it gave up
 * on the way there. Those that stand set off each after its own delay; stragglers and those on the move go along at once.
 */
function keepStation(ally: Ally, def: AllyDef) {
  const { ai } = ally;
  if (ai.restT > 0) return;
  const off = dist(ai.postX, ai.postY, ai.queued ? ai.qx : ai.gx, ai.queued ? ai.qy : ai.gy);
  if (off > (ally.mode === 'hold' ? AI.leash : ai.tol)) queueGoal(ai, ai.postX, ai.postY, ai.far || ally.speed > AI.pose.walk ? 0 : roll(ai, def.reaction));
}

/** Habits when nothing happens: scan another direction, shift a step. */
function idle(world: World, ally: Ally, dt: number) {
  const ai = ally.ai;
  if (ai.lookA !== null) {
    if ((ai.lookT -= dt) <= 0) ai.lookA = null;
    return;
  }
  if ((ai.idleT -= dt) > 0) return;
  ai.idleT = roll(ai, IDLE.every);
  if (ai.rng.weighted(IDLE.weights) === 'look') {
    ai.lookA = lookAngle(world, ally);
    ai.lookT = roll(ai, IDLE.look);
    return;
  }
  const angle = ai.rng.next() * Math.PI * 2, radius = IDLE.shift * ai.rng.range(0.5, 1);
  const pointX = ally.x + Math.cos(angle) * radius, pointY = ally.y + Math.sin(angle) * radius;
  if (!overlapsObstacle(world.map, pointX, pointY, ally.radius) && dist(pointX, pointY, ai.postX, ai.postY) < IDLE.wander) goTo(ai, pointX, pointY);
}

/** A direction worth watching: away from the defended point, or out past the formation's flanks. */
function lookAngle(world: World, ally: Ally) {
  const squad = squadState(world), formation = squad.form, group = squad.groups.get(ally.ai.group)!;
  const base = ally.mode === 'follow'
    ? Math.atan2(formation.hy, formation.hx) + (ally.ai.slot % 2 ? 1 : -1) * IDLE.flank
    : Math.atan2(ally.y - group.cy, ally.x - group.cx);
  return base + (ally.ai.rng.next() - 0.5) * IDLE.lookSpread;
}

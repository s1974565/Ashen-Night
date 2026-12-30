// Decisions. think() runs on each ally's own clock (perception, then which tactic and goal); act() runs every step and
// sets the pace, queued goals and idle habits. Machines never hide: whatever they do, the weapon fires when it can.
//
// Every machine has a post: its place in the line of its group (ranks.js), or the one it defends. Tactics (also ally.state):
// 'idle' | 'move' calm (at its post, idle scanning), 'fight' (around its post, stepping out until the enemy is in reach),
// 'kite' (a melee swarm is on top of it: step back, still firing), plus 'flee' set by the step itself.
import { ALLY_AI } from '../../config/index.js';
import { clamp, dist, norm } from '../../core/math.js';
import { lineOfSight, overlapsObstacle } from '../terrain.js';
import { perceive } from './perceive.js';
import { callout } from './callouts.js';
import { squadState, roll } from './state.js';
import { startReload } from './weapon.js';

const AI = ALLY_AI, F = AI.formation, K = AI.kite, I = AI.idle, T = AI.steer;

/** Set the next goal at once (cancelling any queued one). */
function goTo(ai, x, y) {
  ai.gx = x;
  ai.gy = y;
  ai.queued = false;
}

/** Queue a goal that takes effect after `delay` s, so they do not all set off together; a queued goal only moves. */
function queueGoal(ai, x, y, delay) {
  if (!ai.queued) ai.moveDelay = delay;
  ai.qx = x;
  ai.qy = y;
  ai.queued = true;
}

// ---------------------------------------------------------------- think

/** Perceive and choose a tactic (on the ally's own clock). g: its group. */
export function think(world, a, def, g) {
  const ai = a.ai, roams = a.mode !== 'hold'; // its post moves on
  ai.think = roll(ai, AI.think);
  perceive(world, a, def, g);
  ai.engaged = !!ai.threat;
  if (ai.stuckN >= T.giveUp) { // no way there: stay put and look again later
    ai.stuckN = 0;
    ai.restT = roll(ai, T.rest);
    goTo(ai, a.x, a.y);
  }
  const off = dist(a.x, a.y, ai.postX, ai.postY);
  if (ai.back) { // a run for the next line (sim/director/defence.js): nothing else counts, and it knows the way
    ai.far = ai.useNav = true;
    ai.tactic = 'move';
    return goTo(ai, ai.postX, ai.postY);
  }
  if (ai.boards) { // to a carrier that fetches it (sim/director/ferry.js): the same, and by the way there until it is near
    ai.far = off > F.catchUp;
    ai.useNav = !!ai.way && (!ai.nears || !lineOfSight(world.map, a.x, a.y, ai.postX, ai.postY));
    ai.tactic = 'move';
    return goTo(ai, ai.postX, ai.postY);
  }
  ai.far = roams && off > F.catchUp;
  // whoever is stuck goes by the way there: a line that is free to the eye may be too narrow for its hull, beside a gate
  ai.useNav = roams && off > F.navUse[a.mode] && (a.mode === 'stand' ? !ai.nears : ai.stuckN > 0 || !lineOfSight(world.map, a.x, a.y, ai.gx, ai.gy));
  if (!ai.engaged) return calm(world, a);
  if (ai.role !== 'heavy' && ai.close && off < AI.leash) return kite(world, a);
  if (ai.kiteT > 0) return;
  ai.tactic = 'fight';
  if (ai.restT > 0) return;
  const { x, y } = ai.threat, short = lineOfSight(world.map, a.x, a.y, x, y) ? dist(x, y, ai.postX, ai.postY) - def.range * AI.near : 0;
  const step = clamp(short, 0, AI.stepOut[a.mode]), [ux, uy] = norm(x - ai.postX, y - ai.postY);
  goTo(ai, ai.postX + ux * step, ai.postY + uy * step);
}

/** Step away from the melee machines around it, drawn toward its post and never past the leash. */
function kite(world, a) {
  const { ai } = a, [ux, uy] = norm(ai.awayX, ai.awayY), [hx, hy] = norm(ai.postX - a.x, ai.postY - a.y);
  let gx = a.x + (ux + hx * K.home) * K.step - ai.postX, gy = a.y + (uy + hy * K.home) * K.step - ai.postY;
  const d = Math.hypot(gx, gy);
  if (d > AI.leash) { gx *= AI.leash / d; gy *= AI.leash / d; }
  goTo(ai, ai.postX + gx, ai.postY + gy);
  if (ai.tactic !== 'kite') callout(world, a, 'moving');
  ai.tactic = 'kite';
  ai.kiteT = roll(ai, K.hold);
}

/** Calm: back to the post, after a short breather if a fight just ended. */
function calm(world, a) {
  const { ai } = a;
  if (ai.tactic !== 'fight' && ai.tactic !== 'kite') return;
  goTo(ai, a.x, a.y);
  queueGoal(ai, ai.postX, ai.postY, roll(ai, F.regroup));
  ai.tactic = 'move';
}

// ---------------------------------------------------------------- act

/** Turn the tactic into this step's intent: ai.gx/gy (goal) and ai.pace (share of full speed). */
export function act(world, a, def, dt) {
  const ai = a.ai;
  if (ai.queued && (ai.moveDelay -= dt) <= 0) goTo(ai, ai.qx, ai.qy);
  ai.kiteT -= dt;
  ai.restT -= dt;
  const calmNow = ai.tactic === 'idle' || ai.tactic === 'move';
  if (calmNow) keepStation(a, def);
  const d = dist(a.x, a.y, ai.gx, ai.gy);
  ai.pace = ai.far ? def.sprint : ai.tactic === 'kite' ? K.pace : d > F.runDist ? 1 : def.walkFrac;
  if (!calmNow) { ai.lookA = null; return; }
  ai.tactic = d > T.arrive * 2 || ai.queued ? 'move' : 'idle';
  if (ai.mag < def.mag * AI.topUp) startReload(world, a, def, false);
  if (ai.tactic === 'idle') idle(world, a, dt); else ai.lookA = null;
}

/**
 * Off to the post once it is somewhere else than where the machine was going: its line moved on, it was given another one, or it gave up
 * on the way there. Those that stand set off each after its own delay; stragglers and those on the move go along at once.
 */
function keepStation(a, def) {
  const { ai } = a;
  if (ai.restT > 0) return;
  const off = dist(ai.postX, ai.postY, ai.queued ? ai.qx : ai.gx, ai.queued ? ai.qy : ai.gy);
  if (off > (a.mode === 'hold' ? AI.leash : ai.tol)) queueGoal(ai, ai.postX, ai.postY, ai.far || a.speed > AI.pose.walk ? 0 : roll(ai, def.reaction));
}

/** Habits when nothing happens: scan another direction, shift a step. */
function idle(world, a, dt) {
  const ai = a.ai;
  if (ai.lookA !== null) {
    if ((ai.lookT -= dt) <= 0) ai.lookA = null;
    return;
  }
  if ((ai.idleT -= dt) > 0) return;
  ai.idleT = roll(ai, I.every);
  if (ai.rng.weighted(I.weights) === 'look') {
    ai.lookA = lookAngle(world, a);
    ai.lookT = roll(ai, I.look);
    return;
  }
  const ang = ai.rng.next() * Math.PI * 2, r = I.shift * ai.rng.range(0.5, 1);
  const x = a.x + Math.cos(ang) * r, y = a.y + Math.sin(ang) * r;
  if (!overlapsObstacle(world.map, x, y, a.radius) && dist(x, y, ai.postX, ai.postY) < I.wander) goTo(ai, x, y);
}

/** A direction worth watching: away from the defended point, or out past the formation's flanks. */
function lookAngle(world, a) {
  const sq = squadState(world), f = sq.form, g = sq.groups.get(a.ai.group);
  const base = a.mode === 'follow'
    ? Math.atan2(f.hy, f.hx) + (a.ai.slot % 2 ? 1 : -1) * I.flank
    : Math.atan2(a.y - g.cy, a.x - g.cx);
  return base + (a.ai.rng.next() - 0.5) * I.lookSpread;
}

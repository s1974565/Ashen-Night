// Decisions. think() runs on each ally's own clock (perception, then which tactic and goal); act() runs every step and
// sets the pace, queued goals and idle habits. Machines never hide: whatever they do, the weapon fires when it can.
//
// Tactics (also ally.state): 'idle' | 'move' calm (formation slot or post, idle scanning), 'fight' (hold the firing
// line), 'kite' (a melee swarm is on top of it: step back, still firing), plus 'flee' set by the step itself.
import { ALLY_AI } from '../../config/index.js';
import { dist, norm } from '../../core/math.js';
import { lineOfSight, overlapsObstacle } from '../terrain.js';
import { perceive } from './perceive.js';
import { callout } from './callouts.js';
import { squadState, slotPoint, roll } from './state.js';
import { startReload } from './weapon.js';

const AI = ALLY_AI, F = AI.formation, H = AI.hold, K = AI.kite, I = AI.idle, T = AI.steer;
const P = [0, 0];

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

/** Where this ally stands when nothing presses it: its formation slot, or its post. */
function station(world, a) {
  if (a.mode === 'follow') slotPoint(world, a, P);
  else { P[0] = a.ai.postX; P[1] = a.ai.postY; }
}

// ---------------------------------------------------------------- think

/** Perceive and choose a tactic (on the ally's own clock). g: its group, whose centre is the player for followers. */
export function think(world, a, def, g) {
  const ai = a.ai, follow = a.mode === 'follow';
  ai.think = roll(ai, AI.think);
  perceive(world, a, def, g);
  ai.engaged = !!ai.threat && ai.threatD < def.range * AI.engage;
  if (ai.stuckN >= T.giveUp) { // no way there: stay put and look again later
    ai.stuckN = 0;
    ai.restT = roll(ai, T.rest);
    goTo(ai, a.x, a.y);
  }
  const roams = follow || a.mode === 'push'; // its place moves on
  const off = follow ? dist(a.x, a.y, g.cx, g.cy) : dist(a.x, a.y, ai.postX, ai.postY);
  ai.far = roams && off > F.catchUp;
  ai.useNav = roams && off > (follow ? F.navUse : F.navPush) && !lineOfSight(world.map, a.x, a.y, ai.gx, ai.gy);
  if (!ai.engaged) return calm(world, a);
  const leash = follow ? F.leash : H.leash;
  if (ai.role !== 'heavy' && ai.close && off < leash) return kite(world, a, g, leash);
  if (ai.kiteT > 0) return;
  ai.tactic = 'fight';
  if (ai.restT > 0) return;
  station(world, a);
  if (!follow && ai.threatD > def.range * H.near) { // step out toward the threat
    const [ux, uy] = norm(ai.threat.x - P[0], ai.threat.y - P[1]);
    P[0] += ux * H.lean;
    P[1] += uy * H.lean;
  }
  goTo(ai, P[0], P[1]);
}

/** Step away from the melee machines around it, drifting to the far side of what it protects, never past the leash. */
function kite(world, a, g, leash) {
  const ai = a.ai, f = squadState(world).form, follow = a.mode === 'follow';
  const ax = follow ? g.cx : ai.postX, ay = follow ? g.cy : ai.postY;
  const [ux, uy] = norm(ai.awayX, ai.awayY);
  const [hx, hy] = follow ? norm(ax - f.hx * F.line.radius - a.x, ay - f.hy * F.line.radius - a.y) : norm(ax - a.x, ay - a.y);
  let gx = a.x + (ux + hx * K.home) * K.step - ax, gy = a.y + (uy + hy * K.home) * K.step - ay;
  const d = Math.hypot(gx, gy);
  if (d > leash) { gx *= leash / d; gy *= leash / d; }
  goTo(ai, ax + gx, ay + gy);
  if (ai.tactic !== 'kite') callout(world, a, 'moving');
  ai.tactic = 'kite';
  ai.kiteT = roll(ai, K.hold);
}

/** Calm: back to the formation or the post, after a short breather if a fight just ended. */
function calm(world, a) {
  const ai = a.ai;
  if (ai.tactic === 'fight' || ai.tactic === 'kite') {
    station(world, a);
    goTo(ai, a.x, a.y);
    ai.formRev = squadState(world).form.rev;
    queueGoal(ai, P[0], P[1], roll(ai, F.regroup));
    ai.tactic = 'move';
  }
}

// ---------------------------------------------------------------- act

/** Turn the tactic into this step's intent: ai.gx/gy (goal) and ai.pace (share of full speed). */
export function act(world, a, def, dt) {
  const ai = a.ai;
  if (ai.queued && (ai.moveDelay -= dt) <= 0) goTo(ai, ai.qx, ai.qy);
  ai.kiteT -= dt;
  ai.restT -= dt;
  const calmNow = ai.tactic === 'idle' || ai.tactic === 'move';
  if (calmNow) keepStation(world, a, def);
  const d = dist(a.x, a.y, ai.gx, ai.gy);
  ai.pace = ai.far ? def.sprint : ai.tactic === 'kite' ? K.pace : d > F.runDist ? 1 : def.walkFrac;
  if (!calmNow) { ai.lookA = null; return; }
  ai.tactic = d > T.arrive * 2 || ai.queued ? 'move' : 'idle';
  if (ai.mag < def.mag * AI.topUp) startReload(world, a, def, false);
  if (ai.tactic === 'idle') idle(world, a, dt); else ai.lookA = null;
}

/**
 * Followers take their new place when the formation re-forms, each after its own delay; stragglers at once. A defender sets off
 * when its post is somewhere else than where it was going: it was given another one, or gave up on the way there; on a push
 * it goes along with its company.
 */
function keepStation(world, a, def) {
  const ai = a.ai, { rev } = squadState(world).form;
  if (ai.restT > 0) return;
  if (a.mode !== 'follow') {
    if (!ai.queued && dist(ai.gx, ai.gy, ai.postX, ai.postY) > (a.mode === 'push' ? ai.tol : H.leash)) goTo(ai, ai.postX, ai.postY);
    return;
  }
  if (ai.formRev === rev && !ai.far) return;
  ai.formRev = rev;
  slotPoint(world, a, P);
  if (ai.far) goTo(ai, P[0], P[1]);
  else if (dist(P[0], P[1], ai.queued ? ai.qx : ai.gx, ai.queued ? ai.qy : ai.gy) > ai.tol) {
    queueGoal(ai, P[0], P[1], a.speed > AI.pose.walk ? 0 : roll(ai, def.reaction));
  }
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
  if (!overlapsObstacle(world.map, x, y, a.radius) && (a.mode === 'follow' || dist(x, y, ai.postX, ai.postY) < H.wander)) goTo(ai, x, y);
}

/** A direction worth watching: away from the defended point, or out past the formation's flanks. */
function lookAngle(world, a) {
  const sq = squadState(world), f = sq.form, g = sq.groups.get(a.ai.group);
  const base = a.mode === 'follow'
    ? Math.atan2(f.hy, f.hx) + (a.ai.slot % 2 ? 1 : -1) * I.flank
    : Math.atan2(a.y - g.cy, a.x - g.cx);
  return base + (a.ai.rng.next() - 0.5) * I.lookSpread;
}

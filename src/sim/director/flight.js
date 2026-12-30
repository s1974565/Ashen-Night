// A carrier of the convoy that finds itself on marked ground gets off it (CONVOY.flee): on along the road, off to a side or backwards, whichever is out of it first by its own slow engine.
// It leaves the road's rails for that and drives by its wheels: a nose that turns only as it rolls, no way through walls, deep water, steep ground or its neighbours. Out of it, it stands
// until the road before it is clear, and comes back into the column where the road lies next to it. It knows nothing of what stands on the road: how far the road is free comes from outside.
//
// truck.flee: null (on the road's rails) | {phase 'out' | 'wait' | 'back', plan {side (rad off its nose, or null: along the road), back (in reverse)} | null (no way out: it stays), think (s until it looks again), stuck (s it has been
// on its way back)}. truck.yaw: how far the nose still points off the road after that, fading out.
import { CONVOY, ALLIES } from '../../config/index.js';
import { alongPoly } from '../../core/geom.js';
import { angleDiff, clamp } from '../../core/math.js';
import { underFire } from '../marks.js';
import { heightAt, overlapsObstacle, terrainSpeed } from '../terrain.js';

const F = CONVOY.flee, D = CONVOY.drive, W = CONVOY.wreck;

/** Does what is called lie over (x, y), or `more` beside it? On this road the drivers get out of the way of everything, whoever called it. */
export const markedAt = (world, x, y, more) => underFire(world, x, y, more, true);

/** A place to steer for, `s` along the road, which runs on straight past both of its ends: at the border a carrier still has a way to line up with. */
function ahead(road, s) {
  const { x, y, tx, ty } = alongPoly(road.pts, road.cum, s), past = s - clamp(s, 0, road.end);
  return [x + tx * past, y + ty * past];
}

/** Where t is, seen from the road: puts `s` and `lat` to the point next to it. */
function project({ pts, cum }, t) {
  let bd = Infinity, bs = t.s, bl = t.lat;
  for (let i = 0; i < pts.length - 1; i++) {
    if (cum[i + 1] < t.s - F.near || cum[i] > t.s + F.near) continue;
    const [ax, ay] = pts[i], len = cum[i + 1] - cum[i] || 1, ux = (pts[i + 1][0] - ax) / len, uy = (pts[i + 1][1] - ay) / len;
    const along = clamp((t.x - ax) * ux + (t.y - ay) * uy, 0, len), dx = t.x - ax - ux * along, dy = t.y - ay - uy * along, d = dx * dx + dy * dy;
    if (d >= bd) continue;
    bd = d; bs = cum[i] + along; bl = Math.sign(dy * ux - dx * uy || 1) * Math.sqrt(d);
  }
  t.s = bs;
  t.lat = bl;
}

/** Ground a carrier can stand on, coming from (fx, fy). */
function drivable(world, x, y, fx, fy) {
  const { map, arena } = world, r = F.body.half;
  if (x < r * 2 || y < r * 2 || x > arena.w - r * 2 || y > arena.h - r * 2 || overlapsObstacle(map, x, y, r) || terrainSpeed(map, x, y) < F.wade) return false;
  return Math.abs(heightAt(map, x, y) - heightAt(map, fx, fy)) < F.steep * Math.hypot(x - fx, y - fy) + 1;
}

/** What else drives there: the other carriers, and the tanks that go with them. */
const neighbours = (world, t) => [...world.trucks.filter((o) => o !== t && o.state === 'driving'), ...world.allies.filter((a) => !a.dead && ALLIES[a.type]?.heavyweight)];

/** Would t, at (x, y) with its nose at (c, s), touch o, `after` s from now? One that stands too near already may always draw away from it. */
function touches(t, o, x, y, c, s, after) {
  const v = o.v ?? 0, h = o.heading ?? 0;
  after = Math.min(after, o.flee ? 1.2 : 2.5); // one that gets off the road as well stops again soon
  const ox = o.x + Math.cos(h) * v * after - x, oy = o.y + Math.sin(h) * v * after - y, { long, wide } = F.body;
  // how much more of its breadth lies across, the more the two are turned to one another
  const turned = Math.abs(Math.sin(angleDiff(Math.atan2(s, c), h)));
  return Math.abs(ox * c + oy * s) < long * (1 - 0.35 * turned) && Math.abs(oy * c - ox * s) < wide + (long / 2 - wide / 2) * turned && Math.hypot(ox, oy) < Math.hypot(o.x - t.x, o.y - t.y);
}

/** Do the hulls of a and b meet? By the axes of both. */
function bump(a, b) {
  const { hull: [L, HALF] } = F.body, dx = b.x - a.x, dy = b.y - a.y, bh = b.heading ?? b.facing ?? 0;
  if (dx * dx + dy * dy > 4 * (L * L + HALF * HALF)) return false;
  const c = Math.abs(Math.cos(bh - a.heading)), s = Math.abs(Math.sin(bh - a.heading)), along = L + L * c + HALF * s, across = HALF + L * s + HALF * c;
  return [a.heading, bh].every((h) => Math.abs(dx * Math.cos(h) + dy * Math.sin(h)) < along && Math.abs(dy * Math.cos(h) - dx * Math.sin(h)) < across);
}

/** The way the nose has to point for a plan, right now. */
function noseFor(road, plan, x, y, s, base) {
  if (plan.side !== null) return base + plan.side;
  const [tx, ty] = ahead(road, s + (plan.back ? -F.look : F.look)), a = Math.atan2(ty - y, tx - x);
  return plan.back ? a + Math.PI : a;
}

/** One step by the wheels: it turns only as it rolls. */
function roll(o, nose, dt) {
  const most = (Math.abs(o.v) / F.turn) * dt;
  o.heading += clamp(angleDiff(o.heading, nose), -most, most);
  o.x += Math.cos(o.heading) * o.v * dt;
  o.y += Math.sin(o.heading) * o.v * dt;
}

const speedUp = (v, want, dt) => v + clamp(want - v, -(v > 0 ? D.brake : D.accel) * dt, (v < 0 ? D.brake : D.accel) * dt);

/** Drives a plan ahead of time: how many s until it is off the marked ground, or Infinity, and how many it gets on at all. */
function trial(world, road, t, plan, fast, others, free) {
  const { dt, most } = F.trial, o = { x: t.x, y: t.y, heading: t.heading, v: t.v }, base = t.heading;
  let s = t.s;
  for (let at = dt; at <= most; at += dt) {
    const fx = o.x, fy = o.y;
    o.v = speedUp(o.v, plan.back ? -F.reverse : fast, dt);
    s += o.v * dt;
    roll(o, noseFor(road, plan, o.x, o.y, s, base), dt);
    const c = Math.cos(o.heading), n = Math.sin(o.heading), onRails = plan.side === null && Math.abs(t.lat) < F.off;
    if (s > free && !plan.back) return { out: Infinity, on: at };
    if (!onRails && !drivable(world, o.x, o.y, fx, fy)) return { out: Infinity, on: at };
    // those behind on the road back up as well, those before it drive on: they are where they will be by then
    if (others.some((k) => !(plan.back && plan.side === null && k.s < t.s && !k.flee) && touches(t, k, o.x, o.y, c, n, at))) return { out: Infinity, on: at };
    if (!markedAt(world, o.x, o.y, F.clear)) return { out: at, on: at };
  }
  return { out: Infinity, on: most };
}

const PLANS = [{ side: null, back: false }, { side: null, back: true }];
for (const a of F.sides) PLANS.push({ side: a, back: false }, { side: -a, back: false });
for (const a of F.backing) PLANS.push({ side: a, back: true }, { side: -a, back: true });

/** The way that is out of it first; with none, the one that gets on the farthest. It keeps to the one it has unless another is well ahead of it. */
function choose(world, road, t, fast, free) {
  const others = neighbours(world, t);
  const askew = angleDiff(headingAt(road, t.s), t.heading);
  let best = null, cost = Infinity;
  for (const plan of PLANS) {
    if (Math.abs(askew + (plan.side ?? -askew)) > F.askew) continue; // it does not turn round
    const { out, on } = trial(world, road, t, plan, fast, others, free), is = out < Infinity ? out + F.dear * Math.abs(plan.side === null ? 0 : askew + plan.side) : F.trial.most * 4 - on, same = t.flee.plan && t.flee.plan.kind === PLANS.indexOf(plan);
    if (on <= F.trial.dt * 2 && out === Infinity) continue; // it could not even start
    const k = is - (same ? F.keep : 0);
    if (k < cost) { cost = k; best = plan; }
  }
  if (!best) return null;
  return { ...best, nose: best.side === null ? null : t.heading + best.side, kind: PLANS.indexOf(best) };
}

/** Stands something right before (or behind) it, where it is rolling to? It looks as far as it takes to stop. */
function blocked(world, t, back, onRails) {
  const k = back ? -1 : 1, c = Math.cos(t.heading), s = Math.sin(t.heading), stop = 14 + (t.v * t.v) / (2 * D.brake), others = neighbours(world, t).filter((o) => ((o.x - t.x) * c + (o.y - t.y) * s) * k > 0); // nobody waits for the one behind
  for (const step of [stop * 0.4, stop]) {
    const x = t.x + c * k * step, y = t.y + s * k * step;
    if ((!onRails && !drivable(world, x, y, t.x, t.y)) || others.some((o) => touches(t, o, x, y, c, s, 0))) return true;
  }
  return false;
}

/** Is it on marked ground, so that it has to go? Then it leaves the rails. */
export function startle(world, t) {
  if (t.flee || !markedAt(world, t.x, t.y, F.within)) return false;
  t.flee = { phase: 'out', plan: null, think: 0, stuck: 0 };
  return true;
}

/** Back on the road's rails, its nose swinging in. */
function rejoin(road, t) {
  t.flee = null;
  const { tx, ty } = alongPoly(road.pts, road.cum, t.s);
  t.yaw = angleDiff(Math.atan2(ty, tx), t.heading);
  t.v = Math.max(0, t.v);
}

/** One lost on the way stays where it is; or rolls out, if it is still on the road. */
export function giveUp(road, t) {
  if (!t.flee) return;
  rejoin(road, t);
  if (Math.abs(t.lat) < W.off) t.push = Math.sign(t.lat || t.side);
}

/**
 * A step of a carrier off its rails. cruise: how fast it could drive here on any other day; before: the one it follows in the column (or none); free: how far along the road the way is free.
 */
export function flee(world, road, t, { cruise, before, free, clear }, dt) {
  const f = t.flee, hot = markedAt(world, t.x, t.y, f.phase === 'out' ? F.clear : F.within);
  let want = 0, nose = t.heading;
  f.think -= dt;
  if (hot) {
    if (f.phase !== 'out') Object.assign(f, { phase: 'out', plan: null, think: 0 });
    const fast = cruise * F.faster;
    if (f.think <= 0) {
      f.plan = choose(world, road, t, fast, free);
      f.think = F.think;
    }
    if (f.plan) {
      const { back, side } = f.plan, onRails = side === null && Math.abs(t.lat) < F.off;
      nose = side === null ? noseFor(road, f.plan, t.x, t.y, t.s, 0) : f.plan.nose;
      if (!blocked(world, t, back, onRails)) want = back ? -F.reverse : fast;
    }
  } else {
    // out of it: it stands until the way back is clear, then falls in behind the one before it
    if (f.phase === 'out') Object.assign(f, { phase: 'wait', stuck: 0, plan: null, think: 0 });
    if (inLine(road, t)) return rejoin(road, t);
    const [tx, ty] = ahead(road, t.s + F.look), room = before ? before.s - t.s - D.gap : free - t.s;
    const late = f.stuck > F.patience, open = clear > 0 && (room > 0 || late) && !markedAt(world, tx, ty, F.clear) && !markedAt(world, (tx + t.x) / 2, (ty + t.y) / 2, F.clear);
    f.phase = open ? 'back' : 'wait';
    f.stuck = clear > 0 ? f.stuck + dt * (Math.abs(t.v) < 10 ? 1 : 0.3) : 0;
    if (open) { // late: it stops weighing its ways and drives for the road through what is in its way, in the end through its neighbours too, for none may be left behind
      if (f.think <= 0) {
        f.plan = late ? TURNS[0] : wayBack(world, road, t, cruise);
        f.think = F.lead;
      }
      if (f.plan && (f.stuck > F.patience * 2 || !blocked(world, t, f.plan.back, true))) {
        want = f.plan.back ? -F.reverse : cruise;
        nose = f.plan.turn ? t.heading + f.plan.turn : noseFor(road, ONWARD, t.x, t.y, t.s, 0);
      }
    }
  }
  t.v = speedUp(t.v, want, dt);
  const { x, y, heading } = t;
  roll(t, nose, dt);
  if (f.stuck < F.patience * 2 && neighbours(world, t).some((o) => bump(t, o) && Math.hypot(o.x - t.x, o.y - t.y) < Math.hypot(o.x - x, o.y - y))) Object.assign(t, { x, y, heading, v: 0 });
  project(road, t);
}

const ONWARD = { side: null, back: false };
/** What it can do for a moment on its way back before it heads for the road: hold the wheel to a side or straight, forwards or in reverse. */
const TURNS = [{ turn: 0, back: false }, { turn: 1, back: false }, { turn: -1, back: false }, { turn: 0.01, back: true }, { turn: 1, back: true }, { turn: -1, back: true }];

/** So near the middle of the road and its direction that it is on its rails again. */
const inLine = (road, t) => Math.abs(t.lat) < F.railed && Math.abs(angleDiff(t.heading, headingAt(road, t.s))) < F.inLine;

/** What to do for the next moment so that it is back on the road soonest: each is driven ahead of time. */
function wayBack(world, road, t, cruise) {
  const others = neighbours(world, t), { dt, back: most } = F.trial;
  let best = null, cost = Infinity;
  for (const plan of TURNS) {
    const o = { x: t.x, y: t.y, heading: t.heading, v: t.v, s: t.s, lat: t.lat };
    let at = 0, home = false, clean = true;
    while (at < most && !home && clean) {
      const first = at < F.lead, fx = o.x, fy = o.y;
      at += dt;
      o.v = speedUp(o.v, first && plan.back ? -F.reverse : cruise, dt);
      roll(o, first && plan.turn ? o.heading + plan.turn : noseFor(road, ONWARD, o.x, o.y, o.s, 0), dt);
      project(road, o);
      clean = (Math.abs(o.lat) < F.off || drivable(world, o.x, o.y, fx, fy)) && !others.some((k) => touches(t, k, o.x, o.y, Math.cos(o.heading), Math.sin(o.heading), at));
      home = inLine(road, o);
    }
    if (at <= dt && !clean) continue; // it cannot even start
    const k = home && clean ? at : most * 2 - at + Math.abs(o.lat) / 100;
    if (k < cost) { cost = k; best = plan; }
  }
  return best;
}

const headingAt = (road, s) => { const { tx, ty } = alongPoly(road.pts, road.cum, s); return Math.atan2(ty, tx); };

import type { World } from '../types.ts';
import type { Drive, Escape, Road, Truck } from './types.ts';
// A carrier of the convoy that finds itself on marked ground gets off it (CONVOY.flee): on along the road, off to a side or backwards, whichever is out of it first by its own slow engine.
// It leaves the road's rails for that and drives by its wheels: a nose that turns only as it rolls, no way through walls, deep water, steep ground or its neighbours. Out of it, it stands
// until the road before it is clear, and comes back into the column where the road lies next to it. It knows nothing of what stands on the road: how far the road is free comes from outside.
//
// truck.flee: null (on the road's rails) | {phase 'out' | 'wait' | 'back', plan {side (rad off its nose, or null: along the road), back (in reverse)} | null (no way out: it stays), think (s until it looks again), stuck (s it has been
// on its way back)}. truck.yaw: how far the nose still points off the road after that, fading out.
import { CONVOY, ALLIES } from '../../config/index.ts';
import { alongPoly } from '../../core/geom.ts';
import { angleDiff, clamp } from '../../core/math.ts';
import { underFire } from '../marks.ts';
import { heightAt, overlapsObstacle, terrainSpeed } from '../terrain.ts';

const FLEE = CONVOY.flee, DRIVE = CONVOY.drive, WRECK = CONVOY.wreck;

/** Does what is called lie over (x, y), or `more` beside it? On this road the drivers get out of the way of everything, whoever called it. */
export const markedAt = (world: World, positionX: number, positionY: number, more: number) => underFire(world, positionX, positionY, more, true);

/** A place to steer for, `s` along the road, which runs on straight past both of its ends: at the border a carrier still has a way to line up with. */
function ahead(road: Road, distanceAlong: number) {
  const { x: positionX, y: positionY, tx, ty } = alongPoly(road.pts, road.cum, distanceAlong), past = distanceAlong - clamp(distanceAlong, 0, road.end);
  return [positionX + tx * past, positionY + ty * past];
}

/** Project the vehicle onto the road, considering only segments in reach of its previous position. */
function project({ pts, cum }: Road, drive: Drive) {
  const from = drive.s - FLEE.near, to = drive.s + FLEE.near;
  let first = 0, end = pts.length - 1;
  while (first < end) {
    const middle = (first + end) >>> 1;
    if (cum[middle + 1] < from) first = middle + 1;
    else end = middle;
  }
  let bestSquared = Infinity, distanceAlong = drive.s, lateral = drive.lat;
  for (let index = first; index < pts.length - 1 && cum[index] <= to; index++) {
    const [ax, ay] = pts[index], length = cum[index + 1] - cum[index] || 1;
    const ux = (pts[index + 1][0] - ax) / length, uy = (pts[index + 1][1] - ay) / length;
    const along = clamp((drive.x - ax) * ux + (drive.y - ay) * uy, 0, length);
    const dx = drive.x - ax - ux * along, dy = drive.y - ay - uy * along, squared = dx * dx + dy * dy;
    if (squared >= bestSquared) continue;
    bestSquared = squared;
    distanceAlong = cum[index] + along;
    lateral = Math.sign(dy * ux - dx * uy || 1) * Math.sqrt(squared);
  }
  drive.s = distanceAlong;
  drive.lat = lateral;
}

/** Ground a carrier can stand on, coming from (fx, fy). */
function drivable(world: World, positionX: number, positionY: number, fx: number, fy: number) {
  const { map, arena } = world, radius = FLEE.body.half;
  if (positionX < radius * 2 || positionY < radius * 2 || positionX > arena.w - radius * 2 || positionY > arena.h - radius * 2 || overlapsObstacle(map, positionX, positionY, radius) || terrainSpeed(map, positionX, positionY) < FLEE.wade) return false;
  return Math.abs(heightAt(map, positionX, positionY) - heightAt(map, fx, fy)) < FLEE.steep * Math.hypot(positionX - fx, positionY - fy) + 1;
}

/** What else drives there: the other carriers, and the tanks that go with them. */
type Neighbour = { x: number; y: number; heading?: number; facing?: number; v?: number; s?: number; flee?: Truck['flee'] };
const neighbours = (world: World, truck: Truck) => [
  ...world.trucks.filter((otherTruck) => otherTruck !== truck && otherTruck.state === 'driving'),
  ...world.allies.filter((ally) => !ally.dead && ALLIES[ally.type]?.heavyweight)
];

/** Would t, at (x, y) with its nose at (c, s), touch o, `after` s from now? One that stands too near already may always draw away from it. */
function touches(truck: Truck, neighbour: Neighbour, positionX: number, positionY: number, cosine: number, sine: number, after: number) {
  const speed = neighbour.v ?? 0, heading = neighbour.heading ?? 0;
  after = Math.min(after, neighbour.flee ? 1.2 : 2.5); // one that gets off the road as well stops again soon
  const ox = neighbour.x + Math.cos(heading) * speed * after - positionX, oy = neighbour.y + Math.sin(heading) * speed * after - positionY, { long, wide } = FLEE.body;
  // how much more of its breadth lies across, the more the two are turned to one another
  const turned = Math.abs(Math.sin(angleDiff(Math.atan2(sine, cosine), heading)));
  return Math.abs(ox * cosine + oy * sine) < long * (1 - 0.35 * turned) && Math.abs(oy * cosine - ox * sine) < wide + (long / 2 - wide / 2) * turned && Math.hypot(ox, oy) < Math.hypot(neighbour.x - truck.x, neighbour.y - truck.y);
}

/** Do the hulls of a and b meet? By the axes of both. */
function bump(drive: Drive, neighbour: Neighbour) {
  const { hull: [length, HALF] } = FLEE.body, dx = neighbour.x - drive.x, dy = neighbour.y - drive.y, bh = neighbour.heading ?? neighbour.facing ?? 0;
  if (dx * dx + dy * dy > 4 * (length * length + HALF * HALF)) return false;
  const cosine = Math.abs(Math.cos(bh - drive.heading)), sine = Math.abs(Math.sin(bh - drive.heading)), along = length + length * cosine + HALF * sine, across = HALF + length * sine + HALF * cosine;
  return [drive.heading, bh].every((heading) => Math.abs(dx * Math.cos(heading) + dy * Math.sin(heading)) < along && Math.abs(dy * Math.cos(heading) - dx * Math.sin(heading)) < across);
}

/** The way the nose has to point for a plan, right now. */
function noseFor(road: Road, plan: Escape, positionX: number, positionY: number, distanceAlong: number, base: number) {
  if (plan.side !== null) return base + plan.side;
  const [tx, ty] = ahead(road, distanceAlong + (plan.back ? -FLEE.look : FLEE.look)), angle = Math.atan2(ty - positionY, tx - positionX);
  return plan.back ? angle + Math.PI : angle;
}

/** One step by the wheels: it turns only as it rolls. */
function roll(vehicle: Omit<Drive, "lat" | "s">, nose: number, deltaTime: number) {
  const most = (Math.abs(vehicle.v) / FLEE.turn) * deltaTime;
  vehicle.heading += clamp(angleDiff(vehicle.heading, nose), -most, most);
  vehicle.x += Math.cos(vehicle.heading) * vehicle.v * deltaTime;
  vehicle.y += Math.sin(vehicle.heading) * vehicle.v * deltaTime;
}

const speedUp = (speed: number, want: number, deltaTime: number) => speed + clamp(
  want - speed, -(speed > 0 ? DRIVE.brake : DRIVE.accel) * deltaTime,
  (speed < 0 ? DRIVE.brake : DRIVE.accel) * deltaTime
);

/** Drives a plan ahead of time: how many s until it is off the marked ground, or Infinity, and how many it gets on at all. */
function trial(world: World, road: Road, truck: Truck, plan: Escape, fast: number, others: Neighbour[], free: number) {
  const { dt: deltaTime, most } = FLEE.trial, other = { x: truck.x, y: truck.y, heading: truck.heading, v: truck.v }, base = truck.heading;
  let distanceAlong = truck.s;
  for (let at = deltaTime; at <= most; at += deltaTime) {
    const fx = other.x, fy = other.y;
    other.v = speedUp(other.v, plan.back ? -FLEE.reverse : fast, deltaTime);
    distanceAlong += other.v * deltaTime;
    roll(other, noseFor(road, plan, other.x, other.y, distanceAlong, base), deltaTime);
    const cosine = Math.cos(other.heading), sine = Math.sin(other.heading), onRails = plan.side === null && Math.abs(truck.lat) < FLEE.off;
    if (distanceAlong > free && !plan.back) return { out: Infinity, on: at };
    if (!onRails && !drivable(world, other.x, other.y, fx, fy)) return { out: Infinity, on: at };
    // those behind on the road back up as well, those before it drive on: they are where they will be by then
    if (others.some((neighbour) => !(plan.back && plan.side === null && neighbour.s! < truck.s && !neighbour.flee) && touches(truck, neighbour, other.x, other.y, cosine, sine, at))) return { out: Infinity, on: at };
    if (!markedAt(world, other.x, other.y, FLEE.clear)) return { out: at, on: at };
  }
  return { out: Infinity, on: most };
}

const PLANS: Escape[] = [{ side: null, back: false }, { side: null, back: true }];
for (const angle of FLEE.sides) PLANS.push({ side: angle, back: false }, { side: -angle, back: false });
for (const angle of FLEE.backing) PLANS.push({ side: angle, back: true }, { side: -angle, back: true });

/** The way that is out of it first; with none, the one that gets on the farthest. It keeps to the one it has unless another is well ahead of it. */
function choose(world: World, road: Road, truck: Truck, fast: number, free: number) {
  const others = neighbours(world, truck);
  const askew = angleDiff(headingAt(road, truck.s), truck.heading);
  let best = null, cost = Infinity;
  for (const plan of PLANS) {
    if (Math.abs(askew + (plan.side ?? -askew)) > FLEE.askew) continue; // it does not turn round
    const { out, on } = trial(world, road, truck, plan, fast, others, free), is = out < Infinity ? out + FLEE.dear * Math.abs(plan.side === null ? 0 : askew + plan.side) : FLEE.trial.most * 4 - on, same = truck.flee!.plan && truck.flee!.plan.kind === PLANS.indexOf(plan);
    if (on <= FLEE.trial.dt * 2 && out === Infinity) continue; // it could not even start
    const slot = is - (same ? FLEE.keep : 0);
    if (slot < cost) { cost = slot; best = plan; }
  }
  if (!best) return null;
  return { ...best, nose: best.side === null ? null : truck.heading + best.side, kind: PLANS.indexOf(best) };
}

/** Stands something right before (or behind) it, where it is rolling to? It looks as far as it takes to stop. */
function blocked(world: World, truck: Truck, back: boolean, onRails: boolean) {
  const key = back ? -1 : 1, cosine = Math.cos(truck.heading), sine = Math.sin(truck.heading), stop = 14 + (truck.v * truck.v) / (2 * DRIVE.brake), others = neighbours(world, truck).filter((ally) => ((ally.x - truck.x) * cosine + (ally.y - truck.y) * sine) * key > 0); // nobody waits for the one behind
  for (const step of [stop * 0.4, stop]) {
    const positionX = truck.x + cosine * key * step, positionY = truck.y + sine * key * step;
    if ((!onRails && !drivable(world, positionX, positionY, truck.x, truck.y)) || others.some((ally) => touches(truck, ally, positionX, positionY, cosine, sine, 0))) return true;
  }
  return false;
}

/** Is it on marked ground, so that it has to go? Then it leaves the rails. */
export function startle(world: World, truck: Truck) {
  if (truck.flee || !markedAt(world, truck.x, truck.y, FLEE.within)) return false;
  truck.flee = { phase: 'out', plan: null, think: 0, stuck: 0 };
  return true;
}

/** Back on the road's rails, its nose swinging in. */
function rejoin(road: Road, truck: Truck) {
  truck.flee = null;
  const { tx, ty } = alongPoly(road.pts, road.cum, truck.s);
  truck.yaw = angleDiff(Math.atan2(ty, tx), truck.heading);
  truck.v = Math.max(0, truck.v);
}

/** One lost on the way stays where it is; or rolls out, if it is still on the road. */
export function giveUp(road: Road, truck: Truck) {
  if (!truck.flee) return;
  rejoin(road, truck);
  if (Math.abs(truck.lat) < WRECK.off) truck.push = Math.sign(truck.lat || truck.side);
}

/**
 * A step of a carrier off its rails. cruise: how fast it could drive here on any other day; before: the one it follows in the column (or none); free: how far along the road the way is free.
 */
export function flee(world: World, road: Road, truck: Truck, { cruise, before, free, clear }: {cruise: number, before?: Truck | null, free: number, clear: number}, deltaTime: number) {
  const flee = truck.flee!, hot = markedAt(world, truck.x, truck.y, flee.phase === 'out' ? FLEE.clear : FLEE.within);
  let want = 0, nose = truck.heading;
  flee.think -= deltaTime;
  if (hot) {
    if (flee.phase !== 'out') Object.assign(flee, { phase: 'out', plan: null, think: 0 });
    const fast = cruise * FLEE.faster;
    if (flee.think <= 0) {
      flee.plan = choose(world, road, truck, fast, free);
      flee.think = FLEE.think;
    }
    if (flee.plan) {
      const { back, side } = flee.plan, onRails = side === null && Math.abs(truck.lat) < FLEE.off;
      nose = side === null ? noseFor(road, flee.plan, truck.x, truck.y, truck.s, 0) : flee.plan.nose!;
      if (!blocked(world, truck, back, onRails)) want = back ? -FLEE.reverse : fast;
    }
  } else {
    // out of it: it stands until the way back is clear, then falls in behind the one before it
    if (flee.phase === 'out') Object.assign(flee, { phase: 'wait', stuck: 0, plan: null, think: 0 });
    if (inLine(road, truck)) return rejoin(road, truck);
    const [tx, ty] = ahead(road, truck.s + FLEE.look), room = before ? before.s - truck.s - DRIVE.gap : free - truck.s;
    const late = flee.stuck > FLEE.patience, open = clear > 0 && (room > 0 || late) && !markedAt(world, tx, ty, FLEE.clear) && !markedAt(world, (tx + truck.x) / 2, (ty + truck.y) / 2, FLEE.clear);
    flee.phase = open ? 'back' : 'wait';
    flee.stuck = clear > 0 ? flee.stuck + deltaTime * (Math.abs(truck.v) < 10 ? 1 : 0.3) : 0;
    if (open) { // late: it stops weighing its ways and drives for the road through what is in its way, in the end through its neighbours too, for none may be left behind
      if (flee.think <= 0) {
        flee.plan = late ? TURNS[0] : wayBack(world, road, truck, cruise);
        flee.think = FLEE.lead;
      }
      if (flee.plan && (flee.stuck > FLEE.patience * 2 || !blocked(world, truck, flee.plan.back, true))) {
        want = flee.plan.back ? -FLEE.reverse : cruise;
        nose = flee.plan.turn ? truck.heading + flee.plan.turn : noseFor(road, ONWARD, truck.x, truck.y, truck.s, 0);
      }
    }
  }
  truck.v = speedUp(truck.v, want, deltaTime);
  const { x: positionX, y: positionY, heading } = truck;
  roll(truck, nose, deltaTime);
  if (flee.stuck < FLEE.patience * 2 && neighbours(world, truck).some((ally) => bump(truck, ally) && Math.hypot(ally.x - truck.x, ally.y - truck.y) < Math.hypot(ally.x - positionX, ally.y - positionY))) Object.assign(truck, { x: positionX, y: positionY, heading, v: 0 });
  project(road, truck);
}

const ONWARD = { side: null, back: false };
/** What it can do for a moment on its way back before it heads for the road: hold the wheel to a side or straight, forwards or in reverse. */
const TURNS = [{ turn: 0, back: false }, { turn: 1, back: false }, { turn: -1, back: false }, { turn: 0.01, back: true }, { turn: 1, back: true }, { turn: -1, back: true }];

/** So near the middle of the road and its direction that it is on its rails again. */
const inLine = (road: Road, drive: Drive) => Math.abs(drive.lat) < FLEE.railed && Math.abs(angleDiff(drive.heading, headingAt(road, drive.s))) < FLEE.inLine;

/** What to do for the next moment so that it is back on the road soonest: each is driven ahead of time. */
function wayBack(world: World, road: Road, truck: Truck, cruise: number) {
  const others = neighbours(world, truck), { dt: deltaTime, back: most } = FLEE.trial;
  let best = null, cost = Infinity;
  for (const plan of TURNS) {
    const other = { x: truck.x, y: truck.y, heading: truck.heading, v: truck.v, s: truck.s, lat: truck.lat };
    let at = 0, home = false, clean = true;
    while (at < most && !home && clean) {
      const first = at < FLEE.lead, fx = other.x, fy = other.y;
      at += deltaTime;
      other.v = speedUp(other.v, first && plan.back ? -FLEE.reverse : cruise, deltaTime);
      roll(other, first && plan.turn ? other.heading + plan.turn : noseFor(road, ONWARD, other.x, other.y, other.s, 0), deltaTime);
      project(road, other);
      clean = (Math.abs(other.lat) < FLEE.off || drivable(world, other.x, other.y, fx, fy)) && !others.some((ally) => touches(
        truck, ally, other.x, other.y, Math.cos(other.heading), Math.sin(other.heading), at
      ));
      home = inLine(road, other);
    }
    if (at <= deltaTime && !clean) continue; // it cannot even start
    const slot = home && clean ? at : most * 2 - at + Math.abs(other.lat) / 100;
    if (slot < cost) { cost = slot; best = plan; }
  }
  return best;
}

const headingAt = (road: Road, distanceAlong: number) => { const { tx, ty } = alongPoly(road.pts, road.cum, distanceAlong); return Math.atan2(ty, tx); };

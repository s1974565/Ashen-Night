// A carrier with a hold on the ground (ferry.js): its ramp comes down, the machines of its load that wait in rows behind it go up in three lanes, one close behind the other, each to the foremost place that is free, and the ramp shuts behind the last of them.
//
// load.state 'comes' | 'opens' | 'loads' | 'shuts' | 'shut', t (s in it), last (t as somebody last went up), flattened (what gives way under it lies), way (nav.toward the foot of the ramp), ground (height there), lanes [{taken (places), last (the rider before the next)}] as in FERRY.hold.lanes
// Events: rampMoves {x, y} as it begins to open or shut.
// carrier.riders [{a (the ally, no longer in world.allies; a.up: units over the ground), beside, s (units from the foot of the ramp), place (s at which it stands), before (the rider ahead of it in its lane, or null), dx, dy (how far it was off the way as it set foot on it)}]
import { ALLIES, ALLY_AI, CARRIER, FERRY as F } from '../../config/index.js';
import { alongHull, footOf, fromHull, slopeTo, wayUp } from '../../core/carrier.js';
import { angleDiff, clamp, dist2 } from '../../core/math.js';
import { sendHome, takeAboard } from '../allies.js';
import { launch } from '../carriers.js';
import { wreckObstacle } from '../combat.js';
import { crushObstacles, heightAt } from '../terrain.js';
import { throwsOver } from './carrierplaces.js';

const { hold: H, ramp: R, crew: C } = F;
const takes = (a) => H.takes[a.type] ?? 1;

/** A hold that fills: a function that takes one machine after another and tells whether there was still room for it. */
export function fitsIn() {
  let left = H.lanes.length * H.places;
  return (a) => {
    const fits = takes(a) <= left;
    if (fits) left -= takes(a);
    return fits;
  };
}

/** Everybody gets a lane, the emptiest at a time, and the big ones first: then what fits into the hold fits into its lanes (`places` is a multiple of what each takes). */
function giveLanes(crew) {
  const taken = H.lanes.map(() => 0);
  for (const a of [...crew].sort((p, q) => takes(q) - takes(p))) {
    a.ai.lane = taken.indexOf(Math.min(...taken));
    taken[a.ai.lane] += takes(a);
  }
}

/** Where the n-th of them waits behind the ramp. */
const waitsAt = (c, n) => footOf(c, ((n % C.abreast) - (C.abreast - 1) / 2) * C.file, C.behind + Math.floor(n / C.abreast) * C.row);

/** Its hull as squares that no way leads through (nav.toward). */
function hullOf(c) {
  const { ahead, half } = F.hull, n = Math.ceil((ahead - R.hinge) / half), first = R.hinge + half, last = ahead - half;
  return Array.from({ length: n }, (_, i) => alongHull(c, first + ((last - first) * i) / (n - 1))).map(([x, y]) => ({ x, y, half, radius: half }));
}

export function createHold(world, load, at) {
  const c = launch(world, { job: 'hold', ...at, holds: true, hovered: 0, ramp: 0, slope: 0, riders: [] }), [fx, fy] = footOf(c), ground = heightAt(world.map, fx, fy);
  c.slope = slopeTo(c.z, ground);
  Object.assign(load, { carrier: c, state: 'comes', t: 0, last: 0, flattened: false, ground, way: world.nav.toward({ x: fx, y: fy }, hullOf(c)), lanes: H.lanes.map(() => ({ taken: 0, last: null })) });
  sendHome(world, load.crew, c);
  giveLanes(load.crew);
}

/** Everybody goes where they belong: into the rows behind the ramp, or once it is open to the foot of their lane, and whoever stands where the hull comes down first out from under it. One a step gets to know the way. */
function lead(load) {
  const { carrier: c, crew, way, state } = load, seen = crew.map((a) => [a, ...fromHull(c, a.x, a.y)]);
  const isUnder = ([a, ahead, right]) => { // with some room around it before it stands, for as long as one knows no way
    const room = a.ai.way || c.down ? 0 : C.room;
    return ahead > R.hinge - room && ahead < F.hull.ahead + room && Math.abs(right) < F.hull.half + room;
  };
  const lost = seen.find((o) => !o[0].ai.way && !isUnder(o))?.[0];
  if (lost && way.ready(lost.x, lost.y)) Object.assign(lost.ai, way.leads(lost.x, lost.y) ? { way } : { booked: false, boards: false, stray: true });
  seen.forEach((o, n) => {
    const [a, ahead, right] = o, under = isUnder(o), [x, y] = under ? alongHull(c, ahead, right < 0 ? -C.aside : C.aside) : state === 'loads' ? footOf(c, H.lanes[a.ai.lane]) : waitsAt(c, n);
    Object.assign(a.ai, { postX: x, postY: y, nears: under || (ahead < R.hinge && dist2(a.x, a.y, c.x, c.y) < C.home ** 2) });
  });
  load.crew = crew.filter((a) => a.ai.boards);
}

/** Whoever stands at the foot of the ramp goes up, once the one before it in its lane has made room. */
function board(world, load) {
  const { carrier: c, lanes, crew } = load;
  for (const [k, lane] of lanes.entries()) {
    const beside = H.lanes[k], [fx, fy] = footOf(c, beside);
    const a = crew.find((o) => o.ai.lane === k && dist2(o.x, o.y, fx, fy) < (C.foot + o.radius) ** 2);
    if (!a || (lane.last && lane.last.s < a.radius + lane.last.a.radius + C.gap)) continue;
    const n = takes(a), place = R.long - R.hinge + H.front - (lane.taken + n / 2) * H.pitch;
    takeAboard(world, a);
    crew.splice(crew.indexOf(a), 1);
    lane.taken += n;
    lane.last = { a, beside, s: 0, place, before: lane.last, dx: a.x - fx, dy: a.y - fy };
    c.riders.push(lane.last);
    load.last = load.t;
  }
}

/** Those aboard walk on to their places, up the ramp and along the hold, nobody into the back of the one ahead. */
function walkUp(world, { carrier: c, ground }, dt) {
  for (const r of c.riders) {
    const { a, beside, before: b } = r, { speed, turnRate } = ALLIES[a.type], was = r.s, room = !b || b.s >= b.place ? Infinity : b.s - b.a.radius - a.radius;
    r.s = Math.max(was, Math.min(r.place, room, was + speed * C.pace * dt));
    const [x, y] = footOf(c, beside, -r.s), off = Math.max(0, 1 - r.s / R.long);
    a.x = x + r.dx * off;
    a.y = y + r.dy * off;
    a.up = wayUp(c, ground, r.s) - heightAt(world.map, a.x, a.y);
    a.speed = (r.s - was) / dt;
    a.pose = a.speed > ALLY_AI.pose.walk ? 'walk' : 'idle';
    a.aim = a.facing += clamp(angleDiff(a.facing, c.face), -turnRate * dt, turnRate * dt);
    a.fireT = Infinity;
  }
}

const go = (load, state) => Object.assign(load, { state, t: 0 });
const moveRamp = (world, { carrier: { x, y } }) => world.events.emit('rampMoves', { x, y });

/** Trees and fences go over under its engines, away from it to the sides, so that none lies across the ramp, and hurt nobody. */
function flatten(world, load) {
  const { carrier: c } = load, gone = throwsOver(c).flatMap(([x, y, r]) => F.site.gives.flatMap((only) => crushObstacles(world.map, x, y, r, Infinity, 'carrier', { only })));
  for (const o of gone) {
    if (o.topple) o.topple.dir = c.face + (fromHull(c, o.x, o.y)[1] < 0 ? -Math.PI / 2 : Math.PI / 2);
    wreckObstacle(world, o, 'carrier', { harmless: true });
  }
  load.flattened = true;
}

const STATES = {
  comes(world, load) {
    if (load.carrier.t >= CARRIER.arrive - F.site.flattens && !load.flattened) flatten(world, load);
    if (!load.carrier.down) return;
    go(load, 'opens');
    moveRamp(world, load);
  },
  opens(world, load) {
    load.carrier.ramp = Math.min(1, load.t / R.time);
    if (load.t >= R.time) go(load, 'loads');
  },
  loads(world, load) {
    board(world, load);
    if (load.t > F.patience.most || (load.carrier.riders.length && load.t - load.last > F.patience.idle)) for (const a of load.crew.splice(0)) Object.assign(a.ai, { booked: false, boards: false, stray: true });
    if (load.crew.length || load.carrier.riders.some((r) => r.s <= R.long)) return;
    go(load, 'shuts');
    moveRamp(world, load);
  },
  shuts(world, load) {
    load.carrier.ramp = Math.max(0, 1 - load.t / R.time);
    if (load.t >= R.time) go(load, 'shut');
  },
  shut() {},
};

export function updateHold(world, load, dt) {
  load.t += dt;
  lead(load);
  STATES[load.state](world, load);
  walkUp(world, load, dt);
}

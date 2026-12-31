import type { Point } from '../../core/math.ts';
import type { Ally, Carrier, World } from '../types.ts';
import type { Load } from './types.ts';
// A carrier with a hold on the ground (ferry.ts): its ramp comes down, the machines of its load that wait in rows behind it go up in three lanes, one close behind the other, each to the foremost place that is free, and the ramp shuts behind the last of them.
//
// load.state 'comes' | 'opens' | 'loads' | 'shuts' | 'shut', t (s in it), last (t as somebody last went up), flattened (what gives way under it lies), way (nav.toward the foot of the ramp), ground (height there), lanes [{taken (places), last (the rider before the next)}] as in FERRY.hold.lanes
// Events: rampMoves {x, y} as it begins to open or shut.
// carrier.riders [{a (the ally, no longer in world.allies; a.up: units over the ground), beside, s (units from the foot of the ramp), place (s at which it stands), before (the rider ahead of it in its lane, or null), dx, dy (how far it was off the way as it set foot on it)}]
import { ALLIES, ALLY_AI, CARRIER, FERRY } from '../../config/index.ts';
import { alongHull, footOf, fromHull, slopeTo, wayUp } from '../../core/flight/carrier.ts';
import { angleDiff, clamp, dist2 } from '../../core/math.ts';
import { leaveField, sendHome } from '../allies.ts';
import { launch } from '../carriers.ts';
import { wreckObstacle } from '../combat.ts';
import { crushObstacles, heightAt } from '../terrain.ts';
import { throwsOver } from './carrierplaces.ts';

const { hold: HOLD, ramp: RAMP, crew: CREW } = FERRY;
const takes = (ally: Ally) => HOLD.takes[ally.type as keyof typeof HOLD.takes] ?? 1;

/** A hold that fills: a function that takes one machine after another and tells whether there was still room for it. */
export function fitsIn() {
  let left = HOLD.lanes.length * HOLD.places;
  return (ally: Ally) => {
    const fits = takes(ally) <= left;
    if (fits) left -= takes(ally);
    return fits;
  };
}

/** Everybody gets a lane, the emptiest at a time, and the big ones first: then what fits into the hold fits into its lanes (`places` is a multiple of what each takes). */
function giveLanes(crew: Ally[]) {
  const taken = HOLD.lanes.map(() => 0);
  for (const ally of [...crew].sort((ally, currentAlly) => takes(currentAlly) - takes(ally))) {
    ally.ai.lane = taken.indexOf(Math.min(...taken));
    taken[ally.ai.lane] += takes(ally);
  }
}

/** Where the n-th of them waits behind the ramp. */
const waitsAt = (carrier: Carrier, count: number) => footOf(
  carrier, ((count % CREW.abreast) - (CREW.abreast - 1) / 2) * CREW.file,
  CREW.behind + Math.floor(count / CREW.abreast) * CREW.row
);

/** Its hull as squares that no way leads through (nav.toward). */
function hullOf(carrier: Carrier) {
  const { ahead, half } = FERRY.hull, count = Math.ceil((ahead - RAMP.hinge) / half), first = RAMP.hinge + half, last = ahead - half;
  return Array.from({ length: count }, (_, index) => alongHull(carrier, first + ((last - first) * index) / (count - 1))).map(([positionX, positionY]) => ({ x: positionX, y: positionY, half, radius: half }));
}

export function createHold(world: World, load: Load, at: Point & { face: number; z: number }) {
  const center = launch(world, { job: 'hold', ...at, holds: true, hovered: 0, ramp: 0, slope: 0, riders: [] }), [fx, fy] = footOf(center), ground = heightAt(world.map, fx, fy);
  center.slope = slopeTo(center.z, ground);
  Object.assign(load, {
    carrier: center, state: 'comes', t: 0, last: 0, flattened: false, ground,
    way: world.nav.toward({ x: fx, y: fy }, hullOf(center)),
    lanes: HOLD.lanes.map(() => ({ taken: 0, last: null }))
  });
  sendHome(world, load.crew, center);
  giveLanes(load.crew);
}

/** Everybody goes where they belong: into the rows behind the ramp, or once it is open to the foot of their lane, and whoever stands where the hull comes down first out from under it. One a step gets to know the way. */
function lead(load: Hold) {
  const { carrier: carrier, crew, way, state } = load, seen = crew.map((ally): [Ally, number, number] => [ally, ...fromHull(carrier, ally.x, ally.y)]);
  const isUnder = ([ally, ahead, right]: [Ally, number, number]) => { // with some room around it before it stands, for as long as one knows no way
    const room = ally.ai.way || carrier.down ? 0 : CREW.room;
    return ahead > RAMP.hinge - room && ahead < FERRY.hull.ahead + room && Math.abs(right) < FERRY.hull.half + room;
  };
  const lost = seen.find((object) => !object[0].ai.way && !isUnder(object))?.[0];
  if (lost && way.ready(lost.x, lost.y)) Object.assign(lost.ai, way.leads(lost.x, lost.y) ? { way } : { booked: false, boards: false, stray: true });
  seen.forEach((object, index) => {
    const [ally, ahead, right] = object, under = isUnder(object), [positionX, positionY] = under ? alongHull(carrier, ahead, right < 0 ? -CREW.aside : CREW.aside) : state === 'loads' ? footOf(carrier, HOLD.lanes[ally.ai.lane]) : waitsAt(carrier, index);
    Object.assign(ally.ai, { postX: positionX, postY: positionY, nears: under || (ahead < RAMP.hinge && dist2(ally.x, ally.y, carrier.x, carrier.y) < CREW.home ** 2) });
  });
  load.crew = crew.filter((ally) => ally.ai.boards);
}

/** Whoever stands at the foot of the ramp goes up, once the one before it in its lane has made room. */
function board(world: World, load: Hold) {
  const { carrier: carrier, lanes, crew } = load;
  for (const [slot, lane] of lanes.entries()) {
    const beside = HOLD.lanes[slot], [fx, fy] = footOf(carrier, beside);
    const ally = crew.find((ally) => ally.ai.lane === slot && dist2(ally.x, ally.y, fx, fy) < (CREW.foot + ally.radius) ** 2);
    if (!ally || (lane.last && lane.last.s < ally.radius + lane.last.a.radius + CREW.gap)) continue;
    const count = takes(ally), place = RAMP.long - RAMP.hinge + HOLD.front - (lane.taken + count / 2) * HOLD.pitch;
    leaveField(world, ally);
    crew.splice(crew.indexOf(ally), 1);
    lane.taken += count;
    lane.last = { a: ally, beside, s: 0, place, before: lane.last, dx: ally.x - fx, dy: ally.y - fy };
    carrier.riders!.push(lane.last);
    load.last = load.t;
  }
}

/** Those aboard walk on to their places, up the ramp and along the hold, nobody into the back of the one ahead. */
function walkUp(world: World, { carrier: carrier, ground }: Hold, deltaTime: number) {
  for (const rider of carrier.riders!) {
    const { a: ally, beside, before: otherRider } = rider, { speed, turnRate } = ALLIES[ally.type], was = rider.s, room = !otherRider || otherRider.s >= otherRider.place ? Infinity : otherRider.s - otherRider.a.radius - ally.radius;
    rider.s = Math.max(was, Math.min(rider.place, room, was + speed * CREW.pace * deltaTime));
    const [positionX, positionY] = footOf(carrier, beside, -rider.s), off = Math.max(0, 1 - rider.s / RAMP.long);
    ally.x = positionX + rider.dx * off;
    ally.y = positionY + rider.dy * off;
    ally.up = wayUp(carrier, ground, rider.s) - heightAt(world.map, ally.x, ally.y);
    ally.speed = (rider.s - was) / deltaTime;
    ally.pose = ally.speed > ALLY_AI.pose.walk ? 'walk' : 'idle';
    ally.aim = ally.facing += clamp(angleDiff(ally.facing, carrier.face), -turnRate * deltaTime, turnRate * deltaTime);
    ally.fireT = Infinity;
  }
}

const go = (load: Load, state: string) => Object.assign(load, { state, t: 0 });
const moveRamp = (world: World, { carrier: { x: positionX, y: positionY } }: Hold) => world.events.emit('rampMoves', { x: positionX, y: positionY });

/** Trees and fences go over under its engines, away from it to the sides, so that none lies across the ramp, and hurt nobody. */
function flatten(world: World, load: Hold) {
  const { carrier: carrier } = load, gone = throwsOver(carrier).flatMap(([positionX, positionY, radius]) => FERRY.site.gives.flatMap((only) => crushObstacles(
    world.map, positionX, positionY, radius, Infinity, 'carrier', { only }
  )));
  for (const object of gone) {
    if (object.topple) object.topple.dir = carrier.face + (fromHull(carrier, object.x, object.y)[1] < 0 ? -Math.PI / 2 : Math.PI / 2);
    wreckObstacle(world, object, 'carrier', { harmless: true });
  }
  load.flattened = true;
}

const STATES = {
  comes(world: World, load: Hold) {
    if (load.carrier.t >= CARRIER.arrive - FERRY.site.flattens && !load.flattened) flatten(world, load);
    if (!load.carrier.down) return;
    go(load, 'opens');
    moveRamp(world, load);
  },
  opens(world: World, load: Hold) {
    load.carrier.ramp = Math.min(1, load.t / RAMP.time);
    if (load.t >= RAMP.time) go(load, 'loads');
  },
  loads(world: World, load: Hold) {
    board(world, load);
    if (load.t > FERRY.patience.most || (load.carrier.riders!.length && load.t - load.last > FERRY.patience.idle)) for (const ally of load.crew.splice(0)) Object.assign(ally.ai, { booked: false, boards: false, stray: true });
    if (load.crew.length || load.carrier.riders!.some((rider) => rider.s <= RAMP.long)) return;
    go(load, 'shuts');
    moveRamp(world, load);
  },
  shuts(world: World, load: Hold) {
    load.carrier.ramp = Math.max(0, 1 - load.t / RAMP.time);
    if (load.t >= RAMP.time) go(load, 'shut');
  },
  shut() {},
};

type Hold = Required<Load> & { carrier: Carrier; state: keyof typeof STATES };

export function updateHold(world: World, active: Load, deltaTime: number) {
  const load = active as Hold;
  load.t += deltaTime;
  lead(load);
  STATES[load.state](world, load);
  walkUp(world, load, deltaTime);
}

import type { Mods, World } from '../types.ts';
import type { Road, Truck } from './types.ts';
// The evacuation (config/missions/convoy.ts): a column of armoured carriers drives over the map along a road that has been shut for days. It has two rules. It follows the player:
// the first carrier keeps a good way behind them, and only crawls while they are beside it or gone from the road. It stops within gun range of the first
// heap that still lies on the road; the others follow the first. The heaps stand there from the beginning and can be broken in any order, from as far as one can shoot, and with
// the last heap of a block that part of the road is free. Packs use local bases and open ground. Assaults follow the column's flanks.
// Spread the same six escort teams from lead to tail in both lengths of column.
// world.convoy: {total, road (the way, its length and the distances along it), blocks [{name, index, heaps [enemy, with its `s` along the road], wrecks [[obstacle]] (around each), at (how
// far along the road the first one lies), state 'shut'|'open'}], index (the first block that is still shut; blocks.length: the road is free), leg (the
// stretch the column is on: 0 before the first block .. blocks.length behind the last), camps [[base]] (what feeds each stretch), phase 'ready'|'drive'|'halt', t (s until the
// first packs, then since the phase began), lull (s without anything new), mid {x, y, hx, hy}, length (from the first to the last), over (nobody is on the road any more), lead (how far the first one is along the road),
// waits (it has been told that a strike holds them up), fled (s until it may be told again that they get off a strike), told (what the radio has heard once), side and turnT (on which side of the column the
// open country sends its share, and for how long yet), assaultT, bigT, bigs (press.ts)}.
// world.trucks: every carrier, the first one first: {kind 'truck', name, n, x, y, heading, s (along the road), lat (beside its middle), side (±1: where it rolls when it is lost), v, radius,
// hp, maxHp, flash, state 'driving' (also while it stands) | 'lost' | 'arrived', gun (its sentry), and what takeCare adds}.
// The parts: convoy/road.ts (places along the road), blocks.ts (what shuts it), column.ts (how they drive), raids.ts (what comes at them); and flight.ts (off the ground a strike marks).
// Events: truck {n, x, y} (they set off), truckLost {x, y, n}, truckSafe {n}, convoyHalt {index, name, x, y}, heapDown {index, left, x, y}, convoyGo {index, name, left (blocks), halted (the column
// stood before it), x, y}, roadBase {x, y, name} (first local base), legQuiet {leg, x, y} (local bases destroyed), convoyWaits {x, y} (a strike lies across the road: they stand until it is over), convoyFlees {x, y, n}, convoyLost {x, y}.
import { ALLY_AI, ARRIVAL, CONVOY, STRUCTURES, armoredCarrier } from '../../config/index.ts';
import { OPENING_TIME, TOUCH_TIME } from '../../core/flight/opening.ts';
import { polyLength } from '../../core/geom.ts';
import { approach, clamp } from '../../core/math.ts';
import { leaveField } from '../allies.ts';
import { loseNight } from '../outcome.ts';
import { addSentry, endSentry } from '../sentries.ts';
import { underWay } from '../sites.ts';
import { setupWard } from '../ward.ts';
import { takeCare, tend } from './care.ts';
import { blast, layBlocks, roadFree, tendBlocks } from './convoy/blocks.ts';
import { behindPlayer, drive, gather, heed, marked, pace, rollOut, tellWait } from './convoy/column.ts';
import { flee, giveUp, startle } from './flight.ts';
import { convoyStage, tendHeads } from './convoy/raids.ts';
import { onRoad, setOnRoad } from './convoy/road.ts';
import { press } from './press.ts';
import { callHorde } from './horde.ts';

export { convoyStage };

const DRIVE = CONVOY.drive;

const driving = (truck: Truck) => truck.state === 'driving';
/** Those still on the road, the first one first. */
export const convoyLeft = (world: World) => world.trucks.filter(driving).sort((truck, otherTruck) => otherTruck.s - truck.s);
export const convoyDone = (world: World) => !world.trucks.some(driving);
/** How much of the road the first of them has behind it, 0..1, and where the blocks lie on it, for the HUD. */
export const roadShare = (world: World, distanceAlong: number) => clamp(distanceAlong / world.convoy!.road.end, 0, 1);

// Each driver pulls away in turn. The lead crosses the border at touchdown.
const pullAway = TOUCH_TIME - Math.sqrt(2 * CONVOY.entry.setback / DRIVE.accel);
function enter(road: Road, truck: Truck, time: number) {
  const index = truck.n - 1;
  const moving = Math.max(0, time - pullAway - index * DRIVE.headway);
  const accelerating = Math.min(moving, DRIVE.speed / DRIVE.accel);
  truck.v = DRIVE.accel * accelerating;
  truck.s = truck.v * (moving - accelerating / 2) - CONVOY.entry.setback - index * DRIVE.gap;
  setOnRoad(road, truck);
  if (truck.gun) {
    truck.gun.x = truck.x;
    truck.gun.y = truck.y;
  }
}

export function approachConvoy(world: World, time: number) {
  const { road } = world.convoy!, clock = Math.min(time, OPENING_TIME);
  for (const truck of world.trucks) enter(road, truck, clock);
  findMiddle(world);
}

export function setupConvoy(world: World, mods: Mods) {
  const { pts } = world.map.anchors.road!, cum = polyLength(pts), road = { pts, cum, end: cum.at(-1)! };
  const total = mods.trucks ?? world.mission.trucks!;
  world.convoy = {
    total, road, escorted: [], blocks: [], index: 0, phase: 'ready', t: CONVOY.first, lull: 0, mid: null, length: 0, flanks: [],
    over: false, fled: 0, waits: false, leg: 0, camps: [], told: new Set(), turnT: 0, side: 1, lead: 0,
    assaultT: CONVOY.assaultEvery - CONVOY.first, bigT: 0, bigs: 0
  };
  world.convoy.blocks = layBlocks(world, road);
  world.spawnMult = CONVOY.many[world.difficulty as keyof typeof CONVOY.many];
  const def = STRUCTURES.truck;
  for (let count = 0; count < total; count++) {
    const armored = armoredCarrier(count, total);
    const hp = armored ? CONVOY.armored.hp : def.hp;
    const hull = armored ? CONVOY.armored.hull : CONVOY.hull;
    const side = count % 2 ? -1 : 1;
    const truck = takeCare<Truck>(
      { kind: 'truck', name: `${def.name} ${count + 1}`, n: count + 1, hull, x: 0, y: 0, heading: 0, s: 0, lat: side * DRIVE.weave, side, v: 0, radius: def.radius, hp, maxHp: hp, flash: 0, state: 'driving', gun: null, calm: 0, warned: 0, flee: null, yaw: 0 },
      CONVOY.care
    );
    enter(road, truck, OPENING_TIME);
    const weapon = armored ? CONVOY.armored.gun : CONVOY.gun;
    const up = CONVOY.gunUp + hull.top - CONVOY.hull.top;
    truck.gun = addSentry(world, weapon, truck.x, truck.y, { aim: truck.heading, up, town: true });
    truck.gun.mount = truck;
    world.trucks.push(truck);
  }
  const teams = Math.min(total, world.mission.trucks!);
  for (let i = 0; i < teams; i++) {
    const index = Math.floor(i * (total - 1) / Math.max(1, teams - 1));
    world.convoy.escorted.push(world.trucks[index]);
  }
  findMiddle(world);
  setupWard(world, {
    cores: world.trucks.map((truck) => ({
      get x() { return truck.x; }, get y() { return truck.y; }, get rot() { return truck.heading; },
      hw: CONVOY.shut.hw + truck.hull.half - CONVOY.hull.half, hh: CONVOY.shut.hh + truck.hull.wide - CONVOY.hull.wide,
      why: 'convoy', lasts: true, wary: true, live: () => underWay(truck)
    })),
    inside: () => false, // there is no line here that could break
  });
}

function findMiddle(world: World) {
  const convoy = world.convoy!, left = convoyLeft(world);
  if (!left.length) return;
  convoy.lead = left[0].s;
  const tail = left.at(-1)!.s;
  convoy.length = convoy.lead - tail;
  const middle = Math.max(CONVOY.entry.escort, (convoy.lead + Math.max(0, tail)) / 2);
  convoy.mid = onRoad(convoy.road, middle);
}

function lose(world: World, truck: Truck) {
  giveUp(world.convoy!.road, truck);
  truck.state = 'lost';
  endSentry(truck.gun!, 'lost');
  blast(world, truck.x, truck.y, 'truck');
  world.events.emit('truckLost', { x: truck.x, y: truck.y, n: truck.n });
  if (world.trucks.some((truck) => truck.state !== 'lost')) return;
  if (loseNight(world, 'convoy')) world.events.emit('convoyLost', { x: truck.x, y: truck.y });
}

function arrive(world: World, truck: Truck) {
  truck.state = 'arrived';
  endSentry(truck.gun!, 'left');
  world.events.emit('truckSafe', { n: truck.n });
}

/** Safe at the border, but still on the road through the gate. */
function driveIn(world: World, truck: Truck, dt: number) {
  const end = world.arena.w + ARRIVAL.driveOut;
  if (truck.x >= end) return;
  truck.v += (DRIVE.speed - truck.v) * approach(0.6, dt);
  const step = truck.v * dt;
  truck.heading = Math.atan2(world.map.anchors.gate!.y - truck.y, Math.max(1, end - truck.x));
  truck.x = Math.min(end, truck.x + step * Math.cos(truck.heading));
  truck.y += step * Math.sin(truck.heading);
  if (truck.x >= end) truck.v = 0;
}

function withdraw(world: World, deltaTime: number) {
  const convoy = world.convoy!, gate = world.map.anchors.gate!;
  const border = world.arena.w - ALLY_AI.steer.edge;
  const { way, through } = convoy.exit ??= { way: world.nav.toward({ x: border, y: gate.y }), through: [] };
  let kept = 0;
  for (const ally of through) {
    ally.x += DRIVE.speed * deltaTime;
    if (ally.x < gate.x + ARRIVAL.hall.at) through[kept++] = ally;
  }
  through.length = kept;
  if (convoy.exit.closingAt !== undefined) return;

  for (let i = world.allies.length - 1; i >= 0; i--) {
    const ally = world.allies[i];
    if (ally.dead) continue;
    if (!ally.ai.back) {
      ally.mode = 'hold';
      Object.assign(ally.ai, { back: true, way, postX: gate.x, postY: gate.y, think: 0, stuckN: 0 });
    }
    if (ally.x < border || Math.abs(ally.y - gate.y) + ally.radius > gate.way) continue;
    leaveField(world, ally);
    Object.assign(ally, { aim: 0, facing: 0, fireT: Infinity, flash: 0 });
    through.push(ally);
  }
  if (!world.dawn || world.allies.some(ally => !ally.dead)) return;
  if (world.beacons.some(beacon => beacon.id === 'squad') || world.positions?.some(post => post.state === 'waking')) return;
  const inside = gate.x + ARRIVAL.gate.tower.hh;
  if (through.some(ally => ally.x - ally.radius < inside)) return;
  if (world.trucks.some(truck => truck.state === 'arrived' && truck.x - truck.hull.half < inside)) return;
  convoy.exit.closingAt = world.time;
  world.events.emit('convoyGateClosing', {});
}

/** Every step, also after dawn. */
export function updateConvoy(world: World, deltaTime: number) {
  const convoy = world.convoy;
  if (!convoy) return;
  const left = convoyLeft(world), own = left.length ? behindPlayer(world, left) * gather(world, left.length) : 1; // of the first one
  const grounds = left.length ? marked(world, left.at(-1)!) : [], under = left.filter((truck) => truck.s >= truck.hull.half && startle(world, truck));
  const free = roadFree(world);
  let before = null;
  convoy.fled = Math.max(0, convoy.fled - deltaTime);
  if (under.length && !convoy.fled) {
    convoy.fled = CONVOY.flee.again;
    world.events.emit('convoyFlees', { x: under[0].x, y: under[0].y, n: under.length });
  }
  if (left.length) tellWait(world, convoy, left[0], heed(left[0], grounds));
  for (const truck of world.trucks) {
    truck.flash = Math.max(0, truck.flash - deltaTime);
    if (truck.state === 'lost') rollOut(world, truck, deltaTime);
    if (truck.state === 'arrived') driveIn(world, truck, deltaTime);
  }
  for (const truck of left) {
    if (truck.hp <= 0) { lose(world, truck); continue; }
    tend(world, truck, deltaTime);
    if (truck.flee) flee(world, convoy.road, truck, { cruise: pace(world, truck), before, free, clear: heed(truck, grounds) }, deltaTime);
    else drive(world, truck, { before, free, held: heed(truck, grounds) }, pace(world, truck) * (before ? 1 : own), deltaTime);
    if (truck.s >= convoy.road.end) arrive(world, truck);
    else before = truck;
  }
  convoy.over = convoyDone(world);
  if (convoy.over && world.status === 'running') withdraw(world, deltaTime);
  findMiddle(world);
}

/** Until dawn: when they set off, the blocks, and what comes. */
export function updateBlocks(world: World, deltaTime: number) {
  const convoy = world.convoy!;
  convoy.lull = Math.max(0, convoy.lull - deltaTime);
  if (convoy.phase === 'ready') {
    convoy.t -= deltaTime;
    if (convoy.t <= 0) {
      Object.assign(convoy, { phase: 'drive', t: 0 });
      world.events.emit('truck', { n: convoy.total, x: convoy.mid!.x, y: convoy.mid!.y });
    }
  }
  convoy.t += convoy.phase === 'ready' ? 0 : deltaTime;
  tendBlocks(world, convoy);
  const lastOpen = convoy.blocks.at(-1)!.state === 'open';
  tendHeads(world, convoy, deltaTime, lastOpen);
  if (world.horde) return;
  if (lastOpen) {
    world.assault = null;
    world.musters = world.musters.filter(group => group.opts.from);
    callHorde(world, CONVOY.horde);
    return;
  }
  const stage = convoyStage(world);
  if (stage) press(world, convoy, stage, deltaTime);
}

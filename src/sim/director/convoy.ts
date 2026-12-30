import type { Mods, World } from '../types.ts';
import type { Truck } from './types.ts';
// The evacuation (config/missions/convoy.ts): a column of armoured carriers drives over the map along a road that has been shut for days. It has two rules. It follows the player:
// the first carrier keeps a good way behind them, and only crawls while they are beside it or gone from the road. And it stops well short of the first
// heap that still lies on the road; the others follow the first. The heaps stand there from the beginning and can be broken in any order, from as far as one can shoot, and with
// the last heap of a block that part of the road is free. What comes at the column climbs out at the bases beside the stretch it is on (world.bases, world.heads); the
// fewer of them stand, the less that is. The machines that go with it (mode 'escort', sim/squad/escort.ts) keep to its middle, `mid`.
// world.convoy: {total, road (the way, its length and the distances along it), blocks [{name, index, heaps [enemy, with its `s` along the road], wrecks [[obstacle]] (around each), at (how
// far along the road the first one lies), state 'shut'|'open', relieved (its help has come)}], index (the first block that is still shut; blocks.length: the road is free), leg (the
// stretch the column is on: 0 before the first block .. blocks.length behind the last), camps [[base]] (what feeds each stretch), phase 'ready'|'drive'|'halt', t (s until the
// engines pull, then since the phase began), lull (s without anything new), mid {x, y, hx, hy, v}, length (from the first to the last), over (nobody is on the road any more), lead (how far the first one is along the road), start (where it stood at
// the beginning), waits (it has been told that a strike holds them up), fled (s until it may be told again that they get off a strike), told (what the radio has heard once), side and turnT (on which side of the column the
// open country sends its share, and for how long yet), assaultT, bigT, bigs (press.ts), sent (assaults since it stopped), owed (assaults of blocks that fell before they came: CONVOY waves)}.
// world.trucks: every carrier, the first one first: {kind 'truck', name, n, x, y, heading, s (along the road), lat (beside its middle), side (±1: where it rolls when it is lost), v, radius,
// hp, maxHp, flash, state 'driving' (also while it stands) | 'lost' | 'arrived', gun (its sentry), and what takeCare adds}.
// The parts: convoy/road.ts (places along the road), blocks.ts (what shuts it), column.ts (how they drive), raids.ts (what comes at them); and flight.ts (off the ground a strike marks).
// Events: truck {n, x, y} (they set off), truckLost {x, y, n}, truckSafe {n}, convoyHalt {index, name, x, y}, heapDown {index, left, x, y}, convoyGo {index, name, left (blocks), halted (the column
// stood before it), x, y}, roadBase {x, y, name} (once: what comes at the column comes out of there), legQuiet {leg, x, y} (nothing feeds the stretch any more), convoyWaits {x, y} (a strike lies across the road: they stand until it is over), convoyFlees {x, y, n} (n of them are on ground that is marked and get off it), convoyLost {x, y}, and allyDrop
// as in a breakthrough.
import { CONVOY, STRUCTURES } from '../../config/index.ts';
import { polyLength } from '../../core/geom.ts';
import { clamp } from '../../core/math.ts';
import { loseNight } from '../outcome.ts';
import { addSentry, endSentry } from '../sentries.ts';
import { underWay } from '../sites.ts';
import { setupWard } from '../ward.ts';
import { takeCare, tend } from './care.ts';
import { blast, layBlocks, roadFree, tendBlocks } from './convoy/blocks.ts';
import { behindPlayer, drive, gather, heed, marked, pace, rollOut, tellWait } from './convoy/column.ts';
import { flee, giveUp, startle } from './flight.ts';
import { convoyStage, tendHeads } from './convoy/raids.ts';
import { nearestOn, onRoad, setOnRoad } from './convoy/road.ts';
import { press } from './press.ts';

export { convoyStage };

const DRIVE = CONVOY.drive;

const driving = (truck: Truck) => truck.state === 'driving';
/** Those still on the road, the first one first. */
export const convoyLeft = (world: World) => world.trucks.filter(driving).sort((truck, otherTruck) => otherTruck.s - truck.s);
export const convoyDone = (world: World) => !world.trucks.some(driving);
/** How much of the road the first of them has behind it, 0..1, and where the blocks lie on it, for the HUD. */
export const roadShare = (world: World, distanceAlong: number) => clamp((distanceAlong - world.convoy!.start) / (world.convoy!.road.end - world.convoy!.start), 0, 1);

export function setupConvoy(world: World, mods: Mods) {
  const { pts } = world.map.anchors.road!, cum = polyLength(pts), road = { pts, cum, end: cum.at(-1)! }, [px, py] = world.map.anchors.player;
  const total = mods.trucks ?? world.mission.trucks!, start = Math.max(nearestOn(road, px, py) - CONVOY.behind, (total - 1) * DRIVE.gap + CONVOY.inside);
  world.convoy = {
    total, road, start, blocks: [], index: 0, phase: 'ready', t: CONVOY.first, lull: 0, mid: null, length: 0,
    over: false, fled: 0, waits: false, leg: 0, camps: [], told: new Set(), turnT: 0, side: 1, lead: start,
    assaultT: 0, bigT: 0, bigs: 0, sent: 0, owed: []
  };
  world.convoy.blocks = layBlocks(world, road);
  world.spawnMult *= CONVOY.many[world.difficulty as keyof typeof CONVOY.many] * (1 + CONVOY.company * Math.max(0, total - world.mission.trucks!));
  const def = STRUCTURES.truck, { hp } = def;
  for (let count = 0; count < total; count++) {
    const side = count % 2 ? -1 : 1, distanceAlong = start - count * DRIVE.gap;
    const truck = takeCare<Truck>(
      { kind: 'truck', name: `${def.name} ${count + 1}`, n: count + 1, x: 0, y: 0, heading: 0, s: distanceAlong, lat: side * DRIVE.weave, side, v: 0, radius: def.radius, hp, maxHp: hp, flash: 0, state: 'driving', gun: null, calm: 0, warned: 0, flee: null, yaw: 0 },
      CONVOY.care
    );
    setOnRoad(road, truck);
    truck.gun = addSentry(world, CONVOY.gun, truck.x, truck.y, { aim: truck.heading, town: true });
    truck.gun.mount = truck;
    world.trucks.push(truck);
  }
  findMiddle(world);
  setupWard(world, {
    cores: world.trucks.map((truck) => ({
      get x() { return truck.x; }, get y() { return truck.y; }, get rot() { return truck.heading; },
      ...CONVOY.shut, why: 'convoy', lasts: true, wary: true, live: () => underWay(truck)
    })),
    inside: () => false, // there is no line here that could break
  });
}

function findMiddle(world: World) {
  const convoy = world.convoy!, left = convoyLeft(world);
  if (!left.length) return;
  convoy.lead = left[0].s;
  convoy.length = left[0].s - left.at(-1)!.s;
  convoy.mid = { ...onRoad(convoy.road, (left[0].s + left.at(-1)!.s) / 2), v: left[0].v };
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

/** Every step, also after dawn. */
export function updateConvoy(world: World, deltaTime: number) {
  const convoy = world.convoy;
  if (!convoy) return;
  const left = convoyLeft(world), own = left.length ? behindPlayer(world, left) * gather(world, left.length) : 1; // of the first one
  const grounds = left.length ? marked(world, left.at(-1)!) : [], under = left.filter((truck) => startle(world, truck));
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
  }
  for (const truck of left) {
    if (truck.hp <= 0) { lose(world, truck); continue; }
    tend(world, truck, deltaTime);
    if (truck.flee) flee(world, convoy.road, truck, { cruise: pace(world, truck), before, free, clear: heed(truck, grounds) }, deltaTime);
    else if (convoy.phase !== 'ready') drive(world, truck, { before, free, held: heed(truck, grounds) }, pace(world, truck) * (before ? 1 : own), deltaTime);
    if (truck.s >= convoy.road.end) arrive(world, truck);
    else before = truck;
  }
  convoy.over = convoyDone(world);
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
  tendHeads(world, convoy, deltaTime);
  const stage = convoyStage(world);
  if (!stage) return;
  const { assaultT } = convoy;
  press(world, convoy, stage, deltaTime);
  if (convoy.assaultT <= assaultT) return;
  if (convoy.phase === 'halt') convoy.sent++; // an assault has set off
  else convoy.owed.shift();
}

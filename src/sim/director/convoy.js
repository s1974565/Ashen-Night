// The evacuation (config/convoy.js): a column of armoured carriers drives over the map along a road that has been shut for days. It has two rules. It follows the player:
// the first carrier keeps a good way behind them, and only crawls while they are beside it or gone from the road. And it stops well short of the first
// heap that still lies on the road; the others follow the first. The heaps stand there from the beginning and can be broken in any order, from as far as one can shoot, and with
// the last heap of a block that part of the road is free. What comes at the column climbs out at the bases beside the stretch it is on (world.bases, world.heads); the
// fewer of them stand, the less that is. The machines that go with it (mode 'escort', sim/squad/escort.js) keep to its middle, `mid`.
// world.convoy: {total, road (the way, its length and the distances along it), blocks [{name, index, heaps [enemy, with its `s` along the road], wrecks [[obstacle]] (around each), at (how
// far along the road the first one lies), state 'shut'|'open', relieved (its help has come)}], index (the first block that is still shut; blocks.length: the road is free), leg (the
// stretch the column is on: 0 before the first block .. blocks.length behind the last), camps [[base]] (what feeds each stretch), phase 'ready'|'drive'|'halt', t (s until the
// engines pull, then since the phase began), lull (s without anything new), mid {x, y, hx, hy, v}, length (from the first to the last), over (nobody is on the road any more), lead (how far the first one is along the road), start (where it stood at
// the beginning), waits (it has been told that a strike holds them up), fled (s until it may be told again that they get off a strike), told (what the radio has heard once), side and turnT (on which side of the column the
// open country sends its share, and for how long yet), assaultT, bigT, bigs (press.js), sent (assaults since it stopped), owed (assaults of blocks that fell before they came: CONVOY waves)}.
// world.trucks: every carrier, the first one first: {kind 'truck', name, n, x, y, heading, s (along the road), lat (beside its middle), side (±1: where it rolls when it is lost), v, radius,
// hp, maxHp, flash, state 'driving' (also while it stands) | 'lost' | 'arrived', gun (its sentry), and what takeCare adds}.
// The parts: convoy/road.js (places along the road), blocks.js (what shuts it), column.js (how they drive), raids.js (what comes at them); and flight.js (off the ground a strike marks).
// Events: truck {n, x, y} (they set off), truckLost {x, y, n}, truckSafe {n}, convoyHalt {index, name, x, y}, heapDown {index, left, x, y}, convoyGo {index, name, left (blocks), halted (the column
// stood before it), x, y}, roadBase {x, y, name} (once: what comes at the column comes out of there), legQuiet {leg, x, y} (nothing feeds the stretch any more), convoyWaits {x, y} (a strike lies across the road: they stand until it is over), convoyFlees {x, y, n} (n of them are on ground that is marked and get off it), convoyLost {x, y}, and allyDrop
// as in a breakthrough.
import { CONVOY, STRUCTURES } from '../../config/index.js';
import { polyLength } from '../../core/geom.js';
import { clamp } from '../../core/math.js';
import { loseNight } from '../outcome.js';
import { addSentry, endSentry } from '../sentries.js';
import { underWay } from '../sites.js';
import { setupWard } from '../ward.js';
import { takeCare, tend } from './care.js';
import { blast, layBlocks, roadFree, tendBlocks } from './convoy/blocks.js';
import { behindPlayer, drive, gather, heed, marked, pace, rollOut, tellWait } from './convoy/column.js';
import { flee, giveUp, startle } from './flight.js';
import { convoyStage, tendHeads } from './convoy/raids.js';
import { nearestOn, onRoad, setOnRoad } from './convoy/road.js';
import { press } from './press.js';

export { convoyStage };

const C = CONVOY, D = C.drive;

const driving = (t) => t.state === 'driving';
/** Those still on the road, the first one first. */
export const convoyLeft = (world) => world.trucks.filter(driving).sort((a, b) => b.s - a.s);
export const convoyDone = (world) => !world.trucks.some(driving);
/** How much of the road the first of them has behind it, 0..1, and where the blocks lie on it, for the HUD. */
export const roadShare = ({ convoy: { road, start } }, s) => clamp((s - start) / (road.end - start), 0, 1);

export function setupConvoy(world, mods) {
  const { pts } = world.map.anchors.road, cum = polyLength(pts), road = { pts, cum, end: cum.at(-1) }, [px, py] = world.map.anchors.player;
  const total = mods.trucks ?? world.mission.trucks, start = Math.max(nearestOn(road, px, py) - C.behind, (total - 1) * D.gap + C.inside);
  world.convoy = { total, road, start, blocks: [], index: 0, phase: 'ready', t: C.first, lull: 0, mid: null, length: 0, over: false, fled: 0, waits: false, leg: 0, camps: [], told: new Set(), turnT: 0, side: 1, lead: start, assaultT: 0, bigT: 0, bigs: 0, sent: 0, owed: [] };
  world.convoy.blocks = layBlocks(world, road);
  world.spawnMult *= C.many[world.difficulty] * (1 + C.company * Math.max(0, total - world.mission.trucks));
  const def = STRUCTURES.truck, { hp } = def;
  for (let n = 0; n < total; n++) {
    const side = n % 2 ? -1 : 1, s = start - n * D.gap;
    const t = takeCare({ kind: 'truck', name: `${def.name} ${n + 1}`, n: n + 1, x: 0, y: 0, heading: 0, s, lat: side * D.weave, side, v: 0, radius: def.radius, hp, maxHp: hp, flash: 0, state: 'driving', gun: null, calm: 0, warned: 0, flee: null, yaw: 0 }, C.care);
    setOnRoad(road, t);
    t.gun = addSentry(world, C.gun, t.x, t.y, { aim: t.heading, town: true });
    t.gun.mount = t;
    world.trucks.push(t);
  }
  findMiddle(world);
  setupWard(world, {
    cores: world.trucks.map((t) => ({ get x() { return t.x; }, get y() { return t.y; }, get rot() { return t.heading; }, ...C.shut, why: 'convoy', lasts: true, wary: true, live: () => underWay(t) })),
    inside: () => false, // there is no line here that could break
  });
}

function findMiddle(world) {
  const c = world.convoy, left = convoyLeft(world);
  if (!left.length) return;
  c.lead = left[0].s;
  c.length = left[0].s - left.at(-1).s;
  c.mid = { ...onRoad(c.road, (left[0].s + left.at(-1).s) / 2), v: left[0].v };
}

function lose(world, t) {
  giveUp(world.convoy.road, t);
  t.state = 'lost';
  endSentry(t.gun, 'lost');
  blast(world, t.x, t.y, 'truck');
  world.events.emit('truckLost', { x: t.x, y: t.y, n: t.n });
  if (world.trucks.some((o) => o.state !== 'lost')) return;
  if (loseNight(world, 'convoy')) world.events.emit('convoyLost', { x: t.x, y: t.y });
}

function arrive(world, t) {
  t.state = 'arrived';
  endSentry(t.gun, 'left');
  world.events.emit('truckSafe', { n: t.n });
}

/** Every step, also after dawn. */
export function updateConvoy(world, dt) {
  const c = world.convoy;
  if (!c) return;
  const left = convoyLeft(world), own = left.length ? behindPlayer(world, left) * gather(world, left.length) : 1; // of the first one
  const grounds = left.length ? marked(world, left.at(-1)) : [], under = left.filter((t) => startle(world, t));
  const free = roadFree(world);
  let before = null;
  c.fled = Math.max(0, c.fled - dt);
  if (under.length && !c.fled) {
    c.fled = C.flee.again;
    world.events.emit('convoyFlees', { x: under[0].x, y: under[0].y, n: under.length });
  }
  if (left.length) tellWait(world, c, left[0], heed(left[0], grounds));
  for (const t of world.trucks) {
    t.flash = Math.max(0, t.flash - dt);
    if (t.state === 'lost') rollOut(world, t, dt);
  }
  for (const t of left) {
    if (t.hp <= 0) { lose(world, t); continue; }
    tend(world, t, dt);
    if (t.flee) flee(world, c.road, t, { cruise: pace(world, t), before, free, clear: heed(t, grounds) }, dt);
    else if (c.phase !== 'ready') drive(world, t, { before, free, held: heed(t, grounds) }, pace(world, t) * (before ? 1 : own), dt);
    if (t.s >= c.road.end) arrive(world, t);
    else before = t;
  }
  c.over = convoyDone(world);
  findMiddle(world);
}

/** Until dawn: when they set off, the blocks, and what comes. */
export function updateBlocks(world, dt) {
  const c = world.convoy;
  c.lull = Math.max(0, c.lull - dt);
  if (c.phase === 'ready') {
    c.t -= dt;
    if (c.t <= 0) {
      Object.assign(c, { phase: 'drive', t: 0 });
      world.events.emit('truck', { n: c.total, x: c.mid.x, y: c.mid.y });
    }
  }
  c.t += c.phase === 'ready' ? 0 : dt;
  tendBlocks(world, c);
  tendHeads(world, c, dt);
  const stage = convoyStage(world);
  if (!stage) return;
  const { assaultT } = c;
  press(world, c, stage, dt);
  if (c.assaultT <= assaultT) return;
  if (c.phase === 'halt') c.sent++; // an assault has set off
  else c.owed.shift();
}

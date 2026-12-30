// Danger zones allies step out of, gathered once per step. What has to be left whatever else there is (`must`): the player's strikes and burning fields, the ground under a roof, a wall or a tower that is coming down, and where a giant is about to strike, which few of them live through.
// And the rest: the swarm's shells and whatever else is marked red, which they go round where that costs little.
import { ALLIES, ALLY_AI, ENEMIES } from '../../config/index.ts';
import { TAU, clamp } from '../../core/math.ts';
import { hash2 } from '../../core/noise.ts';
import { wayOut } from '../../core/world/roof.ts';
import { someCall } from '../marks.ts';
import { coming, dueToFall, reach } from '../roof.ts';
import { isJet, isSalvo, laneHalf } from '../salvo.ts';
import { shieldOver } from '../shields.ts';
import { overlapsObstacle } from '../terrain.ts';
import type { Pair, StrikeDef, Ally, Field, World, Danger } from '../types.ts';

const FLEE = ALLY_AI.flee, FELLS = new Set(['topple', 'tank']); // what falls over, and what is about to blow up

// segments (a point when x0 === x1) with a clearance radius, pooled across steps
const zones: Danger[] = [];
let zoneCount = 0;
const OFF: Pair = [0, 0];
let seed = 0;
/** Does whoever this is (an ally's id; null: anybody else) heed the zone? Every one of our machines goes on through a share of the lesser ones as if they were not there, each through others. */
const heeds = (id: number | null, { no }: Danger) => no === null || id === null || hash2(id, no, seed) >= FLEE.bold;
type Fall = Pick<World['falls'][number], 'panel' | 'x' | 'y' | 't'>;
let falls: Fall[] = [], due: Fall[] = []; // panels of the roof that are coming down, and these with those that soon will
/** Which of them the machine keeps clear of: a tank is too slow to wait until it sees one crack. */
const minds = (ally: Ally) => (ALLIES[ally.type].heavyweight ? due : falls);

function addZone(x0: number, y0: number, x1: number, y1: number, radius: number, must = true, no: number | null = null) {
  if (!(radius > 0)) return;
  const zone = zones[zoneCount] ??= { x0, y0, x1, y1, r: radius, must, no };
  zone.x0 = x0; zone.y0 = y0; zone.x1 = x1; zone.y1 = y1; zone.r = radius + ALLY_AI.dangerMargin; zone.must = must; zone.no = no;
  zoneCount++;
}

/** Where a friendly strike will hurt: the lane of its planes, the circle it scatters in or a single blast. */
function addStrikeZone(def: StrikeDef, pointX: number, pointY: number, dx?: number, dy?: number) {
  if (isJet(def) && dx !== undefined && dy !== undefined) addZone(pointX, pointY, pointX + dx * def.length, pointY + dy * def.length, laneHalf(def));
  else if (isSalvo(def) && def.spread) addZone(pointX, pointY, pointX, pointY, def.spread + def.splash);
  else addZone(pointX, pointY, pointX, pointY, (def.dps || def.kind === 'rail') ? def.radius! : def.dropRadius || 0);
}

/** The lance hurts where it stands and where it will be within a moment, on its way to the machine it is after. */
function addLance({ x: pointX, y: pointY, prey, def }: Field) {
  const dx = (prey?.x ?? pointX) - pointX, dy = (prey?.y ?? pointY) - pointY, distance = Math.hypot(dx, dy) || 1, on = Math.min(distance, def.follow! * ALLY_AI.lanceAhead) / distance;
  addZone(pointX, pointY, pointX + dx * on, pointY + dy * on, def.radius!);
}

/** Gather this step's danger zones from hazards (but for a ring on its way out: it is faster than anybody, and the ground inside it is safe), beacons from the throw on, running strikes and damaging fields. */
export function collectDanger(world: World) {
  zoneCount = 0;
  falls = coming(world);
  due = [...falls, ...dueToFall(world)];
  seed = world.map.seed;
  for (const hazard of world.hazards) {
    const must = FELLS.has(hazard.source) || !!ENEMIES[hazard.owner?.type!]?.strides, no = must || ENEMIES[hazard.by!]?.strides ? null : hazard.no; // no: of one that may be taken no notice of
    if (hazard.kind === 'line') addZone(hazard.x, hazard.y, hazard.x2, hazard.y2, hazard.w / 2, must, no);
    else if (hazard.kind === 'circle') addZone(hazard.x, hazard.y, hazard.x, hazard.y, hazard.r, must, no);
  }
  for (const { id, pods } of world.beacons) if (pods) for (const pod of pods) if (!pod.landed) addStrikeZone(world.arsenal[id], pod.x, pod.y);
  someCall(world, (def, { x: pointX, y: pointY }, dx, dy) => { addStrikeZone(def, pointX, pointY, dx, dy); });
  for (const field of world.fields) if (field.def.follow) addLance(field); else if (field.def.dps) addZone(field.x, field.y, field.x, field.y, field.def.radius);
}

/** The way of (x, y) from the nearest point of the zone: [dx, dy] in OFF, and the square of its length. */
function offOf({ x0, y0, x1, y1 }: Danger, pointX: number, pointY: number) {
  const sx = x1 - x0, sy = y1 - y0, lengthSq = sx * sx + sy * sy, share = lengthSq > 0 ? clamp(((pointX - x0) * sx + (pointY - y0) * sy) / lengthSq, 0, 1) : 0;
  OFF[0] = pointX - (x0 + sx * share);
  OFF[1] = pointY - (y0 + sy * share);
  return OFF[0] * OFF[0] + OFF[1] * OFF[1];
}
const isIn = (zone: Danger, pointX: number, pointY: number, radius: number) => offOf(zone, pointX, pointY) < (zone.r + radius) ** 2;

/** Sum of pushes out of every danger zone a circle at (x, y) touches; writes into out, returns true if in danger. */
function pushAt(pointX: number, pointY: number, radius: number, out: Pair, roof: Fall[], id: number | null = null) {
  let px = 0, py = 0;
  for (let index = 0; index < zoneCount; index++) {
    const zone = zones[index];
    const distanceSq = offOf(zone, pointX, pointY), [dx, dy] = OFF, clearance = zone.r + radius;
    if (distanceSq >= clearance * clearance || !heeds(id, zone)) continue;
    const distance = Math.sqrt(distanceSq), sx = zone.x1 - zone.x0, sy = zone.y1 - zone.y0, lengthSq = sx * sx + sy * sy;
    let nx = 1, ny = 0; // dead centre on a point: step east
    if (distance > 1e-3) { nx = dx / distance; ny = dy / distance; } else if (lengthSq > 0) { const length = Math.sqrt(lengthSq); nx = -sy / length; ny = sx / length; } // on a line: sideways
    px += nx * (clearance - distance);
    py += ny * (clearance - distance);
  }
  for (const { panel, x: fx, y: fy, t: elapsed } of roof) {
    if (Math.hypot(pointX - fx, pointY - fy) < reach(elapsed)) continue; // down already
    const { dx, dy, left } = wayOut(panel, pointX, pointY, radius + ALLY_AI.dangerMargin);
    px += dx * left;
    py += dy * left;
  }
  out[0] = px;
  out[1] = py;
  return px !== 0 || py !== 0;
}

/** The same for whoever sees what is there, and for the ally at (x, y), who knows more (minds). */
export const dangerPush = (pointX: number, pointY: number, radius: number, out: Pair) => pushAt(pointX, pointY, radius, out, falls);
export const pushOn = (ally: Ally, pointX: number, pointY: number, out: Pair) => pushAt(pointX, pointY, ally.radius, out, minds(ally), ally.id);

const isShut = (
  world: World, pointX: number, pointY: number, radius: number
) => pointX < radius || pointY < radius || pointX > world.arena.w - radius || pointY > world.arena.h - radius || overlapsObstacle(world.map, pointX, pointY, radius) || (world.frontier !== null && pointY < world.frontier + radius) || !!shieldOver(world, pointX, pointY);

/** Is a circle of `radius` at (x, y) in a zone of this rank: true: one that has to be left whatever else there is, false: another? */
function within(pointX: number, pointY: number, radius: number, must: boolean, roof = falls, id: number | null = null) {
  for (let index = 0; index < zoneCount; index++) if (zones[index].must === must && isIn(zones[index], pointX, pointY, radius) && heeds(id, zones[index])) return true;
  return must && roof.some(({ panel, x: fx, y: fy, t: elapsed }) => Math.hypot(pointX - fx, pointY - fy) >= reach(elapsed) && wayOut(panel, pointX, pointY, radius + ALLY_AI.dangerMargin).left > 0);
}

/** What the way along `way` costs a machine at (x, y): what it could go while it turns there, how far it is until it is out of all it has to leave, and more for every step through other danger; Infinity where it is shut before that. */
function costOf(world: World, ally: Ally, way: number, best: number) {
  const { type, x: pointX, y: pointY, facing, radius } = ally, roof = minds(ally);
  const { stride, most, risk } = FLEE, { strafe, speed, turnRate } = ALLIES[type], ux = Math.cos(way) * stride, uy = Math.sin(way) * stride;
  let cost = strafe ? (Math.acos(Math.abs(Math.cos(way - facing))) * speed) / turnRate : 0; // forward or backward, but it has to turn first
  for (let stepIndex = 1; stepIndex * stride <= most && cost < best; stepIndex++) {
    const px = pointX + ux * stepIndex, py = pointY + uy * stepIndex;
    if (isShut(world, px, py, radius)) return Infinity;
    cost += stride * (within(px, py, radius, false, roof, ally.id) ? risk : 1);
    if (!within(px, py, radius + FLEE.clear, true, roof)) return cost;
  }
  return Infinity;
}

/**
 * The way out for the machine, rad, whose push out of all danger is (px, py). Of what has to be left whatever else (`must`) it settles on the shortest way that is not shut, through other danger where going round it is longer (ai.out), and keeps to it until it is out,
 * unless it finds it shut. Of other danger alone it goes straight, or as little off that as walls, rocks and shields leave free, on the side it took before where both are as good.
 */
export function wayFrom(world: World, ally: Ally, px: number, py: number) {
  const { ai } = ally, straight = Math.atan2(py, px);
  if (within(ally.x, ally.y, ally.radius, true, minds(ally))) {
    const look = FLEE.stride + ally.radius;
    if (ai.settled && !isShut(world, ally.x + Math.cos(ai.out) * look, ally.y + Math.sin(ai.out) * look, ally.radius)) return ai.out;
    let best = Infinity, way = straight;
    for (let stepIndex = 0; stepIndex < FLEE.ways; stepIndex++) {
      const to = straight + (stepIndex % 2 ? 1 : -1) * Math.ceil(stepIndex / 2) * (TAU / FLEE.ways), cost = costOf(world, ally, to, best);
      if (cost < best) { best = cost; way = to; }
    }
    if (best < Infinity) {
      ai.settled = true;
      ai.backs = best < FLEE.back;
      return way;
    }
  }
  ai.settled = false;
  ai.backs = true;
  const far = Math.hypot(px, py) + ally.radius;
  for (const off of FLEE.turns) for (const side of off ? [ai.side, -ai.side] : [1]) {
    const way = straight + side * off, ux = Math.cos(way), uy = Math.sin(way);
    if (FLEE.look.some((distance) => distance < far + FLEE.look[0] && isShut(world, ally.x + ux * distance, ally.y + uy * distance, ally.radius))) continue;
    if (off) ai.side = side;
    return way;
  }
  return straight;
}

const NEAREST = 0.15; // walking along the edge brings it no closer than this share of the way: it is there
const PUSH: Pair = [0, 0], GOAL: Pair = [0, 0];

/**
 * Where a machine that wants to go to (gx, gy) goes next: there, or along the edge of the danger right ahead (ai.round: which way around,
 * 0 none), or nowhere while the way around is shut or its goal lies inside.
 */
export function aroundDanger(world: World, ally: Ally, gx: number, gy: number) {
  const { ai } = ally, dx = gx - ally.x, dy = gy - ally.y, distance = Math.hypot(dx, dy), look = Math.min(distance, ALLY_AI.dangerAhead);
  GOAL[0] = gx; GOAL[1] = gy;
  if (distance < 1) { ai.round = 0; return GOAL; }
  let ux = dx / distance, uy = dy / distance;
  if (ai.useNav) {
    const direction = (ai.way ?? world.nav).dir(ally.x, ally.y);
    if (direction[0] || direction[1]) [ux, uy] = direction;
  }
  if (!pushOn(ally, ally.x + ux * look, ally.y + uy * look, PUSH)) { ai.round = 0; return GOAL; }
  const length = Math.hypot(PUSH[0], PUSH[1]) || 1, tx = -PUSH[1] / length, ty = PUSH[0] / length, along = tx * ux + ty * uy;
  GOAL[0] = ally.x; GOAL[1] = ally.y;
  if (Math.abs(along) < NEAREST && pushOn(ally, gx, gy, PUSH)) { ai.round = 0; return GOAL; }
  if (!ai.round || along * ai.round < -0.5) ai.round = along < 0 ? -1 : 1;
  for (const side of [ai.round, -ai.round]) {
    const pointX = ally.x + tx * side * ALLY_AI.dangerAhead, pointY = ally.y + ty * side * ALLY_AI.dangerAhead;
    if (overlapsObstacle(world.map, pointX, pointY, ally.radius) || pushOn(ally, pointX, pointY, PUSH)) continue;
    ai.round = side;
    GOAL[0] = pointX; GOAL[1] = pointY;
    break;
  }
  return GOAL;
}

// Danger zones allies step out of, gathered once per step. What has to be left whatever else there is (`must`): the player's strikes and burning fields, the ground under a roof, a wall or a tower that is coming down, and where a giant is about to strike, which few of them live through.
// And the rest: the swarm's shells and whatever else is marked red, which they go round where that costs little.
import { ALLIES, ALLY_AI, ENEMIES } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';
import { hash2 } from '../../core/noise.js';
import { wayOut } from '../../core/roof.js';
import { someCall } from '../marks.js';
import { coming, dueToFall, reach } from '../roof.js';
import { laneHalf } from '../salvo.js';
import { shieldOver } from '../shields.js';
import { overlapsObstacle } from '../terrain.js';

const F = ALLY_AI.flee, FELLS = new Set(['topple', 'tank']); // what falls over, and what is about to blow up

// segments (a point when x0 === x1) with a clearance radius, pooled across steps
const zones = [];
let zoneCount = 0;
const OFF = [0, 0];
let seed = 0;
/** Does whoever this is (an ally's id; null: anybody else) heed zone z? Every one of our machines goes on through a share of the lesser ones as if they were not there, each through others. */
const heeds = (id, { no }) => no === null || id === null || hash2(id, no, seed) >= F.bold;
let falls = [], due = []; // panels of the roof that are coming down, and these with those that soon will
/** Which of them machine a keeps clear of: a tank is too slow to wait until it sees one crack. */
const minds = (a) => (ALLIES[a.type].heavyweight ? due : falls);

function addZone(x0, y0, x1, y1, r, must = true, no = null) {
  if (!(r > 0)) return;
  const z = zones[zoneCount] || (zones[zoneCount] = {});
  z.x0 = x0; z.y0 = y0; z.x1 = x1; z.y1 = y1; z.r = r + ALLY_AI.dangerMargin; z.must = must; z.no = no;
  zoneCount++;
}

/** Where a friendly strike will hurt: the lane of its planes, the circle it scatters in or a single blast. */
function addStrikeZone(def, x, y, dx, dy) {
  if (def.jet) addZone(x, y, x + dx * def.length, y + dy * def.length, laneHalf(def));
  else if (def.spread) addZone(x, y, x, y, def.spread + def.splash);
  else addZone(x, y, x, y, (def.dps || def.kind === 'rail') ? def.radius : def.dropRadius || 0);
}

/** The lance hurts where it stands and where it will be within a moment, on its way to the machine it is after. */
function addLance({ x, y, prey, def }) {
  const dx = (prey?.x ?? x) - x, dy = (prey?.y ?? y) - y, d = Math.hypot(dx, dy) || 1, on = Math.min(d, def.follow * ALLY_AI.lanceAhead) / d;
  addZone(x, y, x + dx * on, y + dy * on, def.radius);
}

/** Gather this step's danger zones from hazards (but for a ring on its way out: it is faster than anybody, and the ground inside it is safe), beacons from the throw on, running strikes and damaging fields. */
export function collectDanger(world) {
  zoneCount = 0;
  falls = coming(world);
  due = [...falls, ...dueToFall(world)];
  seed = world.map.seed;
  for (const h of world.hazards) {
    const must = FELLS.has(h.source) || !!ENEMIES[h.owner?.type]?.strides, no = must || ENEMIES[h.by]?.strides ? null : h.no; // no: of one that may be taken no notice of
    if (h.kind === 'line') addZone(h.x, h.y, h.x2, h.y2, h.w / 2, must, no);
    else if (h.kind === 'circle') addZone(h.x, h.y, h.x, h.y, h.r, must, no);
  }
  for (const { id, pods } of world.beacons) if (pods) for (const pod of pods) if (!pod.landed) addStrikeZone(world.arsenal[id], pod.x, pod.y);
  someCall(world, (def, { x, y }, dx, dy) => { addStrikeZone(def, x, y, dx, dy); });
  for (const f of world.fields) if (f.def.follow) addLance(f); else if (f.def.dps) addZone(f.x, f.y, f.x, f.y, f.def.radius);
}

/** The way of (x, y) from the nearest point of zone z: [dx, dy] in OFF, and the square of its length. */
function offOf({ x0, y0, x1, y1 }, x, y) {
  const sx = x1 - x0, sy = y1 - y0, l2 = sx * sx + sy * sy, t = l2 > 0 ? clamp(((x - x0) * sx + (y - y0) * sy) / l2, 0, 1) : 0;
  OFF[0] = x - (x0 + sx * t);
  OFF[1] = y - (y0 + sy * t);
  return OFF[0] * OFF[0] + OFF[1] * OFF[1];
}
const isIn = (z, x, y, radius) => offOf(z, x, y) < (z.r + radius) ** 2;

/** Sum of pushes out of every danger zone a circle at (x, y) touches; writes into out, returns true if in danger. */
function pushAt(x, y, radius, out, roof, id = null) {
  let px = 0, py = 0;
  for (let i = 0; i < zoneCount; i++) {
    const z = zones[i];
    const d2 = offOf(z, x, y), [dx, dy] = OFF, rr = z.r + radius;
    if (d2 >= rr * rr || !heeds(id, z)) continue;
    const d = Math.sqrt(d2), sx = z.x1 - z.x0, sy = z.y1 - z.y0, l2 = sx * sx + sy * sy;
    let nx = 1, ny = 0; // dead centre on a point: step east
    if (d > 1e-3) { nx = dx / d; ny = dy / d; } else if (l2 > 0) { const l = Math.sqrt(l2); nx = -sy / l; ny = sx / l; } // on a line: sideways
    px += nx * (rr - d);
    py += ny * (rr - d);
  }
  for (const { panel, x: fx, y: fy, t } of roof) {
    if (Math.hypot(x - fx, y - fy) < reach(t)) continue; // down already
    const { dx, dy, left } = wayOut(panel, x, y, radius + ALLY_AI.dangerMargin);
    px += dx * left;
    py += dy * left;
  }
  out[0] = px;
  out[1] = py;
  return px !== 0 || py !== 0;
}

/** The same for whoever sees what is there, and for ally a at (x, y), who knows more (minds). */
export const dangerPush = (x, y, radius, out) => pushAt(x, y, radius, out, falls);
export const pushOn = (a, x, y, out) => pushAt(x, y, a.radius, out, minds(a), a.id);

const isShut = (world, x, y, r) => x < r || y < r || x > world.arena.w - r || y > world.arena.h - r || overlapsObstacle(world.map, x, y, r) || (world.frontier !== null && y < world.frontier + r) || !!shieldOver(world, x, y);

/** Is a circle of `radius` at (x, y) in a zone of this rank: true: one that has to be left whatever else there is, false: another? */
function within(x, y, radius, must, roof = falls, id = null) {
  for (let i = 0; i < zoneCount; i++) if (zones[i].must === must && isIn(zones[i], x, y, radius) && heeds(id, zones[i])) return true;
  return must && roof.some(({ panel, x: fx, y: fy, t }) => Math.hypot(x - fx, y - fy) >= reach(t) && wayOut(panel, x, y, radius + ALLY_AI.dangerMargin).left > 0);
}

/** What the way along `way` costs a machine at (x, y): what it could go while it turns there, how far it is until it is out of all it has to leave, and more for every step through other danger; Infinity where it is shut before that. */
function costOf(world, a, way, best) {
  const { type, x, y, facing, radius } = a, roof = minds(a);
  const { stride, most, risk } = F, { strafe, speed, turnRate } = ALLIES[type], ux = Math.cos(way) * stride, uy = Math.sin(way) * stride;
  let cost = strafe ? (Math.acos(Math.abs(Math.cos(way - facing))) * speed) / turnRate : 0; // forward or backward, but it has to turn first
  for (let k = 1; k * stride <= most && cost < best; k++) {
    const px = x + ux * k, py = y + uy * k;
    if (isShut(world, px, py, radius)) return Infinity;
    cost += stride * (within(px, py, radius, false, roof, a.id) ? risk : 1);
    if (!within(px, py, radius + F.clear, true, roof)) return cost;
  }
  return Infinity;
}

/**
 * The way out for machine a, rad, whose push out of all danger is (px, py). Of what has to be left whatever else (`must`) it settles on the shortest way that is not shut, through other danger where going round it is longer (ai.out), and keeps to it until it is out,
 * unless it finds it shut. Of other danger alone it goes straight, or as little off that as walls, rocks and shields leave free, on the side it took before where both are as good.
 */
export function wayFrom(world, a, px, py) {
  const { ai } = a, straight = Math.atan2(py, px);
  if (within(a.x, a.y, a.radius, true, minds(a))) {
    const look = F.stride + a.radius;
    if (ai.settled && !isShut(world, a.x + Math.cos(ai.out) * look, a.y + Math.sin(ai.out) * look, a.radius)) return ai.out;
    let best = Infinity, way = straight;
    for (let k = 0; k < F.ways; k++) {
      const to = straight + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (TAU / F.ways), cost = costOf(world, a, to, best);
      if (cost < best) { best = cost; way = to; }
    }
    if (best < Infinity) {
      ai.settled = true;
      ai.backs = best < F.back;
      return way;
    }
  }
  ai.settled = false;
  ai.backs = true;
  const far = Math.hypot(px, py) + a.radius;
  for (const off of F.turns) for (const side of off ? [ai.side, -ai.side] : [1]) {
    const way = straight + side * off, ux = Math.cos(way), uy = Math.sin(way);
    if (F.look.some((d) => d < far + F.look[0] && isShut(world, a.x + ux * d, a.y + uy * d, a.radius))) continue;
    if (off) ai.side = side;
    return way;
  }
  return straight;
}

const NEAREST = 0.15; // walking along the edge brings it no closer than this share of the way: it is there
const PUSH = [0, 0], GOAL = [0, 0];

/**
 * Where a machine that wants to go to (gx, gy) goes next: there, or along the edge of the danger right ahead (ai.round: which way around,
 * 0 none), or nowhere while the way around is shut or its goal lies inside.
 */
export function aroundDanger(world, a, gx, gy) {
  const { ai } = a, dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy), look = Math.min(d, ALLY_AI.dangerAhead);
  GOAL[0] = gx; GOAL[1] = gy;
  if (d < 1) { ai.round = 0; return GOAL; }
  let ux = dx / d, uy = dy / d;
  if (ai.useNav) {
    const n = (ai.way ?? world.nav).dir(a.x, a.y);
    if (n[0] || n[1]) [ux, uy] = n;
  }
  if (!pushOn(a, a.x + ux * look, a.y + uy * look, PUSH)) { ai.round = 0; return GOAL; }
  const l = Math.hypot(PUSH[0], PUSH[1]) || 1, tx = -PUSH[1] / l, ty = PUSH[0] / l, along = tx * ux + ty * uy;
  GOAL[0] = a.x; GOAL[1] = a.y;
  if (Math.abs(along) < NEAREST && pushOn(a, gx, gy, PUSH)) { ai.round = 0; return GOAL; }
  if (!ai.round || along * ai.round < -0.5) ai.round = along < 0 ? -1 : 1;
  for (const side of [ai.round, -ai.round]) {
    const x = a.x + tx * side * ALLY_AI.dangerAhead, y = a.y + ty * side * ALLY_AI.dangerAhead;
    if (overlapsObstacle(world.map, x, y, a.radius) || pushOn(a, x, y, PUSH)) continue;
    ai.round = side;
    GOAL[0] = x; GOAL[1] = y;
    break;
  }
  return GOAL;
}

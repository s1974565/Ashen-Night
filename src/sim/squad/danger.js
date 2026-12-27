// Danger zones allies step out of: red telegraphs, friendly strike areas and burning fields, gathered once per step.
import { ALLY_AI } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { laneHalf } from '../salvo.js';
import { overlapsObstacle } from '../terrain.js';

// segments (a point when x0 === x1) with a clearance radius, pooled across steps
const zones = [];
let zoneCount = 0;

function addZone(x0, y0, x1, y1, r) {
  if (!(r > 0)) return;
  const z = zones[zoneCount] || (zones[zoneCount] = {});
  z.x0 = x0; z.y0 = y0; z.x1 = x1; z.y1 = y1; z.r = r + ALLY_AI.dangerMargin;
  zoneCount++;
}

/** Where a friendly strike will hurt: the lane of its planes, the circle it scatters in or a single blast. */
function addStrikeZone(def, x, y, dx, dy) {
  if (def.jet) addZone(x, y, x + dx * def.length, y + dy * def.length, laneHalf(def));
  else if (def.spread) addZone(x, y, x, y, def.spread + def.splash);
  else addZone(x, y, x, y, (def.dps || def.kind === 'rail') ? def.radius : def.dropRadius || 0);
}

/** Gather this step's danger zones from hazards, landed beacons, running strikes and damaging fields. */
export function collectDanger(world) {
  zoneCount = 0;
  for (const h of world.hazards) {
    if (h.kind === 'line') addZone(h.x, h.y, h.x2, h.y2, h.w / 2);
    else addZone(h.x, h.y, h.x, h.y, h.r);
  }
  for (const b of world.beacons) {
    if (b.pods) for (const pod of b.pods) { if (!pod.landed) addStrikeZone(world.arsenal[b.id], pod.x, pod.y); }
    else if (b.landed) addStrikeZone(world.arsenal[b.id], (b.prey ?? b).x, (b.prey ?? b).y, b.dirX, b.dirY);
  }
  for (const s of world.strikes) addStrikeZone(s.def, s.x, s.y, s.dirX, s.dirY);
  for (const f of world.fields) if (f.def.dps) addZone(f.x, f.y, f.x, f.y, f.def.radius);
}

/** Sum of pushes out of every danger zone a circle at (x, y) touches; writes into out, returns true if in danger. */
export function dangerPush(x, y, radius, out) {
  let px = 0, py = 0;
  for (let i = 0; i < zoneCount; i++) {
    const z = zones[i];
    const sx = z.x1 - z.x0, sy = z.y1 - z.y0;
    const l2 = sx * sx + sy * sy;
    const t = l2 > 0 ? clamp(((x - z.x0) * sx + (y - z.y0) * sy) / l2, 0, 1) : 0;
    const dx = x - (z.x0 + sx * t), dy = y - (z.y0 + sy * t);
    const d2 = dx * dx + dy * dy;
    const rr = z.r + radius;
    if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2);
    let nx = 1, ny = 0; // dead centre on a point: step east
    if (d > 1e-3) { nx = dx / d; ny = dy / d; } else if (l2 > 0) { const l = Math.sqrt(l2); nx = -sy / l; ny = sx / l; } // on a line: sideways
    px += nx * (rr - d);
    py += ny * (rr - d);
  }
  out[0] = px;
  out[1] = py;
  return px !== 0 || py !== 0;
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
  if (!dangerPush(a.x + ux * look, a.y + uy * look, a.radius, PUSH)) { ai.round = 0; return GOAL; }
  const l = Math.hypot(PUSH[0], PUSH[1]) || 1, tx = -PUSH[1] / l, ty = PUSH[0] / l, along = tx * ux + ty * uy;
  GOAL[0] = a.x; GOAL[1] = a.y;
  if (Math.abs(along) < NEAREST && dangerPush(gx, gy, a.radius, PUSH)) { ai.round = 0; return GOAL; }
  if (!ai.round || along * ai.round < -0.5) ai.round = along < 0 ? -1 : 1;
  for (const side of [ai.round, -ai.round]) {
    const x = a.x + tx * side * ALLY_AI.dangerAhead, y = a.y + ty * side * ALLY_AI.dangerAhead;
    if (overlapsObstacle(world.map, x, y, a.radius) || dangerPush(x, y, a.radius, PUSH)) continue;
    ai.round = side;
    GOAL[0] = x; GOAL[1] = y;
    break;
  }
  return GOAL;
}

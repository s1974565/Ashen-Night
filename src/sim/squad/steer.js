// Movement: allies steer (velocity with bounded acceleration), never teleport. Feelers bend the path around obstacles,
// soft rings keep them apart and clear of the mech (stepping aside before it arrives, and out of its line of fire),
// a stuck ally detours sideways. resolveContacts is the hard safety net that runs after everyone has moved.
import { ALLY_AI } from '../../config/index.js';
import { angleDiff, clamp } from '../../core/math.js';
import { heldAtShield } from '../shields.js';
import { heldAtDoor, heldAtFrontier } from '../sites.js';
import { overlapsObstacle, resolveObstacles } from '../terrain.js';
import { clearOfVehicles, vehiclesOf } from '../vehicles.js';
import { giantPush } from './giants.js';
import { wayThrough } from './push.js';

const T = ALLY_AI.steer, L = T.lane, LANE_SLOPE = Math.tan(L.half);
const DESIRED = [0, 0];
const PUSH = [0, 0];

/** Bend direction (ux, uy) around obstacles ahead (feelers alternate sides, sticking to the last side that worked). */
function feel(map, a, ux, uy, speed, out) {
  const look = a.radius + T.look + speed * T.lookSpeed, ai = a.ai;
  out[0] = ux; out[1] = uy;
  if (!overlapsObstacle(map, a.x + ux * look, a.y + uy * look, a.radius)) return;
  const base = Math.atan2(uy, ux);
  for (let k = 1; k <= T.probes; k++) {
    for (let j = 0; j < 2; j++) {
      const s = j ? -ai.side : ai.side, ang = base + s * k * T.probeStep;
      const cx = Math.cos(ang), cy = Math.sin(ang);
      if (overlapsObstacle(map, a.x + cx * look, a.y + cy * look, a.radius)) continue;
      ai.side = s;
      out[0] = cx; out[1] = cy;
      return;
    }
  }
}

/** Soft pushes (scaled to speed): personal space from other allies, the mech now and where it is about to be, its fire lane. */
function avoidance(world, a, speed, out) {
  let px = 0, py = 0;
  const gap = a.state === 'fight' ? T.engaged : T.personal; // a machine that is pushed back or runs for safety takes the room there is
  for (const o of world.allies) {
    if (o === a || o.dead) continue;
    const rr = a.radius + o.radius + gap, dx = a.x - o.x, dy = a.y - o.y, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), w = (1 - d / rr) * T.sepStrength;
    px += (dx / d) * w;
    py += (dy / d) * w;
  }
  [px, py] = giantPush(a, px, py);
  const p = world.player;
  if (p.mode !== 'dropping') {
    const R = p.radius + a.radius + T.playerGap + T.avoid;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
    if (d < R && d > 1e-6) {
      const w = (1 - d / R) * T.avoidStrength;
      px += (dx / d) * w;
      py += (dy / d) * w;
    }
    // where the mech will be shortly: step to the side of its path rather than run ahead of it
    const pv = Math.hypot(p.vx, p.vy);
    if (pv > 1) {
      const fx = p.x + p.vx * T.predict, fy = p.y + p.vy * T.predict, ex = a.x - fx, ey = a.y - fy, e = Math.hypot(ex, ey);
      if (e < R) {
        const side = (p.vx * dy - p.vy * dx) >= 0 ? 1 : -1, w = (1 - e / R) * T.avoidStrength;
        px += (-p.vy / pv) * side * w;
        py += (p.vx / pv) * side * w;
      }
    }
    if (p.fireT < L.hold || p.reload > 0) { // never stand in front of the guns, nor in the pause of a reload
      const cx = Math.cos(p.aim), cy = Math.sin(p.aim), along = dx * cx + dy * cy, lat = dy * cx - dx * cy;
      const inside = along * LANE_SLOPE + a.radius + L.margin - Math.abs(lat);
      if (along > 0 && along < L.range && inside > 0) {
        const w = (lat < 0 ? -L.push : L.push) * Math.min(1, inside / L.margin); // eases off, so they settle beside the lane
        px -= cy * w;
        py += cx * w;
      }
    }
  }
  out[0] = px * speed;
  out[1] = py * speed;
}

/**
 * Steer ally a toward (gx, gy) at up to maxSpeed for one step: arrival easing, nav flow field when ai.useNav, detours,
 * avoidance, a walker's slow hull, bounded acceleration. Updates position, velocity and stuck tracking.
 */
export function steer(world, a, def, gx, gy, maxSpeed, dt) {
  const ai = a.ai, flees = a.state === 'flee'; // straight out: it goes by no other way
  const dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy);
  let wx = 0, wy = 0;
  if (d > T.arrive) {
    let ux = dx / d, uy = dy / d;
    // a defender on a long way that is stuck for the second time lets the flow field lead it out of the corner
    const lost = a.mode !== 'follow' && ai.detourT > 0 && ai.stuckN > 1 && d > ALLY_AI.leash;
    const through = wayThrough(world, a, gy);
    if (!flees && !ai.round && (through || ai.useNav || lost)) {
      const n = (through ?? ai.way ?? world.nav).dir(a.x, a.y); // a company's own way, or the one to the player
      if (n[0] || n[1]) { ux = n[0]; uy = n[1]; }
    }
    if (ai.detourT > 0 && !lost) { // sidestep the jam: a quarter turn toward the current side
      const s = ai.side, tx = ux;
      ux = -uy * s;
      uy = tx * s;
    }
    feel(world.map, a, ux, uy, maxSpeed, DESIRED);
    const sp = maxSpeed * clamp(d / T.slow, 0.25, 1);
    wx = DESIRED[0] * sp;
    wy = DESIRED[1] * sp;
  }
  avoidance(world, a, Math.max(maxSpeed, def.speed * def.walkFrac), PUSH);
  wx += PUSH[0];
  wy += PUSH[1];
  const wl = Math.hypot(wx, wy), cap = maxSpeed * T.overdrive + def.speed * T.dodge;
  if (wl > cap) { wx *= cap / wl; wy *= cap / wl; }
  if (def.strafe && wl > 1) { // a walker's legs carry it along its hull, also backward; sideways it shuffles
    const along = Math.cos(angleDiff(a.facing, Math.atan2(wy, wx))), k = Math.max(def.strafe, along, -along * def.reverse);
    wx *= k;
    wy *= k;
  }
  const turns = def.strafe && wl > 1 && Math.abs(Math.cos(angleDiff(a.facing, Math.atan2(wy, wx)))) < T.squared; // it is slow because it turns, not because it is held up
  let ax = wx - a.vx, ay = wy - a.vy;
  const al = Math.hypot(ax, ay), lim = def.accel * dt;
  if (al > lim) { ax *= lim / al; ay *= lim / al; }
  a.vx += ax;
  a.vy += ay;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  if (!(flees && turns)) trackStuck(ai, a.speed, d, dt);
}

function trackStuck(ai, speed, d, dt) {
  if (ai.detourT > 0) ai.detourT -= dt;
  if (d > T.arrive * 3 && speed < T.stuckSpeed) ai.stuckT += dt;
  else ai.stuckT = Math.max(0, ai.stuckT - T.stuckEase * dt);
  if (d <= T.arrive * 2) ai.stuckN = 0;
  if (ai.stuckT > T.stuckTime) {
    ai.stuckT = 0;
    ai.side = -ai.side;
    ai.detourT = T.detour;
    ai.stuckN++;
  }
}

function pushApart(a, b) {
  const rr = a.radius + b.radius, dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 < 1e-6) return;
  const d = Math.sqrt(d2), over = rr - d, ma = a.radius * a.radius, mb = b.radius * b.radius, ka = mb / (ma + mb);
  a.x += (dx / d) * over * ka; a.y += (dy / d) * over * ka;
  b.x -= (dx / d) * over * (1 - ka); b.y -= (dy / d) * over * (1 - ka);
}

/**
 * Out of the mech's hull, with the inward part of the velocity removed (they bump off it, they do not stick). Against
 * the arena edge the ally slides around the hull instead of being pushed out of bounds.
 */
function clearOfPlayer(world, a) {
  const p = world.player;
  if (p.mode === 'dropping') return;
  const rr = p.radius + a.radius, dx = a.x - p.x, dy = a.y - p.y, d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2), nx = d > 1e-6 ? dx / d : Math.cos(a.facing), ny = d > 1e-6 ? dy / d : Math.sin(a.facing);
  a.x = p.x + nx * rr;
  a.y = p.y + ny * rr;
  const { w, h } = world.arena, m = T.edge;
  if (a.x < m || a.x > w - m) { a.x = clamp(a.x, m, w - m); a.y = p.y + Math.sign(ny || 1) * Math.sqrt(Math.max(0, rr * rr - (a.x - p.x) ** 2)); }
  if (a.y < m || a.y > h - m) { a.y = clamp(a.y, m, h - m); a.x = p.x + Math.sign(nx || 1) * Math.sqrt(Math.max(0, rr * rr - (a.y - p.y) ** 2)); }
  const vn = a.vx * nx + a.vy * ny;
  if (vn < 0) { a.vx -= vn * nx; a.vy -= vn * ny; }
}

/** Put a newly placed ally on free ground: out of obstacles and the mech. */
export function settle(world, a) {
  resolveObstacles(world.map, a, a.radius);
  clearOfPlayer(world, a);
}

/** Hard constraints after everyone moved: no overlaps between allies, with obstacles, vehicles or the mech; inside the arena. */
export function resolveContacts(world, list, dt) {
  const { w, h } = world.arena, vehicles = vehiclesOf(world);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) pushApart(a, list[j]);
    resolveObstacles(world.map, a, a.radius);
    clearOfVehicles(vehicles, a, a.radius, dt);
    a.x = clamp(a.x, T.edge, w - T.edge);
    a.y = clamp(a.y, T.edge, h - T.edge);
    heldAtFrontier(world, a, a.radius);
    heldAtDoor(world, a, a.radius);
    heldAtShield(world, a, a.radius);
    clearOfPlayer(world, a);
  }
  for (const a of list) a.speed = Math.hypot(a.x - a.ai.ox, a.y - a.ai.oy) / dt;
}

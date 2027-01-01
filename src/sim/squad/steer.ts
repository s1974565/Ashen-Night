// Movement: allies steer (velocity with bounded acceleration), never teleport. Feelers bend the path around obstacles,
// soft rings keep them apart and clear of the mech (stepping aside before it arrives, and out of its line of fire),
// a stuck ally detours sideways. resolveContacts is the hard safety net that runs after everyone has moved.
import { ALLY_AI } from '../../config/index.ts';
import { angleDiff, clamp } from '../../core/math.ts';
import { heldAtShield } from '../shields.ts';
import { heldAtDoor, heldAtFrontier } from '../sites.ts';
import { deckOver, overlapsObstacle, resolveObstacles, underFeet } from '../terrain.ts';
import { clearOfVehicles, vehiclesOf } from '../vehicles.ts';
import { giantPush } from './giants.ts';
import { wayThrough } from './push.ts';
import { guardRail, leaveBridge } from './bridge.ts';
import type { Pair, AllyDef, AllyMind, Ally, World } from '../types.ts';
import type { GameMap } from '../terrain.ts';

const STEER = ALLY_AI.steer, LANE = STEER.lane, LANE_SLOPE = Math.tan(LANE.half);
const DESIRED: Pair = [0, 0];
const PUSH: Pair = [0, 0];

const onDeck = (map: GameMap, x: number, y: number) => map.decks && deckOver(map.decks, x, y);

function settleFooting(map: GameMap, ally: Ally) {
  const deck = onDeck(map, ally.x, ally.y);
  resolveObstacles(map, ally, ally.radius, -1, false, false, deck ? underFeet(deck.top) : null);
}

/** Bend direction (ux, uy) around obstacles ahead (feelers alternate sides, sticking to the last side that worked). */
function feel(map: GameMap, ally: Ally, ux: number, uy: number, speed: number, out: Pair) {
  const look = ally.radius + STEER.look + speed * STEER.lookSpeed, ai = ally.ai;
  const deck = onDeck(map, ally.x, ally.y), passes = deck ? underFeet(deck.top) : null;
  out[0] = ux; out[1] = uy;
  if (!overlapsObstacle(map, ally.x + ux * look, ally.y + uy * look, ally.radius, passes)) return;
  const base = Math.atan2(uy, ux);
  for (let probeIndex = 1; probeIndex <= STEER.probes; probeIndex++) {
    for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
      const side = sideIndex ? -ai.side : ai.side, angle = base + side * probeIndex * STEER.probeStep;
      const cx = Math.cos(angle), cy = Math.sin(angle);
      if (overlapsObstacle(map, ally.x + cx * look, ally.y + cy * look, ally.radius, passes)) continue;
      ai.side = side;
      out[0] = cx; out[1] = cy;
      return;
    }
  }
}

/** Soft pushes (scaled to speed): personal space from other allies, the mech now and where it is about to be, its fire lane. */
function avoidance(world: World, ally: Ally, speed: number, out: Pair) {
  let px = 0, py = 0;
  const gap = ally.ai.bridge ? 0 : ally.state === 'fight' ? STEER.engaged : STEER.personal;
  for (const other of world.allies) {
    if (other === ally || other.dead) continue;
    const clearance = ally.radius + other.radius + gap, dx = ally.x - other.x, dy = ally.y - other.y, distanceSq = dx * dx + dy * dy;
    if (distanceSq >= clearance * clearance || distanceSq < 1e-6) continue;
    const distance = Math.sqrt(distanceSq), weight = (1 - distance / clearance) * STEER.sepStrength;
    px += (dx / distance) * weight;
    py += (dy / distance) * weight;
  }
  [px, py] = giantPush(ally, px, py);
  const player = world.player;
  if (player.mode !== 'dropping') {
    const avoidRadius = player.radius + ally.radius + STEER.playerGap + STEER.avoid;
    const dx = ally.x - player.x, dy = ally.y - player.y, distance = Math.hypot(dx, dy);
    if (distance < avoidRadius && distance > 1e-6) {
      const weight = (1 - distance / avoidRadius) * STEER.avoidStrength;
      px += (dx / distance) * weight;
      py += (dy / distance) * weight;
    }
    // where the mech will be shortly: step to the side of its path rather than run ahead of it
    const pv = Math.hypot(player.vx, player.vy);
    if (pv > 1) {
      const fx = player.x + player.vx * STEER.predict, fy = player.y + player.vy * STEER.predict, ex = ally.x - fx, ey = ally.y - fy, predictedDistance = Math.hypot(ex, ey);
      if (predictedDistance < avoidRadius) {
        const side = (player.vx * dy - player.vy * dx) >= 0 ? 1 : -1, weight = (1 - predictedDistance / avoidRadius) * STEER.avoidStrength;
        px += (-player.vy / pv) * side * weight;
        py += (player.vx / pv) * side * weight;
      }
    }
    if (!ally.ai.bridge && (player.fireT < LANE.hold || player.reload > 0)) {
      const cx = Math.cos(player.aim), cy = Math.sin(player.aim), along = dx * cx + dy * cy, lat = dy * cx - dx * cy;
      const inside = along * LANE_SLOPE + ally.radius + LANE.margin - Math.abs(lat);
      if (along > 0 && along < LANE.range && inside > 0) {
        const weight = (lat < 0 ? -LANE.push : LANE.push) * Math.min(1, inside / LANE.margin); // eases off, so they settle beside the lane
        px -= cy * weight;
        py += cx * weight;
      }
    }
  }
  out[0] = px * speed;
  out[1] = py * speed;
}

/**
 * Steer the ally toward (gx, gy) at up to maxSpeed for one step: arrival easing, nav flow field when ai.useNav, detours,
 * avoidance, a walker's slow hull, bounded acceleration. Updates position, velocity and stuck tracking.
 */
export function steer(world: World, ally: Ally, def: AllyDef, gx: number, gy: number, maxSpeed: number, dt: number) {
  const ai = ally.ai, flees = ally.state === 'flee'; // straight out: it goes by no other way
  const leaving = !flees && !ai.bridge && onDeck(world.map, ally.x, ally.y);
  if (leaving) [gx, gy] = leaveBridge(ally, leaving);
  const dx = gx - ally.x, dy = gy - ally.y, distance = Math.hypot(dx, dy);
  let wx = 0, wy = 0;
  if (distance > (ai.bridge ? 2 : STEER.arrive)) {
    let ux = dx / distance, uy = dy / distance;
    // a defender on a long way that is stuck for the second time lets the flow field lead it out of the corner
    const lost = !ai.bridge && ally.mode !== 'follow' && ai.detourT > 0 && ai.stuckN > 1 && distance > ALLY_AI.leash;
    const through = wayThrough(world, ally, gy);
    if (!flees && !leaving && !ai.round && (through || ai.useNav || lost)) {
      const route = through ?? ai.way;
      const direction = route ? route.dir(ally.x, ally.y)
        : ally.mode === 'escort' ? world.nav.toConvoy(ally.x, ally.y) : world.nav.dir(ally.x, ally.y);
      if (direction[0] || direction[1]) { ux = direction[0]; uy = direction[1]; }
    }
    if (ai.detourT > 0 && !lost) { // sidestep the jam: a quarter turn toward the current side
      const side = ai.side, tx = ux;
      ux = -uy * side;
      uy = tx * side;
    }
    feel(world.map, ally, ux, uy, maxSpeed, DESIRED);
    const speed = maxSpeed * clamp(distance / STEER.slow, 0.25, 1);
    wx = DESIRED[0] * speed;
    wy = DESIRED[1] * speed;
  }
  avoidance(world, ally, Math.max(maxSpeed, def.speed * def.walkFrac), PUSH);
  wx += PUSH[0];
  wy += PUSH[1];
  const desiredSpeed = Math.hypot(wx, wy), cap = maxSpeed * STEER.overdrive + def.speed * STEER.dodge;
  if (desiredSpeed > cap) { wx *= cap / desiredSpeed; wy *= cap / desiredSpeed; }
  if (def.strafe && desiredSpeed > 1) { // a walker's legs carry it along its hull, also backward; sideways it shuffles
    const along = Math.cos(angleDiff(ally.facing, Math.atan2(wy, wx))), speedFactor = Math.max(def.strafe, along, -along * def.reverse!);
    wx *= speedFactor;
    wy *= speedFactor;
  }
  const turns = def.strafe && desiredSpeed > 1 && Math.abs(Math.cos(angleDiff(ally.facing, Math.atan2(wy, wx)))) < STEER.squared; // it is slow because it turns, not because it is held up
  let ax = wx - ally.vx, ay = wy - ally.vy;
  const acceleration = Math.hypot(ax, ay), lim = def.accel * dt;
  if (acceleration > lim) { ax *= lim / acceleration; ay *= lim / acceleration; }
  ally.vx += ax;
  ally.vy += ay;
  ally.x += ally.vx * dt;
  ally.y += ally.vy * dt;
  if (!(flees && turns)) trackStuck(ai, ally.speed, distance, dt);
}

function trackStuck(ai: AllyMind, speed: number, distance: number, dt: number) {
  if (ai.detourT > 0) ai.detourT -= dt;
  if (distance > STEER.arrive * 3 && speed < STEER.stuckSpeed) ai.stuckT += dt;
  else ai.stuckT = Math.max(0, ai.stuckT - STEER.stuckEase * dt);
  if (distance <= STEER.arrive * 2) ai.stuckN = 0;
  if (ai.stuckT > STEER.stuckTime) {
    ai.stuckT = 0;
    ai.side = -ai.side;
    ai.detourT = STEER.detour;
    ai.stuckN++;
  }
}

function pushApart(ally: Ally, other: Ally) {
  const clearance = ally.radius + other.radius, dx = ally.x - other.x, dy = ally.y - other.y, distanceSq = dx * dx + dy * dy;
  if (distanceSq >= clearance * clearance || distanceSq < 1e-6) return;
  const distance = Math.sqrt(distanceSq), over = clearance - distance, ma = ally.radius * ally.radius, mb = other.radius * other.radius, ka = mb / (ma + mb);
  ally.x += (dx / distance) * over * ka; ally.y += (dy / distance) * over * ka;
  other.x -= (dx / distance) * over * (1 - ka); other.y -= (dy / distance) * over * (1 - ka);
}

/**
 * Out of the mech's hull, with the inward part of the velocity removed (they bump off it, they do not stick). Against
 * the arena edge the ally slides around the hull instead of being pushed out of bounds.
 */
function clearOfPlayer(world: World, ally: Ally) {
  const player = world.player;
  if (player.mode === 'dropping') return;
  const clearance = player.radius + ally.radius, dx = ally.x - player.x, dy = ally.y - player.y, distanceSq = dx * dx + dy * dy;
  if (distanceSq >= clearance * clearance) return;
  const distance = Math.sqrt(distanceSq), nx = distance > 1e-6 ? dx / distance : Math.cos(ally.facing), ny = distance > 1e-6 ? dy / distance : Math.sin(ally.facing);
  ally.x = player.x + nx * clearance;
  ally.y = player.y + ny * clearance;
  const { w: width, h: height } = world.arena, margin = STEER.edge;
  if (ally.x < margin || ally.x > width - margin) { ally.x = clamp(ally.x, margin, width - margin); ally.y = player.y + Math.sign(ny || 1) * Math.sqrt(Math.max(0, clearance * clearance - (ally.x - player.x) ** 2)); }
  if (ally.y < margin || ally.y > height - margin) { ally.y = clamp(ally.y, margin, height - margin); ally.x = player.x + Math.sign(nx || 1) * Math.sqrt(Math.max(0, clearance * clearance - (ally.y - player.y) ** 2)); }
  const vn = ally.vx * nx + ally.vy * ny;
  if (vn < 0) { ally.vx -= vn * nx; ally.vy -= vn * ny; }
}

/** Put a newly placed ally on free ground: out of obstacles and the mech. */
export function settle(world: World, ally: Ally) {
  settleFooting(world.map, ally);
  clearOfPlayer(world, ally);
}

/** Hard constraints after everyone moved: no overlaps between allies, with obstacles, vehicles or the mech; inside the arena. */
export function resolveContacts(world: World, list: Ally[], dt: number) {
  const { w: width, h: height } = world.arena, vehicles = vehiclesOf(world);
  for (let index = 0; index < list.length; index++) {
    const ally = list[index];
    for (let otherIndex = index + 1; otherIndex < list.length; otherIndex++) pushApart(ally, list[otherIndex]);
    const deck = onDeck(world.map, ally.ai.ox, ally.ai.oy);
    if (deck) guardRail(ally, deck);
    settleFooting(world.map, ally);
    clearOfVehicles(vehicles, ally, ally.radius, dt);
    ally.x = clamp(ally.x, STEER.edge, width - STEER.edge);
    ally.y = clamp(ally.y, STEER.edge, height - STEER.edge);
    heldAtFrontier(world, ally, ally.radius);
    heldAtDoor(world, ally, ally.radius);
    heldAtShield(world, ally, ally.radius);
    clearOfPlayer(world, ally);
    if (deck) guardRail(ally, deck);
  }
  for (const ally of list) ally.speed = Math.hypot(ally.x - ally.ai.ox, ally.y - ally.ai.oy) / dt;
}

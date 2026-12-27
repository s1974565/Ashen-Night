// Flying escorts: a few craft that come from the ship, hover around the player for a while with their guns on whatever comes near, and fly back.
// Nothing on the field targets or hits them; time is their only limit. The simulation doesn't know where the ship is: a craft on its way in
// already moves with its slot, one on its way out stays where it left, and render/ draws the way between there and the hangar from `t`.
// Per craft, for render/ and audio/: phase 'arrive' | 'hover' | 'leave', t (s in it, below 0: not off the ship yet), x, y, z (absolute),
// vx, vy, vz, aim, firing. owed: damage its target still needs, passed: the one it left to the rounds in the air.
// Events: wingUp {id, name, count} as the first one is there, wingShot {id, x, y, z, aim} per round,
// wingLeave {id, name, kills} as they turn for home.
import { ENEMIES, PLAYER, STRIKE_RULES } from '../config/index.js';
import { angleDiff, approach, clamp } from '../core/math.js';
import { canHurt, getsThrough, reachAt, spawnBullet } from './combat.js';
import { targetZ } from './squad/perceive.js';
import { heldAtShield, shieldMark } from './shields.js';
import { heldAtFrontier } from './sites.js';
import { heightAt, lineOfSight, resolveObstacles, shotBlocked } from './terrain.js';

const R = STRIKE_RULES.wing, G = R.gun;

const eyeOf = (p) => PLAYER.eye[p.mode] ?? PLAYER.eye.mech;

/** Sends a wing to the player; one still around turns for home. */
export function callWing(world, def) {
  const p = world.player;
  for (const w of world.wings) w.life = Math.min(w.life, 0);
  const wing = {
    id: world.nextId++, def, life: def.life, maxLife: def.life, up: false, gone: false, yaw: p.aim, x: p.x, y: p.y, z: p.z || 0,
    eye: eyeOf(p), vx: 0, vy: 0, kills: 0, craft: [],
  };
  for (let i = 0; i < def.craft; i++) {
    const c = {
      id: world.nextId++, slot: R.slots[i % R.slots.length], phase: 'arrive', t: -i * R.gap, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      aim: p.aim, target: null, owed: 0, passed: null, passedT: 0, look: 0, cd: 0, firing: false,
    };
    station(world, wing, c);
    c.x = at.x; c.y = at.y; c.z = at.z;
    wing.craft.push(c);
  }
  world.wings.push(wing);
  return wing;
}

const at = { x: 0, y: 0, z: 0 };

const eyeLevel = (world, wing) => heightAt(world.map, wing.x, wing.y) + wing.z + wing.eye;

/** Where a craft's slot is now, into `at`: drawn in toward the player where a cliff or a tower stands, over it where there is no other room. */
function station(world, wing, c) {
  const [angle, reach, rise] = c.slot, a = wing.yaw + angle, { map, arena } = world, over = eyeLevel(world, wing) + rise;
  let top = null, ground = 0;
  for (let k = R.tries; k >= 0; k--) {
    const r = (reach * k) / R.tries;
    at.x = clamp(wing.x + Math.cos(a) * r, 0, arena.w);
    at.y = clamp(wing.y + Math.sin(a) * r, 0, arena.h);
    heldAtFrontier(world, at, R.radius);
    ground = heightAt(map, at.x, at.y);
    at.z = Math.max(over, ground + rise);
    top = shotBlocked(map, at.x, at.y, at.z - ground - R.clear);
    if (!top) return;
  }
  at.z = ground + top.height + R.clear;
}

/** Follow the player; while a new mech is on its way down they wait where the last one was. */
function follow(wing, p, dt) {
  const down = p.mode === 'dropping', ease = approach(R.ease, dt);
  wing.vx += ((down ? 0 : p.vx) - wing.vx) * ease;
  wing.vy += ((down ? 0 : p.vy) - wing.vy) * ease;
  if (down) return;
  wing.x = p.x; wing.y = p.y; wing.z = p.z || 0; wing.eye = eyeOf(p);
  wing.yaw += angleDiff(wing.yaw, p.aim) * approach(R.swing, dt);
}

/** Never right before the player's eyes, however hard the player runs into one. */
function giveRoom(world, wing, c) {
  const dx = c.x - wing.x, dy = c.y - wing.y, d = Math.hypot(dx, dy);
  if (d >= R.room || d < 1e-6 || c.z > eyeLevel(world, wing) + R.room) return;
  c.x = wing.x + (dx / d) * R.room;
  c.y = wing.y + (dy / d) * R.room;
}

/** Flies a craft toward its slot, around what is taller than it. */
function hold(world, wing, c, dt) {
  c.vx += ((at.x - c.x) * R.spring - (c.vx - wing.vx * R.drift) * R.damp) * dt;
  c.vy += ((at.y - c.y) * R.spring - (c.vy - wing.vy * R.drift) * R.damp) * dt;
  c.vz += ((at.z - c.z) * R.spring - c.vz * R.damp) * dt;
  const speed = Math.hypot(c.vx, c.vy, c.vz), k = speed > R.fastest ? R.fastest / speed : 1;
  c.vx *= k; c.vy *= k; c.vz *= k;
  c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  giveRoom(world, wing, c);
  resolveObstacles(world.map, c, R.radius, c.z - heightAt(world.map, c.x, c.y) - G.below);
  heldAtFrontier(world, c, R.radius);
  heldAtShield(world, c, R.radius, c.z);
  c.z = Math.max(c.z, heightAt(world.map, c.x, c.y) + R.clear);
}

function pickTarget(world, wing, c) {
  const { range, ap } = wing.def;
  let best = null, score = Infinity;
  world.forEnemiesNear(c.x, c.y, range, (e) => {
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (e.dead || d > range || !getsThrough(ap, e, c.x, c.y) || wing.craft.some((o) => o.passed === e)) return;
    const taken = wing.craft.some((o) => o !== c && o.target === e);
    const v = Math.hypot(e.x - wing.x, e.y - wing.y) * (e.z > 0 ? R.airborne : 1) * (taken ? R.taken : 1)
      * (d < ENEMIES[e.type].radius + R.steep && !canHurt(ap, e, true) ? R.plated : 1);
    if (v < score && lineOfSight(world.map, c.x, c.y, e.x, e.y, R.over)) { score = v; best = e; }
  });
  return best;
}

function shoot(world, wing, c, dist) {
  const { def } = wing, t = c.target, body = ENEMIES[t.type].radius;
  const a = c.aim + (world.rng.next() - 0.5) * G.spread, cx = Math.cos(a), cy = Math.sin(a), z = c.z - G.below;
  const ahead = clamp(dist - body - 1, 0, G.ahead), run = Math.max(dist - ahead - reachAt(t.type) - G.radius, 1);
  const drop = heightAt(world.map, t.x, t.y) + targetZ(t) - z, way = Math.hypot(run, drop), flat = (G.bulletSpeed * run) / way;
  const x = c.x + cx * ahead, y = c.y + cy * ahead;
  spawnBullet(world, {
    x, y, z, vx: cx * flat, vy: cy * flat, vz: (G.bulletSpeed * drop) / way, damage: def.damage, knock: G.knock, radius: G.radius,
    owner: 'wing', from: wing, pierce: def.pierce, ap: def.ap, life: def.range / flat,
  });
  world.events.emit('wingShot', { id: c.id, x, y, z, aim: a, pitch: c.pitch });
}

function fight(world, wing, c, dt) {
  c.look -= dt;
  c.passedT -= dt;
  if (c.passedT <= 0) c.passed = null;
  if (c.target?.dead) { c.target = null; c.look = 0; }
  if (c.look <= 0) {
    c.target = pickTarget(world, wing, c) ?? shieldMark(world, c.x, c.y, wing.def.range);
    c.look = c.target ? R.retarget : R.look;
    c.owed = c.target?.hp ?? 0;
  }
  c.cd = Math.max(c.cd - dt, -dt);
  const t = c.target, flight = t ? Math.hypot(t.x - c.x, t.y - c.y) / G.bulletSpeed : 0;
  const x = t ? t.x + t.vx * flight : 0, y = t ? t.y + t.vy * flight : 0;
  const off = angleDiff(c.aim, t ? Math.atan2(y - c.y, x - c.x) : wing.yaw), turn = clamp(off, -R.turnRate * dt, R.turnRate * dt);
  c.aim += turn;
  if (t) c.pitch = Math.atan2(heightAt(world.map, t.x, t.y) + targetZ(t) - c.z + G.below, Math.max(Math.hypot(x - c.x, y - c.y), 1));
  c.firing = !!t && Math.abs(off - turn) < R.aimTol;
  if (!c.firing || c.cd > 0) return;
  c.cd += 1 / wing.def.rate;
  shoot(world, wing, c, Math.hypot(x - c.x, y - c.y));
  c.owed -= wing.def.damage;
  if (c.owed <= 0) Object.assign(c, { target: null, look: 0, passed: t, passedT: R.passed }); // what is in the air will finish it: on to the next
}

/** The first one there starts the clock. */
function arrived(world, wing, c) {
  c.phase = 'hover';
  c.t = 0;
  if (wing.up) return;
  wing.up = true;
  world.events.emit('wingUp', { id: wing.id, name: wing.def.name, count: wing.craft.length });
}

function turnHome(c, i) {
  c.phase = 'leave';
  c.t = -i * R.gap;
  c.target = null;
  c.firing = false;
}

function updateCraft(world, wing, c, i, dt) {
  c.t += dt;
  if (c.phase === 'leave' && c.t >= 0) return;
  station(world, wing, c);
  hold(world, wing, c, dt);
  if (c.phase === 'arrive' && c.t >= R.arrive) arrived(world, wing, c);
  if (c.phase !== 'hover') return;
  if (wing.life <= 0) turnHome(c, i);
  else fight(world, wing, c, dt);
}

export function updateWings(world, dt) {
  const keep = [];
  for (const wing of world.wings) {
    follow(wing, world.player, dt);
    if (wing.up) wing.life -= dt;
    if (wing.life <= 0 && wing.up && !wing.gone) {
      wing.gone = true;
      world.events.emit('wingLeave', { id: wing.id, name: wing.def.name, kills: wing.kills });
    }
    wing.craft.forEach((c, i) => updateCraft(world, wing, c, i, dt));
    if (wing.craft.some((c) => c.phase !== 'leave' || c.t < R.leave)) keep.push(wing);
  }
  world.wings = keep;
}

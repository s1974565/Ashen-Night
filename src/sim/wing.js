// Flying escorts: a few craft that come from the ship, hover around the player for a while with their guns on whatever comes near, and fly back.
// Nothing on the field targets or hits them; time is their only limit. The simulation doesn't know where the ship is: a craft on its way in
// already moves with its slot, one on its way out stays where it left, and render/ draws the way between there and the hangar from `t`.
// They keep above or beside the machines too large to fly over (R.giant), and under the edge of the swarm's roof nobody gets (sim/sites.js).
// Per craft, for render/ and audio/: phase 'arrive' | 'hover' | 'leave', t (s in it, below 0: not off the ship yet), x, y, z (absolute),
// vx, vy, vz, aim, firing, jumps (how often the ship had jumped as it set out, or turned for home), rise (core/ship.js raisedBy). owed: damage its target still needs, passed: the one it left to the rounds in the air.
// Events: wingUp {id, name, count} as the first one is there, wingShot {id, x, y, z, aim} per round,
// wingLeave {id, name, kills} as they turn for home.
import { ENEMIES, FLIGHT, PLAYER, STRIKE_RULES } from '../config/index.js';
import { angleDiff, approach, clamp, dist2 } from '../core/math.js';
import { escortAt } from '../core/ship.js';
import { hitFactor, markOn, partAimedAt, scuteToward, spawnBullet, spotFrom } from './combat.js';
import { riseOver } from './landway.js';
import { underRoof } from './roof.js';
import { heldAtShield, shieldMark } from './shields.js';
import { heldAtFrontier } from './sites.js';
import { feetAt, heightAt, lineOfSight, resolveObstacles, shotBlocked } from './terrain.js';

const R = STRIKE_RULES.wing, G = R.gun, F = R.flank;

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
      aim: p.aim, jumps: world.ship.jumps, rise: 0, target: null, owed: 0, passed: null, passedT: 0, look: 0, cd: 0, firing: false, spot: 'body', worth: 0, round: false,
    };
    station(world, wing, c);
    c.x = at.x; c.y = at.y; c.z = at.z;
    c.rise = riseTo(world, c, R.arrive);
    wing.craft.push(c);
  }
  const most = Math.max(...wing.craft.map((c) => c.rise)); // they change places on the way as the player turns
  for (const c of wing.craft) c.rise = most;
  world.wings.push(wing);
  return wing;
}

const P = {}; // scratch
/** How much higher than by itself it has to fly on its way in or home, over the land in between. */
const riseTo = (world, c, time) => riseOver(world.map, c, R.room, time, (rise, t) => (escortAt(world.ship, { ...c, rise, t }, P), P));

const at = { x: 0, y: 0, z: 0 };

const eyeLevel = (world, wing) => heightAt(world.map, wing.x, wing.y) + wing.z + wing.eye;

/** The top of the giant a craft at (x, y) would be in or right beside, absolute; -Infinity where none stands. */
function giantTop(world, x, y) {
  let top = -Infinity;
  for (const e of world.bigEnemies) {
    const { radius, height } = ENEMIES[e.type];
    if (e.dead || height < R.giant || dist2(e.x, e.y, x, y) > (radius + R.radius + R.clear) ** 2) continue;
    top = Math.max(top, heightAt(world.map, e.x, e.y) + (e.z || 0) + (e.height ?? height) * FLIGHT.crown);
  }
  return top;
}

/** Behind a machine that only its back lets anything into, into `at`: over it and over what stands there. */
function behind(world, e) {
  const { radius, height } = ENEMIES[e.type], { map, arena } = world, r = radius + F.back;
  at.x = clamp(e.x - Math.cos(e.facing) * r, 0, arena.w);
  at.y = clamp(e.y - Math.sin(e.facing) * r, 0, arena.h);
  const ground = heightAt(map, at.x, at.y), tower = shotBlocked(map, at.x, at.y, F.up);
  at.z = Math.max(ground + F.up, heightAt(map, e.x, e.y) + height + F.over, tower ? ground + tower.height + R.clear : -Infinity, giantTop(world, at.x, at.y) + R.clear);
}

/** Where a craft's slot is now, into `at`: drawn in toward the player where a cliff, a tower or a giant stands, over it where there is no other room. */
function station(world, wing, c) {
  if (c.round && c.target && !c.target.dead) return behind(world, c.target);
  const [angle, reach, rise] = c.slot, a = wing.yaw + angle, { map, arena } = world, over = eyeLevel(world, wing) + rise;
  let top = 0;
  for (let k = R.tries; k >= 0; k--) {
    const r = (reach * k) / R.tries;
    at.x = clamp(wing.x + Math.cos(a) * r, 0, arena.w);
    at.y = clamp(wing.y + Math.sin(a) * r, 0, arena.h);
    heldAtFrontier(world, at, R.radius);
    const ground = heightAt(map, at.x, at.y);
    at.z = Math.max(over, ground + rise);
    const tower = shotBlocked(map, at.x, at.y, at.z - ground - R.clear);
    top = Math.max(tower ? ground + tower.height : -Infinity, giantTop(world, at.x, at.y)) + R.clear;
    if (top <= at.z) return;
  }
  at.z = top;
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

/** One that has come into a giant all the same is pushed out of its side. */
function awayFromGiants(world, c) {
  for (const e of world.bigEnemies) {
    const { radius, height } = ENEMIES[e.type], room = radius + R.radius, d = Math.hypot(c.x - e.x, c.y - e.y);
    if (e.dead || height < R.giant || d >= room || c.z > heightAt(world.map, e.x, e.y) + (e.z || 0) + (e.height ?? height)) continue;
    c.x = e.x + ((c.x - e.x) / (d || 1)) * room;
    c.y = e.y + ((c.y - e.y) / (d || 1)) * room;
  }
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
  awayFromGiants(world, c);
}

const isColossal = ({ type }) => ENEMIES[type].boss && !ENEMIES[type].static;

/**
 * Where a craft hits e hardest from where it is, into c: `spot` (as for markOn: the weak point wherever it shows, the body where only that lets its rounds in) and `worth` (× the damage of a round; 0: nothing gets in), and whether it has to fly
 * `round` it first, since only its back is soft. A nest is left alone where a plate still stands before it, and the giants
 * that walk altogether: those are for the player.
 */
function sizeUp(e, { ap, damage }, c) {
  c.round = false;
  c.worth = 0;
  if (isColossal(e) || (e.scutes && scuteToward(e, c.x - e.x, c.y - e.y) >= 0)) return c;
  c.spot = spotFrom(e, c.x, c.y, e.hp > damage); // whoever falls to the first round anyway gets it where it lands most surely
  c.worth = hitFactor(e, ap, partAimedAt(e, c.x, c.y, c.spot), false).share;
  if (c.spot === 'weak' && !c.worth) c.worth = hitFactor(e, ap, partAimedAt(e, c.x, c.y, c.spot = 'body'), false).share;
  if (!c.worth && ENEMIES[e.type].weak?.side === 'back') {
    c.spot = 'weak';
    c.worth = hitFactor(e, ap, 'weak', false).share;
    c.round = c.worth > 0;
  }
  return c;
}

const T = { x: 0, y: 0, spot: '', worth: 0, round: false }; // scratch
/** What it goes for next: whatever its rounds get into, at the weak point if need be, the nearest to the player first. */
function pickTarget(world, wing, c) {
  const { range } = wing.def;
  T.x = c.x; T.y = c.y;
  let best = null, score = Infinity;
  world.forEnemiesNear(c.x, c.y, range, (e) => {
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (e.dead || d > range || !sizeUp(e, wing.def, T).worth || wing.craft.some((o) => o.passed === e)) return;
    if (T.round && Math.hypot(e.x - wing.x, e.y - wing.y) > range) return; // not off after it
    const taken = wing.craft.some((o) => o !== c && o.target === e);
    const v = Math.hypot(e.x - wing.x, e.y - wing.y) * (e.z > 0 ? R.airborne : 1) * (taken ? R.taken : 1) * (T.round ? F.costs : 1);
    if (v < score && lineOfSight(world.map, c.x, c.y, e.x, e.y, R.over)) { score = v; best = e; }
  });
  return best;
}

function shoot(world, wing, c, dist) {
  const { def } = wing, t = c.target, body = ENEMIES[t.type].radius, { up, rim } = markOn(t, c.spot, c.x, c.y);
  const a = c.aim + (world.rng.next() - 0.5) * G.spread, cx = Math.cos(a), cy = Math.sin(a), z = c.z - G.below;
  const ahead = clamp(dist - body - 1, 0, G.ahead), run = Math.max(dist - ahead - rim - G.radius, 1);
  const drop = feetAt(world.map, t.x, t.y, ENEMIES[t.type].height) + up - z, way = Math.hypot(run, drop), flat = (G.bulletSpeed * run) / way;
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
    c.target = pickTarget(world, wing, c) ?? shieldMark(world, c.x, c.y, wing.def.range, { open: (x, y) => !underRoof(world, x, y) });
    c.look = c.target ? R.retarget : R.look;
    c.owed = c.target?.hp ?? 0;
    c.round = false;
  }
  c.cd = Math.max(c.cd - dt, -dt);
  const t = c.target;
  if (t && ENEMIES[t.type]) sizeUp(t, wing.def, c);
  const mark = t && markOn(t, c.spot, c.x, c.y), flight = t ? Math.hypot(t.x - c.x, t.y - c.y) / G.bulletSpeed : 0;
  const x = t ? t.x + mark.x + t.vx * flight : 0, y = t ? t.y + mark.y + t.vy * flight : 0;
  const off = angleDiff(c.aim, t ? Math.atan2(y - c.y, x - c.x) : wing.yaw), turn = clamp(off, -R.turnRate * dt, R.turnRate * dt);
  c.aim += turn;
  if (t) c.pitch = Math.atan2(feetAt(world.map, t.x, t.y, ENEMIES[t.type].height) + mark.up - c.z + G.below, Math.max(Math.hypot(x - c.x, y - c.y), 1));
  c.firing = !!t && Math.abs(off - turn) < R.aimTol;
  if (!c.firing || c.round || c.cd > 0) return;
  c.cd += 1 / wing.def.rate;
  shoot(world, wing, c, Math.hypot(x - c.x, y - c.y));
  c.owed -= wing.def.damage * c.worth;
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

function turnHome(world, c, i) {
  c.phase = 'leave';
  c.jumps = world.ship.jumps;
  c.rise = riseTo(world, { ...c, t: 0 }, R.leave);
  c.t = -i * R.gap;
  c.target = null;
  c.round = false;
  c.firing = false;
}

function updateCraft(world, wing, c, i, dt) {
  c.t += dt;
  if (c.phase === 'leave' && c.t >= 0) return;
  station(world, wing, c);
  hold(world, wing, c, dt);
  if (c.phase === 'arrive' && c.t >= R.arrive) arrived(world, wing, c);
  if (c.phase !== 'hover') return;
  if (wing.life <= 0) turnHome(world, c, i);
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

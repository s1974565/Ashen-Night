// Turrets, called from orbit or set up by the town: gatlings whose barrels spin up before they pour out rounds, rocket launchers and light guns.
// Per turret, for render/ui/audio: aim, spin (0..1 of full speed), firing, kills. Events: sentryShot {id, x, y, aim, kind, spin, town} per
// round, sentryEnd {x, y, name, kind, kills, town (nobody called it), place (the settlement it guards), cause}. It stands until its rounds
// are spent or the swarm has broken it; cause: 'spent' | 'lost' | 'replaced' (a newer one took its place) | 'left' (given up with its line).
import { ENEMIES, STRIKE_RULES } from '../config/index.js';
import { angleDiff, clamp, dist2 } from '../core/math.js';
import { canHurt, getsThrough, reachAt, spawnBullet } from './combat.js';
import { shieldMark } from './shields.js';
import { targetZ } from './squad/perceive.js';
import { heightAt, lineOfSight } from './terrain.js';

const R = STRIKE_RULES.sentry;

/** Set up a turret of a strike's or the town's kind at (x, y). Without `ammo` in its def it never runs dry, without `hp` nothing harms it. */
export function addSentry(world, def, x, y, { aim = 0, town = false, place = null } = {}) {
  const { ammo = Infinity, hp = Infinity, radius = R.radius } = def, id = world.nextId++;
  const s = { id, x, y, def, kind: def.gun, radius, ammo, maxAmmo: ammo, hp, maxHp: hp, town, place, aim, spin: 0, firing: false, kills: 0,
    target: null, cd: 0, look: town ? world.rng.next() * R.idle : 0, dead: false, end: null };
  world.sentries.push(s);
  return s;
}

/** A turret the player called; one too many sends the oldest away. */
export function callSentry(world, def, x, y, aim) {
  const called = world.sentries.filter((s) => !s.town && !s.dead);
  if (called.length >= R.maxCalled) endSentry(called[0], 'replaced');
  return addSentry(world, def, x, y, { aim });
}

/** It stops for good; updateSentries takes it off the field. */
export function endSentry(s, cause) {
  if (s.dead) return;
  s.dead = true;
  s.end = cause;
}

export const breakable = (s) => !s.dead && s.hp < Infinity;

/** The swarm hits a turret. */
export function damageSentry(world, s, amount) {
  if (!breakable(s)) return;
  s.hp = Math.max(0, s.hp - amount);
  world.events.emit('allyHit', { x: s.x, y: s.y });
  if (s.hp <= 0) endSentry(s, 'lost');
}

/**
 * The nearest enemy it can see and hurt from where it stands; one off to the side of the barrels counts as farther, so it sweeps the crowd instead of
 * jumping about, and one with less armour than the turret `prefers` much farther. The town's guns leave what is dug in alone.
 */
function pickTarget(world, s) {
  const range2 = s.def.range ** 2, ux = Math.cos(s.aim), uy = Math.sin(s.aim);
  const { ap, prefers = 0 } = s.def, blast = s.kind === 'rocket';
  let best = null, score = Infinity;
  world.forEnemiesNear(s.x, s.y, s.def.range, (e) => {
    const d2 = dist2(e.x, e.y, s.x, s.y);
    if (e.dead || d2 > range2 || !(blast ? canHurt(ap, e, true) : getsThrough(ap, e, s.x, s.y))) return;
    const { armor, static: dugIn } = ENEMIES[e.type];
    if (s.town && dugIn) return;
    const d = Math.sqrt(d2) + 1e-6;
    const v = d * (armor < prefers ? R.beneath : 1) * (1 + R.swing * (1 - ((e.x - s.x) * ux + (e.y - s.y) * uy) / d));
    if (v < score && lineOfSight(world.map, s.x, s.y, e.x, e.y, R.over)) { score = v; best = e; }
  });
  return best;
}

/** Keep a living target; look for a better one now and then, and for the next one at once. */
function updateTarget(world, s, dt) {
  s.look -= dt;
  if (s.target?.dead) { s.target = null; s.look = 0; }
  if (s.look > 0) return;
  s.target = pickTarget(world, s) ?? shieldMark(world, s.x, s.y, s.def.range);
  s.look = s.target ? R.retarget : s.town ? R.idle : R.look;
}

/** Swing toward where the target will be; returns how far off the barrels still are (rad) and its distance. */
function aimAt(world, s, dt) {
  const t = s.target, speed = s.def.rocketSpeed ?? R[s.kind].bulletSpeed;
  const flight = Math.hypot(t.x - s.x, t.y - s.y) / speed;
  const x = t.x + t.vx * flight, y = t.y + t.vy * flight;
  const off = angleDiff(s.aim, Math.atan2(y - s.y, x - s.x)), turn = clamp(off, -R.turnRate * dt, R.turnRate * dt);
  s.aim += turn;
  const dist = Math.hypot(x - s.x, y - s.y), rise = heightAt(world.map, t.x, t.y) + targetZ(t) - heightAt(world.map, s.x, s.y) - R[s.kind].height;
  s.pitch = clamp(Math.atan2(rise, Math.max(dist - reachAt(t.type), 1)), ...R.tilt);
  return [Math.abs(off - turn), dist];
}

function fire(world, s, dist) {
  const { def, kind, target } = s, G = R[kind], speed = def.rocketSpeed ?? G.bulletSpeed, body = ENEMIES[target.type].radius;
  const ahead = clamp(dist - body - 1, 0, G.ahead), close = ahead < G.ahead; // up against the barrels: the round starts beside it, at the height it aims for
  const a = s.aim + (world.rng.next() - 0.5) * G.spread, cx = Math.cos(a), cy = Math.sin(a);
  const x = s.x + cx * ahead, y = s.y + cy * ahead, d = Math.max(dist - ahead, 1);
  const tz = heightAt(world.map, target.x, target.y) + targetZ(target), z = close ? tz : heightAt(world.map, s.x, s.y) + G.height + Math.tan(s.pitch) * ahead;
  const rise = kind === 'rocket' ? d : Math.max(d - reachAt(target.type), 1); // a round is at that height where it meets the body
  const shot = { x, y, z, vx: cx * speed, vy: cy * speed, vz: ((tz - z) * speed) / rise, damage: def.damage, knock: G.knock, radius: G.radius,
    owner: 'sentry', from: s, pierce: def.pierce, ap: def.ap, life: def.range / speed };
  if (kind === 'rocket') Object.assign(shot, { rocket: true, splash: def.splash, source: def.source, life: d / speed, tx: x + cx * d, ty: y + cy * d });
  spawnBullet(world, shot);
  s.ammo--;
  world.events.emit('sentryShot', { id: s.id, x: s.x, y: s.y, aim: a, pitch: s.pitch, kind, spin: s.spin, town: s.town });
}

function updateSentry(world, s, dt) {
  updateTarget(world, s, dt);
  s.spin = clamp(s.spin + (s.target ? dt / R.spinUp : -dt / R.spinDown), 0, 1);
  s.cd = Math.max(s.cd - dt, -dt); // the part of a step a round came late counts toward the next one
  s.firing = false;
  if (!s.target) return;
  const [off, dist] = aimAt(world, s, dt), pace = s.kind === 'gun' ? s.spin : 1;
  s.firing = off < R.aimTol && pace >= R.fireAt;
  if (!s.firing || s.cd > 0) return;
  s.cd += 1 / (s.def.rate * pace);
  fire(world, s, dist);
}

export function updateSentries(world, dt) {
  const keep = [];
  for (const s of world.sentries) {
    if (s.ammo <= 0) endSentry(s, 'spent');
    if (s.dead) {
      world.events.emit('sentryEnd', { x: s.x, y: s.y, name: s.def.name, kind: s.kind, kills: s.kills, town: s.town, place: s.place, cause: s.end });
      continue;
    }
    updateSentry(world, s, dt);
    keep.push(s);
  }
  world.sentries = keep;
}

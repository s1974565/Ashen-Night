// Rounds and rockets in flight: they stop on enemies, cover and the ground.
import { PLAYER, ENEMIES, ENEMY_AI } from '../../config/index.js';
import { clamp, dist2, norm } from '../../core/math.js';
import { shieldEntry, wearShield } from '../shields.js';
import { shotBlocked, feetAt, heightAt } from '../terrain.js';
import { hitFactor } from './armor.js';
import { bite, damageEnemy, engage } from './damage.js';
import { explode, hitObstacle } from './explosions.js';
import { markOn, meetAt } from './meet.js';
import { hitScute } from './scutes.js';
import { onTheWay, shootTide } from './tidal.js';

const { arm: ARM, through: THROUGH } = PLAYER.mech.rockets;
const STEEP = 0.4; // of a slope that a round which keeps to the ground does not follow
const STRIDE = 40; // units a round goes at most between two looks at what is in its way

export function spawnBullet(world, b) {
  const round = {
    x: b.x, y: b.y, vx: b.vx, vy: b.vy, damage: b.damage, ap: b.ap ?? Infinity, apBlast: b.apBlast, radius: b.radius ?? 3,
    life: b.life, knock: b.knock ?? 0, owner: b.owner ?? 'player',
    // blast, source: damage and look of the explosion it ends in; prey: the machine it follows
    splash: b.splash ?? 0, blast: b.blast || b.damage, prey: b.prey, source: b.source ?? 'rocket', tx: b.tx, ty: b.ty, rocket: !!b.rocket,
    gun: b.gun, // the main gun it left (its look)
    // bodies it still flies on through as it kills them (through: also as it only wounds them; struck: those)
    pierce: b.pierce ?? 0, through: !!b.through, struck: null,
    met: null, // the body a rocket went off on
    shot: b.shot, // the player's: {x, y, z, side, goal} where and from which barrel it left, and how far off the aimed point was (for its look)
    shoulder: !!b.shoulder, unarmed: b.shoulder ? ARM : 0, // one of the player's rockets, which hurts their own side too (ownfire.js), and how far it still flies before its charge is live
    from: b.from, // the turret whose kill count it adds to
    x0: b.x, y0: b.y, // where it left its muzzle
    z: b.z, vz: b.vz ?? 0, // z (absolute height) only on aimed shots: they fly in 3D and stop on the ground
    fall: b.fall ?? 0, // how fast one that is lobbed falls (units/s²)
    skims: b.skims ?? 0, dives: b.dives, low: false, // how high over the ground it keeps, once it has come down to that
    fades: b.fades, full: b.damage, flown: 0, // over which way it loses its force (WEAPONS), what it had of it, s it has flown
    far: null, // bodies of the tide that it will meet (tidal.js)
  };
  if (round.gun && round.owner === 'player') round.far = onTheWay(world, round);
  world.bullets.push(round);
}

/** What the player's sight (PERKS.scope) adds to a hit of theirs on a weak point. */
const sharper = (world, crit) => (crit ? world.critMult : 1);

/** What of `amount` e loses to it: all of it to one of the player's own, to those of others no more than a giant's guard lets through. */
const taken = (world, e, { owner }, amount) => (owner === 'player' ? amount : bite(world, e, amount));

/**
 * A bullet meets this `part` of an enemy, or a plate that stands before it (`scute`, meetAt), at (x, y, z). The hit event
 * carries crit / part / bounce, so that what each hit was worth can be seen and heard, `off` [x, y], the way a round flies that was thrown back, and of a tank's shell `shell` (it struck a giant) or
 * `pierced` [x, y], its way through a smaller one.
 * Returns whether it got through the shell.
 */
function bulletHit(world, b, e, x, y, z, { part: on, scute }) {
  const def = ENEMIES[e.type];
  const [nx, ny] = norm(b.vx, b.vy);
  if (scute >= 0) {
    const through = hitScute(world, e, scute, b.ap, b.damage);
    engage(world, e, b.owner);
    world.events.emit('hit', { x, y, z, owner: b.owner, enemy: e.type, crit: false, part: true, bounce: !through, scute: true });
    return false;
  }
  const { share, crit, part, bounce } = hitFactor(e, b.ap, on, b.owner === 'player');
  engage(world, e, b.owner);
  if (bounce) glance(world, e);
  else damageEnemy(world, e, taken(world, e, b, b.damage * share * sharper(world, crit)), nx, ny, b.knock, b.owner, crit, b.from);
  world.events.emit('hit', { x, y, z, owner: b.owner, enemy: e.type, crit, part, bounce, ...(bounce && { off: thrownOff(e, x, y, nx, ny) }),
    ...(!bounce && b.gun === 'cannon' && (def.strides ? { shell: true } : { pierced: [nx, ny] })) });
  return !bounce;
}

/** Which way a round that came along (nx, ny) leaves the round body it met at (x, y). */
function thrownOff(e, x, y, nx, ny) {
  const [ox, oy] = norm(x - e.x, y - e.y), into = nx * ox + ny * oy;
  return norm(nx - 2 * into * ox, ny - 2 * into * oy);
}

/** A rocket goes off on a body: this one takes the whole blast, against the armour of the `part` it touched, or a plate that stands before it (`scute`). */
function rocketHit(world, b, e, z, { part, scute }) {
  const [nx, ny] = norm(b.vx, b.vy), { share, crit, bounce } = hitFactor(e, b.ap, part, b.owner === 'player');
  b.met = e;
  engage(world, e, b.owner);
  if (scute >= 0) {
    const through = hitScute(world, e, scute, b.ap, b.blast, true);
    world.events.emit('hit', { x: b.x, y: b.y, z, owner: b.owner, enemy: e.type, crit: false, part: true, bounce: !through, rocket: true, scute: true });
    return;
  }
  if (bounce) glance(world, e);
  else damageEnemy(world, e, taken(world, e, b, b.blast * share * sharper(world, crit)), nx, ny, b.knock, b.owner, crit, b.from);
  if (bounce || ENEMIES[e.type].boss) world.events.emit('hit', { x: b.x, y: b.y, z, owner: b.owner, enemy: e.type, crit, bounce, rocket: true });
}

/** A round off the shell does no harm, but a base hears it, and people see it. */
function glance(world, e) {
  e.glanced = true;
  if (e.post) e.post.alarm = true;
}

// the bullet being tested (one at a time, no closure per bullet): it, its path this step, how much of that is open (a shield may cross it) and
// whether it has stopped
const SHOT = { world: null, b: null, x0: 0, y0: 0, z0: 0, dt: 0, dx: 0, dy: 0, len: 0, open: 0, stopped: false };

/** What the shell of a tank does not fly on through: giants, and what a base is made of. */
const holds = ({ boss, static: fixed, flat }) => boss || (fixed && !flat);

/**
 * Does the bullet's path this step meet e? Hits it at the point of contact; a round that kills may fly on (`pierce`), some also
 * through those it only wounds (`through`).
 */
function meetBody(e) {
  const { world, b, x0, y0, dx, dy, len, open } = SHOT;
  if (SHOT.stopped || e.dead || e.sheltered || b.struck?.includes(e)) return;
  if (e.post?.spared && b.owner !== 'player') return; // no stray round takes from the player what is theirs (director/prelude.js)
  const def = ENEMIES[e.type], aimed = b.z !== undefined, foot = aimed ? feetAt(world.map, e.x, e.y, def.height) + (e.z || 0) : 0, slope = aimed ? (b.vz * SHOT.dt) / len : 0;
  const met = meetAt(e, e.x - x0, e.y - y0, dx, dy, aimed ? SHOT.z0 - foot : undefined, slope, b.radius, open), { at } = met, z = aimed ? SHOT.z0 + slope * at : undefined;
  if (at > open) return;
  if (b.rocket) {
    if (b.unarmed > 0 && def.mass <= THROUGH) { // it goes through a light one that this kills
      rocketHit(world, b, e, z, met);
      if (!e.dead) stopAt(b, at);
      return;
    }
    stopAt(b, at);
    rocketHit(world, b, e, z, met);
    return;
  }
  const wounded = bulletHit(world, b, e, x0 + dx * at, y0 + dy * at, z, met);
  if (b.pierce <= 0 || !(e.dead || (b.through && wounded)) || (b.gun === 'cannon' && holds(def))) return stopAt(b, at);
  b.pierce--;
  if (!e.dead) (b.struck ??= []).push(e);
}

/** The round ends `at` along its path: what it bursts into does so there. */
function stopAt(b, at) {
  SHOT.stopped = true;
  b.x = SHOT.x0 + SHOT.dx * at;
  b.y = SHOT.y0 + SHOT.dy * at;
  if (b.z !== undefined) b.z = SHOT.z0 + b.vz * SHOT.dt * (at / SHOT.len);
}

const LEAST = 1e-6; // of a path: one straight up or down has no way over the ground to divide by

function meetBodies(world, b, dt) {
  const len = Math.max(Math.hypot(b.vx, b.vy) * dt, LEAST);
  SHOT.world = world;
  SHOT.b = b;
  SHOT.x0 = b.x - b.vx * dt;
  SHOT.y0 = b.y - b.vy * dt;
  SHOT.z0 = b.z === undefined ? 0 : b.z - b.vz * dt;
  SHOT.dt = dt;
  SHOT.dx = (b.vx * dt) / len;
  SHOT.dy = (b.vy * dt) / len;
  const z0 = b.z === undefined ? -Infinity : SHOT.z0, entry = shieldEntry(world, SHOT.x0, SHOT.y0, z0, b.vx * dt, b.vy * dt, b.vz * dt);
  SHOT.len = len;
  SHOT.open = entry ? len * entry.at : len;
  SHOT.stopped = false;
  world.forEnemiesNear(b.x, b.y, b.radius + len + ENEMY_AI.bigRadius, meetBody);
  if (entry && !SHOT.stopped) meetShield(world, b, entry.base);
  return SHOT.stopped;
}

/** A round ends on a shield and wears it; what bursts does its part as a blast. */
function meetShield(world, b, base) {
  stopAt(b, SHOT.open);
  if (!b.rocket || b.unarmed > 0) wearShield(world, base, b.damage, b.x, b.y, b.z ?? base.shield.ground, b.owner);
}

const burst = (world, b) => explode(world, b.x, b.y, b.splash, b.blast, {
  ap: b.ap, apBlast: b.apBlast, knock: b.knock, source: b.source, own: b.shoulder, noSelf: b.shoulder, owner: b.owner, from: b.from, struck: b.met, wear: 1,
  lift: b.z === undefined ? 0 : Math.max(0, b.z - heightAt(world.map, b.x, b.y)), // where it met what it hit
});

/** A seeking rocket turns after its machine as long as that stands. */
function home(world, b) {
  if (b.prey.dead) { b.prey = null; return; }
  const speed = Math.hypot(b.vx, b.vy), { x, y, up } = markOn(b.prey, 'bulk');
  b.tx = b.prey.x + x;
  b.ty = b.prey.y + y;
  const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.life = d / speed;
  if (b.z !== undefined) b.vz = ((feetAt(world.map, b.prey.x, b.prey.y, ENEMIES[b.prey.type].height) + up - b.z) * speed) / d;
}

/** What is left of the force of a round that loses it on its way. */
function fade(b) {
  const [from, to] = b.fades, way = b.flown * Math.hypot(b.vx, b.vy, b.vz ?? 0);
  b.damage = b.full * clamp((to - way) / (to - from), 0, 1);
}

/** A round that has come down to the height it keeps over the ground stays at it, up and down, but for a steep slope. Returns how high it is now. */
function skim(b, rel, dt) {
  const off = b.skims - rel;
  b.low = Math.abs(off) < Math.hypot(b.vx, b.vy) * dt * STEEP;
  if (!b.low) return rel;
  b.z += off;
  b.vz = 0;
  return b.skims;
}

/** A round meant for a giant that a brow has made fly higher goes for its mark {z, t: s until it is there} again as soon as it is past that, and does not fly on level over the giant's head. */
function dive(b, dt) {
  const { z, t } = b.dives;
  b.vz = (z - b.z) / Math.max(t, dt);
  b.low = false;
  if ((b.dives.t -= dt) <= 0) b.dives = undefined;
}

/** One step of a bullet or rocket. Returns whether it flies on. */
function fly(world, b, dt) {
  const map = world.map, aimed = b.z !== undefined, inert = b.unarmed > 0; // inert: a rocket whose charge is not live yet meets things like any round
  if (b.prey) home(world, b);
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.life -= dt;
  b.flown += dt;
  if (b.fades) fade(b);
  let rel = 0;
  if (b.dives) dive(b, dt);
  if (aimed) {
    b.z += b.vz * dt - (b.fall * dt * dt) / 2;
    b.vz -= b.fall * dt;
    rel = b.z - heightAt(map, b.x, b.y);
    if (b.skims && (b.low || rel < b.skims)) rel = skim(b, rel, dt);
  }
  let hit = b.rocket && !inert && b.tx !== undefined && dist2(b.x, b.y, b.tx, b.ty) < (Math.hypot(b.vx, b.vy) * dt) ** 2 * 1.2;
  hit ||= meetBodies(world, b, dt) || (b.far !== null && shootTide(world, b));
  const wall = !hit && shotBlocked(map, b.x, b.y, aimed ? rel : undefined);
  if (wall) {
    hit = true;
    if (!b.rocket || inert) {
      world.events.emit('hit', { x: b.x, y: b.y, z: aimed ? b.z : undefined, wall: true });
      hitObstacle(world, wall, b.damage, b.owner, b.x, b.y);
    }
  }
  if (!hit && aimed && rel <= 0) { // into the ground where it was aimed
    hit = true;
    if (!b.splash || inert) world.events.emit('hit', { x: b.x, y: b.y, z: b.z - rel, ground: true });
  }
  if (b.splash && !inert && (hit || b.life <= 0)) burst(world, b);
  else if (!hit && b.life > 0) return true;
  return false;
}

/**
 * Move every bullet and rocket; they stop on enemies, cover and the ground, rockets also over the spot they were aimed at. A fast one takes several steps, so that
 * it goes through nothing on its way.
 */
export function updateBullets(world, dt) {
  const list = world.bullets;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i], n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / STRIDE)), part = dt / n;
    let flies = true;
    for (let k = 0; k < n && flies; k++) {
      flies = fly(world, b, part);
      if (b.unarmed > 0) b.unarmed -= Math.hypot(b.vx, b.vy, b.vz) * part;
    }
    if (flies) list[w++] = b;
  }
  list.length = w;
  SHOT.world = SHOT.b = null;
}

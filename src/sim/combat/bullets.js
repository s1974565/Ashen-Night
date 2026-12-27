// Rounds and rockets in flight: they stop on enemies, cover and the ground.
import { PLAYER, ENEMIES, ENEMY_AI } from '../../config/index.js';
import { dist2, norm } from '../../core/math.js';
import { shieldEntry, wearShield } from '../shields.js';
import { shotBlocked, heightAt } from '../terrain.js';
import { contactAt, hitFactor } from './armor.js';
import { ignite } from './burning.js';
import { damageEnemy, engage } from './damage.js';
import { explode, hitObstacle } from './explosions.js';

export function spawnBullet(world, b) {
  world.bullets.push({
    x: b.x, y: b.y, vx: b.vx, vy: b.vy, damage: b.damage, ap: b.ap ?? Infinity, radius: b.radius ?? 3,
    life: b.life, knock: b.knock ?? 0, owner: b.owner ?? 'player',
    // blast, source: damage and look of the explosion it ends in; prey: the machine it follows
    splash: b.splash ?? 0, blast: b.blast || b.damage, prey: b.prey, source: b.source ?? 'rocket', tx: b.tx, ty: b.ty, rocket: !!b.rocket,
    burn: b.burn, burnMult: b.burnMult ?? 1, gun: b.gun, // what it sets alight, the main gun it left (its look)
    // bodies it still flies on through as it kills them (through: also as it only wounds them; struck: those)
    pierce: b.pierce ?? 0, through: !!b.through, struck: null,
    met: null, // the body a rocket went off on
    shot: b.shot, // the player's: {x, y, z, side, goal} where and from which barrel it left, and how far off the aimed point was (for its look)
    from: b.from, // the turret whose kill count it adds to
    z: b.z, vz: b.vz ?? 0, // z (absolute height) only on aimed shots: they fly in 3D and stop on the ground
  });
}

/** What the player's sight (PERKS.scope) adds to a hit of theirs on a weak point. */
const sharper = (world, crit) => (crit ? world.critMult : 1);

/**
 * A bullet meets an enemy body at (x, y): aimed shots (z known) slip under or over plates and find weak points. The hit event
 * carries crit / part / bounce, so that what each hit was worth can be seen and heard.
 * Returns whether it got through the shell.
 */
function bulletHit(world, b, e, x, y, z, foot) {
  const def = ENEMIES[e.type];
  const [nx, ny] = norm(b.vx, b.vy);
  const { share, crit, part, bounce } = hitFactor(e, b.ap, nx, ny, z === undefined ? undefined : (z - foot) / def.height, b.owner === 'player');
  engage(world, e, b.owner);
  if (bounce) glance(world, e);
  else damageEnemy(world, e, b.damage * share * sharper(world, crit), nx, ny, b.knock, b.owner, crit, b.from);
  world.events.emit('hit', { x, y, z, owner: b.owner, enemy: e.type, crit, part, bounce, shell: !bounce && !!def.strides && b.gun === 'cannon' });
  return !bounce;
}

/** A rocket goes off on a body, at the height `frac` of it: this one takes the whole blast, against the armour of the part it touched. */
function rocketHit(world, b, e, z, frac) {
  const [nx, ny] = norm(b.vx, b.vy), { share, crit, bounce } = hitFactor(e, b.ap, nx, ny, frac, b.owner === 'player');
  b.met = e;
  engage(world, e, b.owner);
  if (bounce) glance(world, e);
  else damageEnemy(world, e, b.blast * share * sharper(world, crit), nx, ny, b.knock, b.owner, crit, b.from);
  if (bounce || ENEMIES[e.type].boss) world.events.emit('hit', { x: b.x, y: b.y, z, owner: b.owner, enemy: e.type, crit, bounce, rocket: true });
}

/** A round off the shell does no harm, but a base hears it. */
function glance(world, e) {
  if (e.post) e.post.alarm = true;
}

// the bullet being tested (one at a time, no closure per bullet): it, its path this step, how much of that is open (a shield may cross it) and
// whether it has stopped
const SHOT = { world: null, b: null, x0: 0, y0: 0, z0: 0, dt: 0, dx: 0, dy: 0, len: 0, open: 0, stopped: false };

/**
 * Does the bullet's path this step meet e? Hits it at the point of contact; a round that kills may fly on (`pierce`), some also
 * through those it only wounds (`through`).
 */
function meetBody(e) {
  const { world, b, x0, y0, dx, dy, len, open } = SHOT;
  if (SHOT.stopped || e.dead || e.sheltered || b.struck?.includes(e)) return;
  const def = ENEMIES[e.type], rr = b.radius + def.radius;
  const ex = e.x - x0, ey = e.y - y0, along = ex * dx + ey * dy, off2 = ex * ex + ey * ey - along * along;
  if (off2 >= rr * rr) return;
  const half = Math.sqrt(rr * rr - off2), aimed = b.z !== undefined;
  if (along - half > open || along + half < 0) return;
  const foot = aimed ? heightAt(world.map, e.x, e.y) + (e.z || 0) : 0, slope = aimed ? (b.vz * SHOT.dt) / len : 0;
  const at = Math.max(0, aimed && !b.rocket ? contactAt(def, along, off2, SHOT.z0 - foot, slope, b.radius) : along - half), z = aimed ? SHOT.z0 + slope * at : 0;
  if (at > open) return;
  if (aimed) { // over or under the body?
    const lean = def.flying ? PLAYER.aim.flyerLean : PLAYER.aim.lean;
    if (z < foot - lean || z > foot + def.height + lean) return;
  }
  if (b.rocket) {
    stopAt(b, at);
    rocketHit(world, b, e, aimed ? z : undefined, aimed ? (z - foot) / def.height : undefined);
    return;
  }
  const wounded = bulletHit(world, b, e, x0 + dx * at, y0 + dy * at, aimed ? z : undefined, foot);
  if (b.pierce <= 0 || !(e.dead || (b.through && wounded))) return stopAt(b, at);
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

function meetBodies(world, b, dt) {
  const len = Math.hypot(b.vx, b.vy) * dt;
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

/** A round ends on a shield and wears it, one that burns with a second of its fire on top; what bursts does its part as a blast. */
function meetShield(world, b, base) {
  stopAt(b, SHOT.open);
  if (!b.rocket) wearShield(world, base, b.damage + (b.burn ? b.burn.dps * b.burnMult : 0), b.x, b.y, b.z ?? base.shield.ground, b.owner);
}

const burst = (world, b) => explode(world, b.x, b.y, b.splash, b.blast, {
  ap: b.ap, knock: b.knock, source: b.source, friendly: false, owner: b.owner, from: b.from, struck: b.met, wear: 1,
  lift: b.z === undefined ? 0 : Math.max(0, b.z - heightAt(world.map, b.x, b.y)), // where it met what it hit
});

/** The height of the middle of a machine's body: what a rocket sent at it flies for. */
export const bodyMiddle = (world, e) => heightAt(world.map, e.x, e.y) + (e.z || 0) + ENEMIES[e.type].height / 2;

/** A seeking rocket turns after its machine as long as that stands. */
function home(world, b) {
  if (b.prey.dead) { b.prey = null; return; }
  const speed = Math.hypot(b.vx, b.vy), dx = b.prey.x - b.x, dy = b.prey.y - b.y, d = Math.hypot(dx, dy) || 1;
  b.tx = b.prey.x;
  b.ty = b.prey.y;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.life = d / speed;
  if (b.z !== undefined) b.vz = ((bodyMiddle(world, b.prey) - b.z) * speed) / d;
}

/** Move every bullet and rocket; they stop on enemies, cover and the ground, rockets also over the spot they were aimed at. */
export function updateBullets(world, dt) {
  const list = world.bullets, map = world.map;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i], aimed = b.z !== undefined;
    if (b.prey) home(world, b);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let rel = 0;
    if (aimed) {
      b.z += b.vz * dt;
      rel = b.z - heightAt(map, b.x, b.y);
    }
    let hit = b.rocket && b.tx !== undefined && dist2(b.x, b.y, b.tx, b.ty) < (Math.hypot(b.vx, b.vy) * dt) ** 2 * 1.2;
    hit ||= meetBodies(world, b, dt);
    const wall = !hit && shotBlocked(map, b.x, b.y, aimed ? rel : undefined);
    if (wall) {
      hit = true;
      if (!b.rocket) {
        world.events.emit('hit', { x: b.x, y: b.y, z: aimed ? b.z : undefined, wall: true });
        hitObstacle(world, wall, b.damage, b.owner, b.x, b.y);
      }
    }
    if (!hit && aimed && rel <= 0) { // into the ground where it was aimed
      hit = true;
      if (!b.splash) world.events.emit('hit', { x: b.x, y: b.y, z: b.z - rel, ground: true });
    }
    if (b.burn && hit) ignite(world, b.x, b.y, b.burn, b.burnMult, b.owner);
    if (b.splash && (hit || b.life <= 0)) burst(world, b);
    else if (!hit && b.life > 0 && world.inArena(b.x, b.y, 50)) list[w++] = b;
  }
  list.length = w;
  SHOT.world = SHOT.b = null;
}

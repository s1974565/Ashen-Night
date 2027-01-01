import type { EnemyDef, Enemy, Collision, Bullet, World, BulletSpec } from '../types.ts';
// Rounds and rockets in flight: they stop on enemies, cover and the ground.
import { PLAYER, ENEMIES, ENEMY_AI, EXPLOSION } from '../../config/index.ts';
import { fading } from '../../core/battle/falloff.ts';
import { clamp, dist2, norm } from '../../core/math.ts';
import type { ProtectedSite } from '../shields.ts';
import { shieldEntry, wearShield } from '../shields.ts';
import { shotBlocked, feetAt, gateEntry, heightAt } from '../terrain.ts';
import { hitFactor } from './armor.ts';
import { weakBlast } from './blast.ts';
import { damageEnemy, engage } from './damage.ts';
import { explode, hitObstacle } from './explosions.ts';
import { markOn, meetAt } from './meet.ts';
import { hitScute } from './scutes.ts';
import { onTheWay, shootTide } from './tidal.ts';

const { arm: ARM, through: THROUGH } = PLAYER.mech.rockets;
const STEEP = 0.4; // of a slope that a round which keeps to the ground does not follow
const STRIDE = 40; // units a round goes at most between two looks at what is in its way
const fadeBlast = fading(EXPLOSION.fall);

export function spawnBullet(world: World, bulletSpec: BulletSpec) {
  const round: Bullet = {
    x: bulletSpec.x, y: bulletSpec.y, vx: bulletSpec.vx, vy: bulletSpec.vy, damage: bulletSpec.damage, ap: bulletSpec.ap ?? Infinity, apBlast: bulletSpec.apBlast, radius: bulletSpec.radius ?? 3,
    life: bulletSpec.life, knock: bulletSpec.knock ?? 0, owner: bulletSpec.owner ?? 'player',
    // blast, source: damage and look of the explosion it ends in; prey: the machine it follows
    splash: bulletSpec.splash ?? 0, blast: bulletSpec.blast || bulletSpec.damage, prey: bulletSpec.prey, source: bulletSpec.source ?? 'rocket', tx: bulletSpec.tx, ty: bulletSpec.ty, rocket: !!bulletSpec.rocket,
    gun: bulletSpec.gun, // the main gun it left (its look)
    // bodies it still flies on through as it kills them (through: also as it only wounds them; struck: those)
    pierce: bulletSpec.pierce ?? 0, through: !!bulletSpec.through, struck: null,
    met: null, // the body the round went off on
    shot: bulletSpec.shot, // the player's: {x, y, z, side, goal} where and from which barrel it left, and how far off the aimed point was (for its look)
    unarmed: bulletSpec.shoulder ? ARM : 0,
    from: bulletSpec.from, // the turret whose kill count it adds to
    x0: bulletSpec.x, y0: bulletSpec.y, // where it left its muzzle
    z: bulletSpec.z, vz: bulletSpec.vz ?? 0, // z (absolute height) only on aimed shots: they fly in 3D and stop on the ground
    fall: bulletSpec.fall ?? 0, // how fast one that is lobbed falls (units/s²)
    skims: bulletSpec.skims ?? 0, dives: bulletSpec.dives, low: false, // how high over the ground it keeps, once it has come down to that
    fades: bulletSpec.fades, full: bulletSpec.damage, flown: 0, // over which way it loses its force (WEAPONS), what it had of it, s it has flown
    far: null, // bodies of the tide that it will meet (tidal.ts)
  };
  if (round.gun && round.owner === 'player') round.far = onTheWay(world, round);
  world.bullets.push(round);
}

/** What the player's sight (PERKS.scope) adds to a hit of theirs on a weak point. */
const sharper = (world: World, crit?: boolean) => (crit ? world.critMult : 1);

/**
 * A bullet meets this `part` of an enemy, or a plate that stands before it (`scute`, meetAt), at (x, y, z). The hit event
 * carries crit / part / bounce, so that what each hit was worth can be seen and heard, `off` [x, y], the way a round flies that was thrown back, and of a tank's shell `shell` (it struck a giant) or
 * `pierced` [x, y], its way through a smaller one.
 * Returns whether it got through the shell.
 */
function bulletHit(world: World, bullet: Bullet, enemy: Enemy, worldX: number, worldY: number, height: number | undefined, { part: on, scute }: Collision) {
  if (typeof RECORD_PAGE !== 'undefined' && RECORD_PAGE && bullet.shot) world.onGunContact?.(bullet.shot, enemy.id);
  const def = ENEMIES[enemy.type];
  const [nx, ny] = norm(bullet.vx, bullet.vy);
  if (scute >= 0) {
    const through = hitScute(world, enemy, scute, bullet.ap, bullet.damage);
    engage(world, enemy, bullet.owner);
    world.events.emit('hit', { x: worldX, y: worldY, z: height, owner: bullet.owner, enemy: enemy.type, crit: false, part: true, bounce: !through, scute: true });
    return false;
  }
  const { share, crit, part, bounce } = hitFactor(enemy, bullet.ap, on, bullet.owner === 'player');
  engage(world, enemy, bullet.owner);
  if (bounce) glance(world, enemy);
  else damageEnemy(world, enemy, bullet.damage * share * sharper(world, crit), nx, ny, bullet.knock, bullet.owner, crit, bullet.from);
  world.events.emit('hit', { x: worldX, y: worldY, z: height, owner: bullet.owner, enemy: enemy.type, crit, part, bounce, ...(bounce && { off: thrownOff(enemy, worldX, worldY, nx, ny) }),
    ...(!bounce && bullet.gun === 'cannon' && (def.strides ? { shell: true } : { pierced: [nx, ny] })) });
  return !bounce;
}

/** Which way a round that came along (nx, ny) leaves the round body it met at (x, y). */
function thrownOff(enemy: Enemy, worldX: number, worldY: number, nx: number, ny: number) {
  const [ox, oy] = norm(worldX - enemy.x, worldY - enemy.y), into = nx * ox + ny * oy;
  return norm(nx - 2 * into * ox, ny - 2 * into * oy);
}

/** A rocket goes off on a body: this one takes the whole blast, against the armour of the `part` it touched, or a plate that stands before it (`scute`). */
function rocketHit(world: World, bullet: Bullet, enemy: Enemy, height: number | undefined, { part, scute }: Collision) {
  const [nx, ny] = norm(bullet.vx, bullet.vy);
  bullet.met = enemy;
  engage(world, enemy, bullet.owner);
  if (scute >= 0) {
    const through = hitScute(world, enemy, scute, bullet.ap, bullet.blast, true);
    world.events.emit('hit', { x: bullet.x, y: bullet.y, z: height, owner: bullet.owner, enemy: enemy.type, crit: false, part: true, bounce: !through, rocket: true, scute: true });
    return;
  }
  const direct = hitFactor(enemy, bullet.ap, part, bullet.owner === 'player');
  const impact = bullet.blast * direct.share * sharper(world, direct.crit), critical = direct.crit;
  const weak = part === 'weak' || bullet.unarmed > 0 ? 0 : weakBlast(world, enemy, {
    x: bullet.x, y: bullet.y, z: height ?? heightAt(world.map, bullet.x, bullet.y), radius: bullet.splash,
    damage: bullet.blast, ap: bullet.apBlast ?? bullet.ap, fade: fadeBlast, round: bullet
  }) * sharper(world, bullet.owner === 'player');
  const crit = critical || (weak > impact && bullet.owner === 'player'), bounce = !impact && !weak;
  if (bounce) glance(world, enemy);
  else damageEnemy(world, enemy, Math.max(impact, weak), nx, ny, bullet.knock, bullet.owner, crit, bullet.from);
  if (bounce || ENEMIES[enemy.type].boss) world.events.emit('hit', { x: bullet.x, y: bullet.y, z: height, owner: bullet.owner, enemy: enemy.type, crit, bounce, rocket: true });
}

/** A round off the shell does no harm, but a base hears it, and people see it. */
function glance(world: World, enemy: Enemy) {
  enemy.glanced = true;
  if (enemy.post) enemy.post.alarm = true;
}

// the bullet being tested (one at a time, no closure per bullet): it, its path this step, how much of that is open (a shield may cross it) and
// whether it has stopped
const SHOT: {
  world: World | null; bullet: Bullet | null; x0: number; y0: number; z0: number;
  dt: number; dx: number; dy: number; len: number; open: number; stopped: boolean;
} = { world: null, bullet: null, x0: 0, y0: 0, z0: 0, dt: 0, dx: 0, dy: 0, len: 0, open: 0, stopped: false };

/** What the shell of a tank does not fly on through: giants, and what a base is made of. */
const holds = ({ boss, static: fixed, flat }: EnemyDef) => boss || (fixed && !flat);

/**
 * Does the bullet's path this step meet e? Hits it at the point of contact; a round that kills may fly on (`pierce`), some also
 * through those it only wounds (`through`).
 */
function meetBody(enemy: Enemy) {
  const { world, bullet, x0, y0, dx, dy, len, open } = SHOT;
  if (!world || !bullet || SHOT.stopped || enemy.dead || enemy.sheltered || bullet.struck?.includes(enemy)) return;
  if (enemy.post?.spared && bullet.owner !== 'player') return; // no stray round takes from the player what is theirs (director/prelude.ts)
  const def = ENEMIES[enemy.type], aimed = bullet.z !== undefined, foot = aimed ? feetAt(world.map, enemy.x, enemy.y, def.height) + (enemy.z || 0) : 0, slope = aimed ? (bullet.vz * SHOT.dt) / len : 0;
  const met = meetAt(enemy, enemy.x - x0, enemy.y - y0, dx, dy, aimed ? SHOT.z0 - foot : undefined, slope, bullet.radius, open), { at } = met, height = aimed ? SHOT.z0 + slope * at : undefined;
  if (at > open) return;
  if (bullet.rocket) {
    if (bullet.unarmed > 0 && def.mass <= THROUGH) { // it goes through a light one that this kills
      rocketHit(world, bullet, enemy, height, met);
      if (!enemy.dead) stopAt(bullet, at);
      return;
    }
    stopAt(bullet, at);
    rocketHit(world, bullet, enemy, height, met);
    return;
  }
  const wounded = bulletHit(world, bullet, enemy, x0 + dx * at, y0 + dy * at, height, met);
  if (bullet.pierce <= 0 || !(enemy.dead || (bullet.through && wounded)) || (bullet.gun === 'cannon' && holds(def))) {
    if (bullet.splash) {
      bullet.met = enemy;
      bullet.metPart = met.scute >= 0 ? 'scute' : met.part;
    }
    return stopAt(bullet, at);
  }
  bullet.pierce--;
  if (!enemy.dead) (bullet.struck ??= []).push(enemy);
}

/** The round ends `at` along its path: what it bursts into does so there. */
function stopAt(bullet: Bullet, at: number) {
  SHOT.stopped = true;
  bullet.x = SHOT.x0 + SHOT.dx * at;
  bullet.y = SHOT.y0 + SHOT.dy * at;
  if (bullet.z !== undefined) bullet.z = SHOT.z0 + bullet.vz * SHOT.dt * (at / SHOT.len);
}

const LEAST = 1e-6; // of a path: one straight up or down has no way over the ground to divide by

function meetBodies(world: World, bullet: Bullet, dt: number, gate: number) {
  const len = Math.max(Math.hypot(bullet.vx, bullet.vy) * dt, LEAST);
  SHOT.world = world;
  SHOT.bullet = bullet;
  SHOT.x0 = bullet.x - bullet.vx * dt;
  SHOT.y0 = bullet.y - bullet.vy * dt;
  SHOT.z0 = bullet.z === undefined ? 0 : bullet.z - bullet.vz * dt;
  SHOT.dt = dt;
  SHOT.dx = (bullet.vx * dt) / len;
  SHOT.dy = (bullet.vy * dt) / len;
  const z0 = bullet.z === undefined ? -Infinity : SHOT.z0, entry = shieldEntry(world, SHOT.x0, SHOT.y0, z0, bullet.vx * dt, bullet.vy * dt, bullet.vz * dt);
  SHOT.len = len;
  SHOT.open = len * Math.min(gate, entry?.at ?? 1);
  SHOT.stopped = false;
  world.forEnemiesNear(bullet.x, bullet.y, bullet.radius + len + ENEMY_AI.bigRadius, meetBody);
  if (!SHOT.stopped && gate <= (entry?.at ?? 1)) {
    stopAt(bullet, SHOT.open);
    if (!bullet.splash) world.events.emit('hit', { x: bullet.x, y: bullet.y, z: bullet.z, wall: true });
  } else if (entry && !SHOT.stopped) meetShield(world, bullet, entry.base);
  return SHOT.stopped;
}

/** A round ends on a shield and wears it; what bursts does its part as a blast. */
function meetShield(world: World, bullet: Bullet, base: ProtectedSite) {
  stopAt(bullet, SHOT.open);
  if (bullet.splash) bullet.intercepted = base.shield;
  if (!bullet.rocket || bullet.unarmed > 0) wearShield(world, base, bullet.damage, bullet.x, bullet.y, bullet.z ?? base.shield.ground, bullet.owner);
}

const burst = (world: World, bullet: Bullet, airburstZ?: number) => explode(world, bullet.x, bullet.y, bullet.splash, bullet.blast, {
  airburstZ, round: bullet,
  ap: bullet.rocket ? bullet.ap : bullet.apBlast ?? bullet.ap, apBlast: bullet.apBlast,
  knock: bullet.knock, source: bullet.source, owner: bullet.owner, from: bullet.from, struck: bullet.rocket ? bullet.met : null, wear: 1,
  lift: bullet.z === undefined ? 0 : Math.max(0, bullet.z - heightAt(world.map, bullet.x, bullet.y)), // where it met what it hit
});

/** A seeking rocket turns after its machine as long as that stands. */
function home(world: World, bullet: Bullet, prey: Enemy) {
  if (prey.dead) { bullet.prey = null; return; }
  const speed = Math.hypot(bullet.vx, bullet.vy), { x: worldX, y: worldY, up } = markOn(prey, 'bulk');
  bullet.tx = prey.x + worldX;
  bullet.ty = prey.y + worldY;
  const dx = bullet.tx - bullet.x, dy = bullet.ty - bullet.y, distance = Math.hypot(dx, dy) || 1;
  bullet.vx = (dx / distance) * speed;
  bullet.vy = (dy / distance) * speed;
  bullet.life = distance / speed;
  if (bullet.z !== undefined) bullet.vz = ((feetAt(world.map, prey.x, prey.y, ENEMIES[prey.type].height) + up - bullet.z) * speed) / distance;
}

/** What is left of the force of a round that loses it on its way. */
function fade(bullet: Bullet, [from, to]: readonly number[]) {
  const way = bullet.flown * Math.hypot(bullet.vx, bullet.vy, bullet.vz ?? 0);
  bullet.damage = bullet.full * clamp((to - way) / (to - from), 0, 1);
}

/** A round that has come down to the height it keeps over the ground stays at it, up and down, but for a steep slope. Returns how high it is now. */
function skim(bullet: Bullet, height: number, rel: number, dt: number) {
  const off = bullet.skims - rel;
  bullet.low = Math.abs(off) < Math.hypot(bullet.vx, bullet.vy) * dt * STEEP;
  if (!bullet.low) return rel;
  bullet.z = height + off;
  bullet.vz = 0;
  return bullet.skims;
}

/** A round meant for a giant that a brow has made fly higher goes for its mark {z, t: s until it is there} again as soon as it is past that, and does not fly on level over the giant's head. */
function dive(bullet: Bullet, height: number, goal: NonNullable<Bullet['dives']>, dt: number) {
  bullet.vz = (goal.z - height) / Math.max(goal.t, dt);
  bullet.low = false;
  if ((goal.t -= dt) <= 0) bullet.dives = undefined;
}

/** One step of a bullet or rocket. Returns whether it flies on. */
function fly(world: World, bullet: Bullet, dt: number) {
  const map = world.map, inert = bullet.unarmed > 0; // inert: a rocket whose charge is not live yet meets things like any round
  if (bullet.prey) home(world, bullet, bullet.prey);
  if (bullet.gun && bullet.owner === 'player') dt = Math.min(dt, bullet.life);
  bullet.x += bullet.vx * dt;
  bullet.y += bullet.vy * dt;
  bullet.life -= dt;
  bullet.flown += dt;
  if (bullet.fades) fade(bullet, bullet.fades);
  let rel = 0;
  if (bullet.z !== undefined) {
    if (bullet.dives) dive(bullet, bullet.z, bullet.dives, dt);
    bullet.z += bullet.vz * dt - (bullet.fall * dt * dt) / 2;
    bullet.vz -= bullet.fall * dt;
    rel = bullet.z - heightAt(map, bullet.x, bullet.y);
    if (bullet.skims && (bullet.low || rel < bullet.skims)) rel = skim(bullet, bullet.z, rel, dt);
  }
  const gate = map.decks && bullet.owner === 'ally' && bullet.z !== undefined
    ? gateEntry(map.decks, bullet.x - bullet.vx * dt, bullet.y - bullet.vy * dt, bullet.z - bullet.vz * dt, bullet.x, bullet.y, bullet.z)
    : Infinity;
  let hit = gate === Infinity && bullet.rocket && !inert && bullet.tx !== undefined && bullet.ty !== undefined &&
    dist2(bullet.x, bullet.y, bullet.tx, bullet.ty) < (Math.hypot(bullet.vx, bullet.vy) * dt) ** 2 * 1.2;
  hit ||= meetBodies(world, bullet, dt, gate) || (bullet.far !== null && shootTide(world, bullet));
  const wall = !hit && shotBlocked(map, bullet.x, bullet.y, bullet.z !== undefined ? rel : undefined);
  if (wall) {
    hit = true;
    if (!bullet.rocket || inert) {
      world.events.emit('hit', { x: bullet.x, y: bullet.y, z: bullet.z, wall: true });
      hitObstacle(world, wall, bullet.damage, bullet.owner, bullet.x, bullet.y);
    }
  }
  if (!hit && bullet.z !== undefined && rel <= 0) { // into the ground where it was aimed
    hit = true;
    if (!bullet.splash || inert) world.events.emit('hit', { x: bullet.x, y: bullet.y, z: bullet.z - rel, ground: true });
  }
  if (bullet.splash && !inert && (hit || bullet.life <= 0)) burst(world, bullet, !hit && bullet.gun && bullet.owner === 'player' ? bullet.z : undefined);
  else if (!hit && bullet.life > 0) return true;
  return false;
}

/**
 * Move every bullet and rocket; they stop on enemies, cover and the ground, rockets also over the spot they were aimed at. A fast one takes several steps, so that
 * it goes through nothing on its way.
 */
export function updateBullets(world: World, dt: number) {
  const list = world.bullets;
  let written = 0;
  for (let index = 0; index < list.length; index++) {
    const bullet = list[index], count = Math.max(1, Math.ceil((Math.hypot(bullet.vx, bullet.vy) * dt) / STRIDE)), part = dt / count;
    let flies = true;
    for (let stepIndex = 0; stepIndex < count && flies; stepIndex++) {
      flies = fly(world, bullet, part);
      if (bullet.unarmed > 0) bullet.unarmed -= Math.hypot(bullet.vx, bullet.vy, bullet.vz) * part;
    }
    if (flies) list[written++] = bullet;
  }
  list.length = written;
  SHOT.world = SHOT.bullet = null;
}

// What the player shoots with: the mech's main gun (WEAPONS), its rockets and the pilot's rifle.
import { ABILITIES, ENEMIES, MAG_REST, PLAYER } from '../../config/index.js';
import { aimRay, muzzlePoint } from '../aim.js';
import { canHurt, markOn, spawnBullet } from '../combat.js';
import { boostOf, loadOf, paceOf } from '../overcharge.js';
import { feetAt, heightAt } from '../terrain.js';

const SEEKER = ABILITIES.seeker;

/** A full magazine: the mech arrives with one. */
export function fillMagazine(world, p) {
  p.rounds = world.weapon.mag ?? 0;
  p.reload = 0;
}

/** One step of the main gun's magazine: a spent one loads for its time, one with rounds left fills up while the trigger rests. */
export function feedMagazine(world, p, dt) {
  const { id, mag, reload, rate } = world.weapon, fed = dt * world.cannonRateMult * loadOf(p);
  if (!mag) return;
  if (p.reload > 0) {
    p.reload -= fed;
    if (p.reload > 0) return;
    fillMagazine(world, p);
    world.events.emit('reloaded', { x: p.x, y: p.y, gun: id });
  } else if (p.rounds < mag && p.fireT > 1 / rate + MAG_REST) p.rounds = Math.min(mag, p.rounds + (mag / reload) * fed);
}

/** Is there a round to fire? The gatling and the pilot's rifle always have one. */
export const loaded = (p) => p.mode !== 'mech' || !(p.reload > 0);

/** The next shot of held fire: the mech's barrels take turns. The last of a magazine sets off the reload. */
export function fire(world, p, k, input) {
  const mech = p.mode === 'mech', gun = mech ? world.weapon : k.gun;
  p.fireCd += 1 / (gun.rate * (mech ? world.cannonRateMult : 1) * (mech && gun.mag ? 1 : paceOf(p)));
  p.side = -p.side;
  const side = mech ? p.side : 0;
  fireGun(world, p, gun, input, side);
  p.fireT = 0;
  world.events.emit('shot', { x: p.x, y: p.y, mode: p.mode, side, gun: mech ? gun.id : 'pilot' });
  if (!mech || !gun.mag || --p.rounds >= 1) return;
  p.rounds = 0;
  p.reload = gun.reload;
  world.events.emit('reload', { x: p.x, y: p.y, gun: gun.id });
}

/**
 * One shot from the main gun (side: 1 right barrel, -1 left) or the pilot's rifle (side 0): from the muzzle toward what the
 * crosshair meets, with spread, as 3D bullets (z absolute, vz) that stop on enemies, cover or the ground.
 */
function fireGun(world, p, gun, input, side) {
  const yaw = p.aim, hit = aimRay(world, p, yaw, input.pitch ?? 0, gun.range); // p.aim follows the crosshair (input.ax, ay)
  const m = muzzlePoint(world, p, yaw, side);
  const dx = hit.x - m.x, dy = hit.y - m.y, dz = hit.z - m.z, len = Math.hypot(dx, dy, dz) || 1;
  const boost = (p.mode === 'mech' ? world.cannonMult : 1) * boostOf(p);
  const stray = () => (world.rng.next() - 0.5) * 2 * gun.spread;
  const shot = { x: m.x, y: m.y, z: m.z, side, goal: Math.hypot(dx, dy) || 1 };
  for (let i = gun.pellets ?? 1; i > 0; i--) {
    const sx = dx / len + stray(), sy = dy / len + stray(), sz = dz / len + stray() * 0.5;
    const k = gun.speed / (Math.hypot(sx, sy, sz) || 1);
    spawnBullet(world, {
      x: m.x, y: m.y, z: m.z, vx: sx * k, vy: sy * k, vz: sz * k, gun: gun.id, life: gun.range / gun.speed, fades: gun.fades,
      damage: gun.damage * boost, ap: gun.ap, radius: gun.radius, knock: gun.knock, pierce: gun.pierce, through: gun.through,
      splash: gun.splash, blast: gun.blast && gun.blast * boost, source: gun.source, shot,
    });
  }
}

/** A salvo begins: its rockets leave one after another, those that seek after the machines around the spot the crosshair meets now. */
export function queueSalvo(world, p, k, input) {
  p.rocketCd = world.rocketCooldown;
  p.rocketQueue = world.rocketCount;
  p.rocketTimer = 0;
  const seeks = world.abilities.has('seeker'), spot = seeks && aimRay(world, p, p.aim, input.pitch ?? 0, k.rockets.range);
  p.rocketPrey = seeks ? findPrey(world, spot.x, spot.y) : [];
  world.events.emit('rocketSalvo', { x: p.x, y: p.y, count: world.rocketCount });
}

/** The thick-shelled machines around the aimed spot that a rocket can break, the best worth one first; `each` rockets go at one of them. */
function findPrey(world, x, y) {
  const found = [];
  world.forEnemiesNear(x, y, SEEKER.reach, (e) => {
    const { armor } = ENEMIES[e.type], d = Math.hypot(e.x - x, e.y - y);
    if (!e.dead && armor >= SEEKER.least && d < SEEKER.reach && canHurt(PLAYER.mech.rockets.ap, e, true)) found.push({ e, worth: armor * SEEKER.armor - d });
  });
  return found.sort((a, b) => b.worth - a.worth).flatMap(({ e }) => Array(SEEKER.each).fill(e)).slice(0, world.rocketCount);
}

/** Does nothing stand in the way of a rocket until it is `near` its goal (dx, dy, dz) from the tubes? */
function clearWay(world, p, dx, dy, dz, near) {
  const flat = Math.hypot(dx, dy), far = Math.hypot(flat, dz);
  return aimRay(world, p, Math.atan2(dy, dx), Math.atan2(dz, flat), far).d > far - near;
}

/** The point `far` along the way the player looks, from the height z. */
const ahead = (p, pitch, far, z) => ({ x: p.x + Math.cos(p.aim) * Math.cos(pitch) * far, y: p.y + Math.sin(p.aim) * Math.cos(pitch) * far, z: z + Math.sin(pitch) * far });

/**
 * The next rocket of the salvo leaves, in 3D like the main gun's rounds: at a machine of its own if it seeks one, or somewhere
 * around what the crosshair meets as it leaves. With nothing there, or with something right at the eyes, it flies on the way the player looks.
 */
export function launchSalvo(world, p, dt, input) {
  p.rocketTimer -= dt;
  if (p.rocketTimer > 0) return;
  const r = PLAYER.mech.rockets, map = world.map, x = p.x, y = p.y, z = heightAt(map, x, y) + p.z + r.height;
  p.rocketTimer = r.interval;
  p.rocketQueue--;
  const prey = p.rocketPrey[p.rocketQueue]; // the others fall around the aimed spot
  let tx, ty, tz, open = false;
  if (prey) {
    const mark = markOn(prey, 'bulk');
    tx = prey.x + mark.x;
    ty = prey.y + mark.y;
    tz = feetAt(map, prey.x, prey.y, ENEMIES[prey.type].height) + mark.up;
  } else {
    const spot = aimRay(world, p, p.aim, input.pitch ?? 0, r.range), stray = () => (world.rng.next() - 0.5) * r.scatter;
    open = spot.d >= r.range || spot.d < r.close;
    if (spot.d < r.close) Object.assign(spot, ahead(p, input.pitch ?? 0, r.range, z));
    ({ x: tx, y: ty, z: tz } = spot);
    const sx = tx + stray(), sy = ty + stray(), sz = open ? tz : tz + heightAt(map, sx, sy) - heightAt(map, tx, ty); // as far above the ground
    // one whose own way ends early, at a house beside the crosshair, goes for the spot itself
    if (open || clearWay(world, p, sx - x, sy - y, sz - z, r.splash)) (tx = sx), (ty = sy), (tz = sz);
  }
  const dx = tx - x, dy = ty - y, dz = tz - z, len = Math.hypot(dx, dy, dz) || 1, v = r.speed / len;
  spawnBullet(world, {
    x, y, z, vx: dx * v, vy: dy * v, vz: dz * v, damage: r.damage * boostOf(p), ap: r.ap, apBlast: r.apBlast, radius: r.radius, life: (len / r.speed) * 1.15, knock: r.knock,
    splash: r.splash, rocket: true, shoulder: true, tx: open ? undefined : tx, ty: open ? undefined : ty, prey,
  });
}

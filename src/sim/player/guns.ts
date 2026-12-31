import type { Weapon, Input, Player, Enemy, World } from '../types.ts';
// What the player shoots with: the mech's main gun (WEAPONS), its rockets and the pilot's rifle.
import { ABILITIES, ENEMIES, MAG_REST, PLAYER } from '../../config/index.ts';
import { aimRay, muzzlePoint } from '../aim.ts';
import { canHurt, markOn, spawnBullet } from '../combat.ts';
import { boostOf, loadOf, paceOf } from '../overcharge.ts';
import { feetAt, heightAt } from '../terrain.ts';

const SEEKER = ABILITIES.seeker;

/** A full magazine: the mech arrives with one. */
export function fillMagazine(world: World, player: Player) {
  player.rounds = world.weapon.mag ?? 0;
  player.reload = 0;
}

/** One step of the main gun's magazine: a spent one loads for its time, one with rounds left fills up while the trigger rests. */
export function feedMagazine(world: World, player: Player, dt: number) {
  const { id, mag, reload, rate } = world.weapon, fed = dt * world.cannonRateMult * loadOf(player);
  if (!mag) return;
  if (player.reload > 0) {
    player.reload -= fed;
    if (player.reload > 0) return;
    fillMagazine(world, player);
    world.events.emit('reloaded', { x: player.x, y: player.y, gun: id });
  } else if (player.rounds < mag && player.fireT > 1 / rate + MAG_REST) player.rounds = Math.min(mag, player.rounds + (mag / reload!) * fed);
}

/** Is there a round to fire? The gatling and the pilot's rifle always have one. */
const loaded = (player: Player) => player.mode !== 'mech' || !(player.reload > 0);

/** The next shot of held fire: the mech's barrels take turns. The last of a magazine sets off the reload. */
function fire(world: World, player: Player, input: Input) {
  const mech = player.mode === 'mech', gun: PlayerGun = mech ? world.weapon : PLAYER.pilot.gun;
  player.fireCd += 1 / (gun.rate * (mech ? world.cannonRateMult : 1) * (mech && gun.mag ? 1 : paceOf(player)));
  player.side = -player.side;
  const side = mech ? player.side : 0;
  fireGun(world, player, gun, input, side);
  player.fireT = 0;
  world.events.emit('shot', { x: player.x, y: player.y, mode: player.mode, side, gun: mech ? world.weapon.id : 'pilot' });
  if (!mech || !gun.mag || --player.rounds >= 1) return;
  player.rounds = 0;
  player.reload = gun.reload!;
  world.events.emit('reload', { x: player.x, y: player.y, gun: world.weapon.id });
}

/**
 * One shot from the main gun (side: 1 right barrel, -1 left) or the pilot's rifle (side 0): from the muzzle toward what the
 * crosshair meets, with spread, as 3D bullets (z absolute, vz) that stop on enemies, cover or the ground.
 */
type PlayerGun = typeof PLAYER.pilot.gun & Partial<Weapon>;
function fireGun(world: World, player: Player, gun: PlayerGun, input: Input, side: number) {
  const yaw = player.aim, hit = aimRay(world, player, yaw, input.pitch ?? 0, gun.range); // p.aim follows the crosshair (input.ax, ay)
  const muzzle = muzzlePoint(world, player, yaw, side);
  const dx = hit.x - muzzle.x, dy = hit.y - muzzle.y, dz = hit.z - muzzle.z, len = Math.hypot(dx, dy, dz) || 1;
  const boost = (player.mode === 'mech' ? world.cannonMult : 1) * boostOf(player);
  const stray = () => (world.rng.next() - 0.5) * 2 * gun.spread;
  const shot = { x: muzzle.x, y: muzzle.y, z: muzzle.z, side, goal: Math.hypot(dx, dy) || 1 };
  for (let index = gun.pellets ?? 1; index > 0; index--) {
    const sx = dx / len + stray(), sy = dy / len + stray(), sz = dz / len + stray() * 0.5;
    const speedScale = gun.speed / (Math.hypot(sx, sy, sz) || 1);
    spawnBullet(world, {
      x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: sx * speedScale, vy: sy * speedScale, vz: sz * speedScale, gun: gun.id, life: gun.range / gun.speed, fades: gun.fades,
      damage: gun.damage * boost, ap: gun.ap, radius: gun.radius, knock: gun.knock, pierce: gun.pierce, through: gun.through,
      splash: gun.splash, blast: gun.blast && gun.blast * boost, apBlast: gun.apBlast, source: gun.source, shot,
    });
  }
}

/** A salvo begins: its rockets leave one after another, those that seek after the machines around the spot the crosshair meets now. */
function queueSalvo(world: World, player: Player, input: Input) {
  player.rocketCd = world.rocketCooldown;
  player.rocketQueue = world.rocketCount;
  player.rocketTimer = 0;
  const seeks = world.abilities.has('seeker'), spot = seeks && aimRay(world, player, player.aim, input.pitch ?? 0, PLAYER.mech.rockets.range);
  player.rocketPrey = spot ? findPrey(world, spot.x, spot.y) : [];
  world.events.emit('rocketSalvo', { x: player.x, y: player.y, count: world.rocketCount });
}

/** The thick-shelled machines around the aimed spot that a rocket can break, the best worth one first; `each` rockets go at one of them. */
function findPrey(world: World, worldX: number, worldY: number) {
  const found: { e: Enemy; worth: number }[] = [];
  world.forEnemiesNear(worldX, worldY, SEEKER.reach, (enemy) => {
    const { armor } = ENEMIES[enemy.type], distance = Math.hypot(enemy.x - worldX, enemy.y - worldY);
    if (!enemy.dead && armor >= SEEKER.least && distance < SEEKER.reach && canHurt(PLAYER.mech.rockets.ap, enemy, true)) found.push({ e: enemy, worth: armor * SEEKER.armor - distance });
  });
  return found.sort((first, second) => second.worth - first.worth).flatMap(({ e: enemy }) => Array(SEEKER.each).fill(enemy)).slice(0, world.rocketCount);
}

/** Does nothing stand in the way of a rocket until it is `near` its goal (dx, dy, dz) from the tubes? */
function clearWay(world: World, player: Player, dx: number, dy: number, dz: number, near: number) {
  const flat = Math.hypot(dx, dy), far = Math.hypot(flat, dz);
  return aimRay(world, player, Math.atan2(dy, dx), Math.atan2(dz, flat), far).d > far - near;
}

/** The point `far` along the way the player looks, from the height z. */
const ahead = (player: Player, pitch: number, far: number, height: number) => ({
  x: player.x + Math.cos(player.aim) * Math.cos(pitch) * far,
  y: player.y + Math.sin(player.aim) * Math.cos(pitch) * far, z: height + Math.sin(pitch) * far
});

/**
 * The next rocket of the salvo leaves, in 3D like the main gun's rounds: at a machine of its own if it seeks one, or somewhere
 * around what the crosshair meets as it leaves. With nothing there, or with something right at the eyes, it flies on the way the player looks.
 */
export function launchSalvo(world: World, player: Player, dt: number, input: Input) {
  player.rocketTimer -= dt;
  if (player.rocketTimer > 0) return;
  const rockets = PLAYER.mech.rockets, map = world.map, worldX = player.x, worldY = player.y, height = heightAt(map, worldX, worldY) + player.z + rockets.height;
  player.rocketTimer = rockets.interval;
  player.rocketQueue--;
  const prey = player.rocketPrey[player.rocketQueue]; // the others fall around the aimed spot
  let tx, ty, tz, open = false;
  if (prey) {
    const mark = markOn(prey, 'bulk');
    tx = prey.x + mark.x;
    ty = prey.y + mark.y;
    tz = feetAt(map, prey.x, prey.y, ENEMIES[prey.type].height) + mark.up;
  } else {
    const spot = aimRay(world, player, player.aim, input.pitch ?? 0, rockets.range), stray = () => (world.rng.next() - 0.5) * rockets.scatter;
    open = spot.d >= rockets.range || spot.d < rockets.close;
    if (spot.d < rockets.close) Object.assign(spot, ahead(player, input.pitch ?? 0, rockets.range, height));
    ({ x: tx, y: ty, z: tz } = spot);
    const sx = tx + stray(), sy = ty + stray(), sz = open ? tz : tz + heightAt(map, sx, sy) - heightAt(map, tx, ty); // as far above the ground
    // one whose own way ends early, at a house beside the crosshair, goes for the spot itself
    if (open || clearWay(world, player, sx - worldX, sy - worldY, sz - height, rockets.splash)) (tx = sx), (ty = sy), (tz = sz);
  }
  const dx = tx - worldX, dy = ty - worldY, dz = tz - height, len = Math.hypot(dx, dy, dz) || 1, speedScale = rockets.speed / len;
  spawnBullet(world, {
    x: worldX, y: worldY, z: height, vx: dx * speedScale, vy: dy * speedScale, vz: dz * speedScale, damage: rockets.damage * boostOf(player), ap: rockets.ap, apBlast: rockets.apBlast, radius: rockets.radius, life: (len / rockets.speed) * 1.15, knock: rockets.knock,
    splash: rockets.splash, rocket: true, shoulder: true, tx: open ? undefined : tx, ty: open ? undefined : ty, prey,
  });
}

// The two triggers of the player, main gun and rockets. A held one fires as often as its weapon can. A click counts for a moment (PLAYER.click), so that one that comes just before
// the weapon is ready, or before the feet are down, is not lost; it is good for one shot or salvo.
/** The left button belongs to a beacon in the hand, and for a moment to the click that threw it (`call.spentT`). */
const isTrigger = ({ call }: World) => !call.ready && call.spentT <= 0;

/** Takes note of this step's clicks, also while nothing can be fired. */
export function rememberClicks(world: World, player: Player, input: Input, dt: number) {
  player.gunAsk = input.firePressed && isTrigger(world) ? PLAYER.click : Math.max(0, player.gunAsk - dt);
  player.rocketAsk = input.altPressed ? PLAYER.click : Math.max(0, player.rocketAsk - dt);
}

export function pullTriggers(world: World, player: Player, input: Input) {
  if (isTrigger(world) && (input.fire || player.gunAsk > 0) && player.fireCd <= 0 && loaded(player)) {
    player.gunAsk = 0;
    fire(world, player, input);
  }
  if (!world.call.ready && (input.alt || player.rocketAsk > 0) && player.mode === 'mech' && player.rocketCd <= 0) {
    player.rocketAsk = 0;
    queueSalvo(world, player, input);
  }
}

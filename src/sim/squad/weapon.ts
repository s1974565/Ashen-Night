// Ally weapons: a beat to react on first sight, aimed bursts from a magazine, reload pauses (called out on the radio),
// shots that lead their target and fly in 3D from the muzzle to its body, so they clear low cover and draw at the right height.
import { ALLIES, ALLY_AI, ENEMIES } from '../../config/index.ts';
import { angleDiff, clamp } from '../../core/math.ts';
import { markOn, spawnBullet, spotFrom } from '../combat.ts';
import { loadOf, paceOf } from '../overcharge.ts';
import { feetAt, gateEntry } from '../terrain.ts';
import { callout } from './callouts.ts';
import { nearestTo } from './perceive.ts';
import type { AllyDef, GunTarget, Ally, World } from '../types.ts';

/** Start a reload unless one runs or the magazine is full; `announce` lets the ally call it on the radio. */
export function startReload(world: World, ally: Ally, def: AllyDef, announce: boolean) {
  const ai = ally.ai;
  if (ai.reloadT > 0 || ai.mag >= def.mag) return;
  ai.reloadT = ai.rng.range(def.reload[0], def.reload[1]);
  ai.burstLeft = 0;
  world.events.emit('allyReload', { x: ally.x, y: ally.y, ally: ally.id, allyType: ally.type });
  if (announce) callout(world, ally, 'reloading');
}

/** What the machine aims at on its target: the weak point in some of the bursts (ai.weak), the body in the others, its upper part where the rest is hidden (ai.high); no lower than its shells fly (`skims`). */
function markOf({ x: pointX, y: pointY, ai, type }: Ally, target: GunTarget) {
  const mark = markOn(target, ai.high ? 'high' : spotFrom(target, pointX, pointY, ai.weak), pointX, pointY);
  mark.up = Math.max(mark.up, ALLIES[type].skims ?? 0);
  return mark;
}

/** Work out where to aim (ai.aimX, aimY, aimD and how far up, a.pitch): where the target will be when the shot gets there. */
export function leadTarget(world: World, ally: Ally, def: AllyDef, target: GunTarget) {
  const ai = ally.ai, { x: pointX, y: pointY, up, rim } = markOf(ally, target);
  const flight = Math.hypot(target.x - ally.x, target.y - ally.y) / def.bulletSpeed;
  ai.aimX = target.x + pointX + target.vx * flight;
  ai.aimY = target.y + pointY + target.vy * flight;
  ai.aimD = Math.hypot(ai.aimX - ally.x, ai.aimY - ally.y);
  const rise = feetAt(world.map, ai.aimX, ai.aimY, ENEMIES[target.type].height) + up - feetAt(world.map, ally.x, ally.y, def.height) - def.muzzleZ;
  ally.pitch = clamp(Math.atan2(rise, Math.max(ai.aimD - rim, 1)), ...ALLY_AI.tilt);
}

/** Advance the weapon one step (after leadTarget); `moving`: firing on the move (wider spread). */
export function updateWeapon(world: World, ally: Ally, def: AllyDef, dt: number, moving: boolean) {
  const ai = ally.ai;
  ally.fireT += dt;
  ai.cd = Math.max(ai.cd - dt, -dt); // what is left over counts toward the next shot, so the rate comes out right
  ai.burstCd -= dt;
  ai.react -= dt;
  if (ai.reloadT > 0) {
    ai.reloadT -= dt * loadOf(ally);
    if (ai.reloadT <= 0) ai.mag = def.mag;
    return;
  }
  const target = ai.target;
  if (!target || target.dead || ai.react > 0 || ai.cd > 0) return;
  const reach = def.range + (def.hunts || ENEMIES[target.type].strides ? ENEMIES[target.type].radius : 0); // a hunter's, and that to a giant: to its body
  if (ai.aimD > reach || Math.abs(angleDiff(ally.aim, Math.atan2(ai.aimY - ally.y, ai.aimX - ally.x))) > ALLY_AI.aimTol) return;
  if (ai.burstLeft <= 0) {
    if (ai.burstCd > 0) return;
    ai.burstLeft = ai.rng.int(def.burst[0], def.burst[1]);
    ai.weak = ai.rng.chance(ALLY_AI.weakAim);
  }
  if (!shoot(world, ally, def, target, moving)) return;
  ai.mag--;
  ai.burstLeft--;
  ai.cd += ai.rng.range(1 - ALLY_AI.rateJitter, 1 + ALLY_AI.rateJitter) / def.rate;
  if (ai.mag <= 0) startReload(world, ally, def, true);
  else if (ai.burstLeft <= 0) ai.burstCd = ai.rng.range(def.burstGap[0], def.burstGap[1]);
}

function shoot(world: World, ally: Ally, def: AllyDef, target: GunTarget, moving: boolean) {
  const map = world.map, ai = ally.ai, distance = Math.max(ai.aimD - ally.radius, 1);
  const angle = ally.aim + (ai.rng.next() - 0.5) * def.spread * (moving ? ALLY_AI.moveSpread : 1);
  const cx = Math.cos(angle), cy = Math.sin(angle);
  const mx = ally.x + cx * ally.radius, my = ally.y + cy * ally.radius;
  const { up, rim } = markOf(ally, target), base = feetAt(map, ally.x, ally.y, def.height) + def.muzzleZ;
  const zone = base + Math.tan(ally.pitch!) * ally.radius, tz = feetAt(map, ai.aimX, ai.aimY, ENEMIES[target.type].height) + up;
  const rise = def.rocket ? distance : Math.max(distance - rim, 1); // a round is at that height where it meets the body
  // The machine may have moved since it chose a target. Include the barrel up to the muzzle.
  if (map.decks && gateEntry(map.decks, ally.x, ally.y, base, mx + cx * rise, my + cy * rise, tz) <= 1) return false;
  ally.fireT = 0;
  const shot = {
    x: mx, y: my, z: zone, vz: ((tz - zone) * def.bulletSpeed) / rise, vx: cx * def.bulletSpeed, vy: cy * def.bulletSpeed, damage: ally.damage, owner: 'ally' as const,
    ap: def.ap, radius: def.wide ?? ALLY_AI.bulletRadius, through: def.through, skims: def.skims, dives: def.skims && ENEMIES[target.type].strides ? { z: tz, t: rise / def.bulletSpeed } : undefined, life: (def.carries ? ai.aimD + def.carries : Math.max(def.range, ai.aimD)) / def.bulletSpeed, knock: def.knock, pierce: def.pierce, splash: def.splash, blast: def.blast, gun: def.blast ? 'cannon' : undefined,
  };
  if (def.rocket) {
    Object.assign(shot, {
      radius: ALLY_AI.rocketRadius, life: distance / def.bulletSpeed, rocket: true, splash: def.splash, tx: mx + cx * distance, ty: my + cy * distance,
    });
  }
  spawnBullet(world, shot);
  world.events.emit('allyShot', { x: mx, y: my, z: zone, ally: ally.id, allyType: ally.type, aim: angle, pitch: ally.pitch });
  return true;
}

/** The guns that aim for themselves (def.second): the nearest enemy all around, whatever the main one is at. */
export function updateSecond(world: World, ally: Ally, def: AllyDef, dt: number) {
  const gun = def.second!, { ai } = ally, secondary = (ai.second ??= { target: null, lookT: 0, cd: 0 });
  secondary.cd = Math.max(secondary.cd - dt, -dt);
  if ((secondary.lookT -= dt) <= 0 || secondary.target?.dead) {
    secondary.lookT = gun.look;
    secondary.target = nearestTo(world, ally, gun);
  }
  const target = secondary.target;
  if (!target || secondary.cd > 0) return;
  const flight = Math.hypot(target.x - ally.x, target.y - ally.y) / gun.bulletSpeed, mark = markOn(target, 'soft', ally.x, ally.y), tx = target.x + mark.x + target.vx * flight, ty = target.y + mark.y + target.vy * flight;
  const angle = Math.atan2(ty - ally.y, tx - ally.x) + (ai.rng.next() - 0.5) * gun.spread, cx = Math.cos(angle), cy = Math.sin(angle);
  const zone = feetAt(world.map, ally.x, ally.y, def.height) + gun.muzzleZ, tz = feetAt(world.map, tx, ty, ENEMIES[target.type].height) + mark.up, distance = Math.max(Math.hypot(tx - ally.x, ty - ally.y), 1);
  if (world.map.decks && gateEntry(world.map.decks, ally.x, ally.y, zone, ally.x + cx * distance, ally.y + cy * distance, tz) <= 1) return;
  secondary.cd += 1 / (gun.rate * paceOf(ally));
  spawnBullet(world, { x: ally.x, y: ally.y, z: zone, vz: ((tz - zone) * gun.bulletSpeed) / distance, vx: cx * gun.bulletSpeed, vy: cy * gun.bulletSpeed, damage: gun.damage, owner: 'ally',
    ap: gun.ap, radius: ALLY_AI.bulletRadius, life: gun.range / gun.bulletSpeed, knock: gun.knock, pierce: gun.pierce });
  world.events.emit('allyShot', { x: ally.x, y: ally.y, z: zone, ally: ally.id, allyType: ally.type, aim: angle, second: true });
}

// Ally weapons: a beat to react on first sight, aimed bursts from a magazine, reload pauses (called out on the radio),
// shots that lead their target and fly in 3D from the muzzle to its body, so they clear low cover and draw at the right height.
import { ALLY_AI, ENEMIES } from '../../config/index.js';
import { angleDiff, clamp } from '../../core/math.js';
import { aimSpot, reachAt, spawnBullet } from '../combat.js';
import { heightAt } from '../terrain.js';
import { callout } from './callouts.js';
import { nearestTo, targetZ } from './perceive.js';

/** Start a reload unless one runs or the magazine is full; `announce` lets the ally call it on the radio. */
export function startReload(world, a, def, announce) {
  const ai = a.ai;
  if (ai.reloadT > 0 || ai.mag >= def.mag) return;
  ai.reloadT = ai.rng.range(def.reload[0], def.reload[1]);
  ai.burstLeft = 0;
  world.events.emit('allyReload', { x: a.x, y: a.y, ally: a.id, allyType: a.type });
  if (announce) callout(world, a, 'reloading');
}

/** What the machine aims at on its target, a share of its height: the weak point in some of the bursts (ai.weak), the body in the others. */
const markOf = ({ x, y, ai }) => aimSpot(ai.target, x, y, ai.weak);
/** How high that is above the ground. */
const markZ = (t, at) => (t.z || 0) + ENEMIES[t.type].height * at;

/** Work out where to aim (ai.aimX, aimY, aimD and how far up, a.pitch): where the target will be when the shot gets there. */
export function leadTarget(world, a, def) {
  const ai = a.ai, t = ai.target;
  const flight = Math.hypot(t.x - a.x, t.y - a.y) / def.bulletSpeed;
  ai.aimX = t.x + t.vx * flight;
  ai.aimY = t.y + t.vy * flight;
  ai.aimD = Math.hypot(ai.aimX - a.x, ai.aimY - a.y);
  const at = markOf(a), rise = heightAt(world.map, ai.aimX, ai.aimY) + markZ(t, at) - heightAt(world.map, a.x, a.y) - def.muzzleZ;
  a.pitch = clamp(Math.atan2(rise, Math.max(ai.aimD - reachAt(t.type, at), 1)), ...ALLY_AI.tilt);
}

/** Advance the weapon one step (after leadTarget); `moving`: firing on the move (wider spread). */
export function updateWeapon(world, a, def, dt, moving) {
  const ai = a.ai;
  a.fireT += dt;
  ai.cd = Math.max(ai.cd - dt, -dt); // what is left over counts toward the next shot, so the rate comes out right
  ai.burstCd -= dt;
  ai.react -= dt;
  if (ai.reloadT > 0) {
    ai.reloadT -= dt;
    if (ai.reloadT <= 0) ai.mag = def.mag;
    return;
  }
  const t = ai.target;
  if (!t || t.dead || ai.react > 0 || ai.cd > 0) return;
  const reach = def.range + (def.hunts ? ENEMIES[t.type].radius : 0); // a hunter's: that of the body
  if (ai.aimD > reach || Math.abs(angleDiff(a.aim, Math.atan2(ai.aimY - a.y, ai.aimX - a.x))) > ALLY_AI.aimTol) return;
  if (ai.burstLeft <= 0) {
    if (ai.burstCd > 0) return;
    ai.burstLeft = ai.rng.int(def.burst[0], def.burst[1]);
    ai.weak = ai.rng.chance(ALLY_AI.weakAim);
  }
  shoot(world, a, def, t, moving);
  ai.mag--;
  ai.burstLeft--;
  ai.cd += ai.rng.range(1 - ALLY_AI.rateJitter, 1 + ALLY_AI.rateJitter) / def.rate;
  if (ai.mag <= 0) startReload(world, a, def, true);
  else if (ai.burstLeft <= 0) ai.burstCd = ai.rng.range(def.burstGap[0], def.burstGap[1]);
}

function shoot(world, a, def, t, moving) {
  const map = world.map, ai = a.ai, d = Math.max(ai.aimD - a.radius, 1);
  const ang = a.aim + (ai.rng.next() - 0.5) * def.spread * (moving ? ALLY_AI.moveSpread : 1);
  const cx = Math.cos(ang), cy = Math.sin(ang);
  const mx = a.x + cx * a.radius, my = a.y + cy * a.radius;
  const at = markOf(a), z = heightAt(map, a.x, a.y) + def.muzzleZ + Math.tan(a.pitch) * a.radius, tz = heightAt(map, ai.aimX, ai.aimY) + markZ(t, at);
  const rise = def.rocket ? d : Math.max(d - reachAt(t.type, at), 1); // a round is at that height where it meets the body
  a.fireT = 0;
  const shot = {
    x: mx, y: my, z, vz: ((tz - z) * def.bulletSpeed) / rise, vx: cx * def.bulletSpeed, vy: cy * def.bulletSpeed, damage: a.damage, owner: 'ally',
    ap: def.ap, radius: ALLY_AI.bulletRadius, life: Math.max(def.range, ai.aimD) / def.bulletSpeed, knock: def.knock, pierce: def.pierce, splash: def.splash, blast: def.blast, gun: def.blast && 'cannon',
  };
  if (def.rocket) {
    Object.assign(shot, {
      radius: ALLY_AI.rocketRadius, life: d / def.bulletSpeed, rocket: true, splash: def.splash, tx: mx + cx * d, ty: my + cy * d,
    });
  }
  spawnBullet(world, shot);
  world.events.emit('allyShot', { x: mx, y: my, z, ally: a.id, allyType: a.type, aim: ang, pitch: a.pitch });
}

/** The guns that aim for themselves (def.second): the nearest enemy all around, whatever the main one is at. */
export function updateSecond(world, a, def, dt) {
  const { second: gun } = def, { ai } = a, s = (ai.second ??= { target: null, lookT: 0, cd: 0 });
  s.cd = Math.max(s.cd - dt, -dt);
  if ((s.lookT -= dt) <= 0 || s.target?.dead) {
    s.lookT = gun.look;
    s.target = nearestTo(world, a, gun);
  }
  const t = s.target;
  if (!t || s.cd > 0) return;
  s.cd += 1 / gun.rate;
  const flight = Math.hypot(t.x - a.x, t.y - a.y) / gun.bulletSpeed, tx = t.x + t.vx * flight, ty = t.y + t.vy * flight;
  const ang = Math.atan2(ty - a.y, tx - a.x) + (ai.rng.next() - 0.5) * gun.spread, cx = Math.cos(ang), cy = Math.sin(ang);
  const z = heightAt(world.map, a.x, a.y) + gun.muzzleZ, tz = heightAt(world.map, tx, ty) + targetZ(t), d = Math.max(Math.hypot(tx - a.x, ty - a.y), 1);
  spawnBullet(world, { x: a.x, y: a.y, z, vz: ((tz - z) * gun.bulletSpeed) / d, vx: cx * gun.bulletSpeed, vy: cy * gun.bulletSpeed, damage: gun.damage, owner: 'ally',
    ap: gun.ap, radius: ALLY_AI.bulletRadius, life: gun.range / gun.bulletSpeed, knock: gun.knock, pierce: gun.pierce });
  world.events.emit('allyShot', { x: a.x, y: a.y, z, ally: a.id, allyType: a.type, aim: ang, second: true });
}

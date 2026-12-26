// Ally weapons: a beat to react on first sight, aimed bursts from a magazine, reload pauses (called out on the radio),
// shots that lead their target and fly in 3D from the muzzle to its body, so they clear low cover and draw at the right height.
import { ALLY_AI, ENEMIES } from '../../config/index.js';
import { angleDiff } from '../../core/math.js';
import { spawnBullet } from '../combat.js';
import { heightAt } from '../terrain.js';
import { callout } from './callouts.js';
import { targetZ } from './perceive.js';

/** Start a reload unless one runs or the magazine is full; `announce` lets the ally call it on the radio. */
export function startReload(world, a, def, announce) {
  const ai = a.ai;
  if (ai.reloadT > 0 || ai.mag >= def.mag) return;
  ai.reloadT = ai.rng.range(def.reload[0], def.reload[1]);
  ai.burstLeft = 0;
  world.events.emit('allyReload', { x: a.x, y: a.y, ally: a.id, allyType: a.type });
  if (announce) callout(world, a, 'reloading');
}

/** Work out where to aim (ai.aimX, aimY, aimD): where the target will be when the shot gets there. */
export function leadTarget(a, def) {
  const ai = a.ai, t = ai.target;
  const flight = Math.hypot(t.x - a.x, t.y - a.y) / def.bulletSpeed;
  ai.aimX = t.x + t.vx * flight;
  ai.aimY = t.y + t.vy * flight;
  ai.aimD = Math.hypot(ai.aimX - a.x, ai.aimY - a.y);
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
  if (ai.aimD > def.range || Math.abs(angleDiff(a.aim, Math.atan2(ai.aimY - a.y, ai.aimX - a.x))) > ALLY_AI.aimTol) return;
  if (ai.burstLeft <= 0) {
    if (ai.burstCd > 0) return;
    ai.burstLeft = ai.rng.int(def.burst[0], def.burst[1]);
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
  const z = heightAt(map, mx, my) + def.muzzleZ, tz = heightAt(map, ai.aimX, ai.aimY) + targetZ(t);
  const rise = def.rocket ? d : Math.max(d - ENEMIES[t.type].radius, 1); // a round is at that height where it meets the body
  a.fireT = 0;
  const shot = {
    x: mx, y: my, z, vz: ((tz - z) * def.bulletSpeed) / rise, vx: cx * def.bulletSpeed, vy: cy * def.bulletSpeed, damage: def.damage, owner: 'ally',
    ap: def.ap, radius: ALLY_AI.bulletRadius, life: def.range / def.bulletSpeed, knock: def.knock, pierce: def.pierce,
  };
  if (def.rocket) {
    Object.assign(shot, {
      radius: ALLY_AI.rocketRadius, life: d / def.bulletSpeed, rocket: true, splash: def.splash, tx: mx + cx * d, ty: my + cy * d,
    });
  }
  spawnBullet(world, shot);
  world.events.emit('allyShot', { x: mx, y: my, z, ally: a.id, allyType: a.type, aim: ang });
}

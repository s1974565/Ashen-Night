// Ground interplay: footsteps by surface (dust, snow, splashes, mud, sparks on metal decks), shots into the ground by
// surface (dirt spray, sand, snow powder, water, mud, chips and sparks off hard ground), wakes around anything wading,
// blasts throwing up water, and rain bouncing off units and dimpling the water near the camera.
import * as pigment from '../../theme/effects.ts';
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import type { Variant } from '../../config/records.ts';
import { ENEMIES, ALLIES, FX } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';
import { rgb, rand, pick, memo, count, budget, WET, emits } from './util.ts';

const wakeLook = FX.wake;
const FS = FX.footstep;
const RS = FX.rainSplash;
const GL = FX.groundHitLook;
const BO = FX.boost;

/** Ground effects on the shared toolkit: returns {footstep(ev, force), handlers, draw(world, dt)}. */
export function createGround(fx: Toolkit) {
  const { droplet, spark, fireball, dustRing, ripple, ground } = fx;
  const em = fx.em;
  const colors = { water: rgb(wakeLook.color), drop: rgb(RS.color, RS.gain), mud: rgb(FS.mud.color), clank: rgb(FS.spark.color, 2), thrust: rgb(BO.color, BO.gain) };
  const stepStyle = memo((name: string) => ({ ...FX.dust, c: rgb(FX.surfaces[name]?.dust || FX.dust.color) }));
  const snowStyle = memo((name: string) => ({ ...FX.dust, speed: 1.6, life: [1.6, 2.8], c: rgb(FX.surfaces[name]?.dust || pigment.white) }));

  /** Water thrown up at sim (x, z): falling droplets, spray glints and spreading rings (k scales it). */
  function splash(posX: number, posZ: number, gain: number, drops = FS.splash.drops) {
    const splashLook = FS.splash, posY = fx.waterY(posX, posZ);
    for (let index = 0, amount = count(drops * gain * em, 2); index < amount; index++) {
      const angle = Math.random() * TAU, sp = splashLook.speed * rand(0.3, 1) * Math.sqrt(gain);
      droplet(posX, posY + 2, posZ, Math.cos(angle) * sp * 0.5, sp * rand(0.6, 1.2), Math.sin(angle) * sp * 0.5, colors.water, splashLook.size[0] * gain,
        splashLook.size[1] * gain, rand(0.6, 1), 0, 1.5, 0, posY, 0, 420);
      if (index % 2) spark(posX, posY + 2, posZ, Math.cos(angle) * sp * 0.6, sp, Math.sin(angle) * sp * 0.6, colors.drop, 1.2, 0.5, 0.45, 0.2, 700, 0.5, 0.02, posY);
    }
    for (let index = 0; index < splashLook.ripples; index++) {
      ripple(posX, posY + 0.4, posZ, splashLook.rippleSize[0] * gain, splashLook.rippleSize[1] * gain, splashLook.life * rand(0.8, 1.2), colors.water, splashLook.alpha, 0.16, index * 0.18);
    }
  }

  /** A foot coming down, `force` times as hard as a step; on top of something (ev.height) it raises nothing. */
  function footstep(ev: Ev<'footstep' | 'jump' | 'land' | 'dropLand'>, force = 1) {
    if (!Number.isFinite(ev.x + ev.y) || ev.mode === 'dropping' || ('height' in ev && ev.height > 0)) return;
    const name = fx.surface(ev.x, ev.y);
    const def = FX.surfaces[name] || FX.surfaces.ash;
    const gain = (ev.mode === 'pilot' ? FS.pilotScale : 1) * def.amount * force;
    const groundY = ground(ev.x, ev.y);
    switch (def.step) {
      case 'splash': splash(ev.x, ev.y, gain); break;
      case 'snow': dustRing(ev.x, ev.y, groundY, FS.snow[0] * Math.sqrt(gain), count(FS.snow[1] * gain * em, 1), snowStyle(name)); break;
      case 'mud':
        for (let index = 0, amount = count(FS.mud.drops * gain * em, 2); index < amount; index++) {
          const angle = Math.random() * TAU, sp = FS.mud.speed * rand(0.4, 1);
          droplet(ev.x, groundY + 2, ev.y, Math.cos(angle) * sp, sp * rand(0.5, 1), Math.sin(angle) * sp, colors.mud, FS.mud.size[0],
            FS.mud.size[1], rand(0.6, 1.1), 0, 1.2, 0, groundY, 0, 500);
        }
        ripple(ev.x, groundY + 0.4, ev.y, 4, 22 * gain, 0.9, colors.water, 0.25, 0.2);
        break;
      case 'spark':
        fx.sparkBurst(ev.x, groundY + 2, ev.y, count(FS.spark.count * gain * em, 1), FS.spark.speed, colors.clank, 0.35, 0.6, 900, 0.03, groundY + 0.5, 0.1);
        fx.flash(ev.x, groundY + 2, ev.y, FS.spark.clank * gain, colors.clank, 1, 0.05);
        break;
      default:
        dustRing(ev.x, ev.y, groundY, FS.dust[0] * Math.sqrt(gain), count(FS.dust[1] * gain * em, 1), stepStyle(name));
    }
  }

  /** The thrusters of a mech or a pilot who leaps by them, `height` above the ground. */
  function thrust({ x: posX, y: posZ, height, mode }: Ev<'jump'>) {
    const groundY = ground(posX, posZ), posY = groundY + height, angle = fx.world?.player.aim ?? 0, [smoke, size, life] = BO.smoke, gain = BO.power[mode as keyof typeof BO.power], wide = Math.sqrt(gain);
    for (let side = -1; side <= 1; side += 2) {
      const px = posX - Math.sin(angle) * BO.side * side, pz = posZ + Math.cos(angle) * BO.side * side;
      for (let index = 0; index < BO.flames * gain; index++) {
        fireball(px, posY, pz, rand(-18, 18), -pick(BO.speed), rand(-18, 18), colors.thrust, 1, BO.size[0] * wide, BO.size[1] * wide, pick(BO.life), 0, 3, index * 0.02, groundY);
      }
      for (let index = count(BO.sparks * gain * em, 2); index > 0; index--) {
        spark(px, posY, pz, rand(-60, 60), -pick(BO.speed), rand(-60, 60), colors.thrust, 1.5, pick(BO.sparkLife), 0.7, 0.2, 200, 1, 0.04, groundY + 0.5);
      }
      for (let index = 0; index < smoke * gain; index++) {
        droplet(px, posY - 6, pz, rand(-24, 24), rand(-90, -30), rand(-24, 24), stepStyle('ash').c, size * 0.3 * wide, size * wide, life * rand(0.7, 1.3), 4, 2, 0.03, groundY,
          0, null, GL.dustAlpha);
      }
    }
    fx.lights.pulse(posX, posY, posZ, BO.color, BO.light * gain, BO.lightReach * wide, 0.2);
    const near = 1 - height / BO.reach;
    if (near > 0) dustRing(posX, posZ, groundY, BO.dust[0] * wide, count(BO.dust[1] * gain * near * em, 1), stepStyle(fx.surface(posX, posZ)));
  }

  /** How a surface answers a bullet: FX.groundHit style with its dust, spray and clod colours. */
  const hitStyle = memo((name: string) => {
    const impact: Variant<typeof FX.groundHit[keyof typeof FX.groundHit]> = FX.groundHit[FX.surfaces[name]?.hit as keyof typeof FX.groundHit] || FX.groundHit.soil;
    const dust = fx.surfaceDust(name);
    return { G: impact, dust, spray: dust.map((channel) => channel * impact.tint), wet: WET.has(name) };
  });

  const rich = budget(FX.hit.rich.ground);
  /** A round striking the ground at three (x, y, z): the surface decides what flies (FX.groundHit); in a storm of bullets most only raise a puff. */
  function groundHit(posX: number, posY: number, posZ: number) {
    const st = hitStyle(fx.surface(posX, posZ)), impact = st.G;
    const gy = st.wet ? fx.waterY(posX, posZ) : posY;
    if (near(posX, posZ) > FX.hit.rich.range ** 2 || !rich(fx.now)) {
      droplet(posX, gy + 1, posZ, 0, 24, 0, st.dust, 2, 7, 0.7, 10, 1.8, 0, gy, 0, null, GL.dustAlpha);
      return;
    }
    const up = impact.up, side = Math.sqrt(Math.max(0, 1 - up * up));
    if (impact.dust) {
      const [amount, s0, s1, life] = impact.dust;
      for (let index = 0, particles = count(amount * em, 1); index < particles; index++) {
        droplet(posX + rand(-2, 2), gy + 1, posZ + rand(-2, 2), rand(-10, 10), rand(14, 36), rand(-10, 10), st.dust, s0, s1 * rand(0.8, 1.2),
          life * rand(0.7, 1.3), 10, 1.8, rand(0, 0.04), gy, 0, null, GL.dustAlpha);
      }
    }
    if (impact.jets) { // stretched clumps of dirt, sand, snow or water flung up and falling back
      const [amount, speed, size] = impact.jets;
      for (let index = 0, particles = count(amount * em, 1); index < particles; index++) {
        const angle = Math.random() * TAU, height = side * rand(0.3, 1.2), sp = speed * rand(0.55, 1.1);
        droplet(posX, gy + 1, posZ, Math.cos(angle) * height * sp, up * sp, Math.sin(angle) * height * sp, fx.varied(st.spray, rand(0.75, 1.15)),
          size * 0.5, size * rand(1, 1.6), rand(0.5, 0.9), 0, 0.8, rand(0, 0.02), gy, 0, 520, 1, GL.jetStretch);
      }
    }
    if (impact.clods) {
      const [amount, speed, size] = impact.clods;
      for (let index = 0, particles = count(amount * em); index < particles; index++) fx.debris.spawn(posX, gy + 1, posZ, gy, speed, size * rand(0.6, 1.1), fx.varied(st.spray, rand(0.6, 0.9)));
    }
    if (impact.sparks) {
      fx.sparkBurst(posX, gy + 0.5, posZ, count(impact.sparks[0] * em, 1), impact.sparks[1], colors.clank, 0.2, 0.45, 800, 0.025, gy + 0.3, 0.05);
      fx.flash(posX, gy + 1, posZ, FX.hit.flash, colors.clank, 1, FX.hit.flashLife);
    }
    if (impact.drops) {
      const [amount, speed] = impact.drops;
      for (let index = 0, particles = count(amount * em, 1); index < particles; index++) {
        const angle = Math.random() * TAU, sp = speed * rand(0.4, 1);
        spark(posX, gy + 1, posZ, Math.cos(angle) * sp * 0.4, sp * rand(0.8, 1.4), Math.sin(angle) * sp * 0.4, colors.drop, 1.2, rand(0.35, 0.6), 0.4, 0.15, 700, 0.5, 0.02, gy);
      }
      ripple(posX, gy + 0.4, posZ, 1, 16, 0.9, colors.water, FS.splash.alpha, 0.2);
    }
  }

  /** A blast landing in water: a white column falling back, spray and wide rings instead of a dust ring. */
  function waterBlast(ev: Ev<'explosion'>) {
    const radius = ev.radius || 60;
    if (!Number.isFinite(ev.x + ev.y) || ev.lift > radius * wakeLook.blast.near || !WET.has(fx.surface(ev.x, ev.y))) return;
    const blastLook = wakeLook.blast, posX = ev.x, posZ = ev.y, posY = fx.waterY(posX, posZ);
    for (let index = 0, amount = count(blastLook.spray * (radius / 100) * em, 6); index < amount; index++) {
      const angle = Math.random() * TAU, distance = rand(0, 0.3) * radius, up = radius * blastLook.column * rand(0.5, 1.1);
      droplet(posX + Math.cos(angle) * distance, posY + 4, posZ + Math.sin(angle) * distance, Math.cos(angle) * radius * rand(0.2, 0.8), up, Math.sin(angle) * radius * rand(0.2, 0.8),
        colors.water, radius * blastLook.size[0], radius * blastLook.size[1], pick(blastLook.life), 0, 0.9, rand(0, 0.08), posY, 0, 600);
    }
    fx.sparkBurst(posX, posY + 6, posZ, count(blastLook.spray * em, 6), radius * 4, colors.drop, 1.1, 0.7, 800, 0.03, posY, 0.6);
    const { n: total, reach, life, alpha, band } = blastLook.ripples;
    for (let index = 0; index < total; index++) ripple(
      posX, posY + 0.4, posZ, radius * 0.2, radius * (reach[0] + index * reach[1]), life + index * 0.4,
      colors.water, alpha, band, index * 0.2
    );
  }

  /** Rings behind anything wading (and a slow ring while it stands), foam when it pushes through fast. */
  function wake(posX: number, posZ: number, vx: number, vz: number, radius: number, dt: number, budget: number) {
    if (budget <= 0) return 0;
    const sp = Math.hypot(vx, vz);
    if (Math.random() >= (sp * dt) / wakeLook.spacing + wakeLook.idlePerSec * dt) return 0;
    const posY = fx.waterY(posX, posZ);
    ripple(
      posX, posY + 0.4, posZ, radius * wakeLook.size[0],
      radius * wakeLook.size[1] * (0.7 + Math.min(1, sp / 120) * 0.5), wakeLook.life, colors.water,
      wakeLook.alpha, 0.16, 0, vx * 0.1, vz * 0.1
    );
    if (sp > wakeLook.foamSpeed && Math.random() < wakeLook.foam) {
      spark(posX + vx * 0.05, posY + 1, posZ + vz * 0.05, vx * 0.4 + rand(-20, 20), rand(30, 80), vz * 0.4 + rand(-20, 20), colors.drop, 1, 0.4, 0.5, 0.2, 600, 0.6, 0.02, posY);
    }
    return 1;
  }

  const near = (posX: number, posZ: number) => (posX - fx.camPos.x) ** 2 + (posZ - fx.camPos.z) ** 2;

  function drawWakes(world: World, dt: number) {
    if (!fx.map?.surface) return;
    const R2 = wakeLook.range * wakeLook.range;
    let budget = wakeLook.maxPerFrame;
    const player = world.player;
    if (player && player.mode !== 'dropping' && !(player.z > 5) && WET.has(fx.surface(player.x, player.y))) budget -= wake(player.x, player.y, player.vx || 0, player.vy || 0, player.radius || 26, dt, budget);
    for (const enemy of world.enemies) {
      if (budget <= 0) break;
      if (enemy.dead || (enemy.z || 0) > 5 || near(enemy.x, enemy.y) > R2 || !WET.has(fx.surface(enemy.x, enemy.y))) continue;
      budget -= wake(enemy.x, enemy.y, enemy.vx || 0, enemy.vy || 0, ENEMIES[enemy.type]?.radius || 12, dt, budget);
    }
    for (const ally of world.allies) {
      if (budget <= 0) break;
      if (ally.dead || near(ally.x, ally.y) > R2 || !WET.has(fx.surface(ally.x, ally.y))) continue;
      budget -= wake(ally.x, ally.y, ally.vx || 0, ally.vy || 0, ALLIES[ally.type]?.radius || 10, dt, budget);
    }
  }

  /** Rain bouncing off the tops of units near the camera, and dimples on nearby water. */
  function drawRain(world: World, dt: number) {
    const wx = fx.map?.weather;
    if (!wx || (wx.kind !== 'rain' && wx.kind !== 'storm')) return;
    const gain = (wx.intensity ?? 0.6) * em * (wx.kind === 'storm' ? 1.4 : 1);
    const list = world.enemies, R2 = RS.range * RS.range;
    for (let index = 0, amount = list.length ? emits(RS.units * gain * dt) : 0; index < amount; index++) {
      const enemy = list[(Math.random() * list.length) | 0];
      if (enemy.dead || near(enemy.x, enemy.y) > R2) continue;
      const top = ground(enemy.x, enemy.y) + (enemy.z || 0) + (ENEMIES[enemy.type]?.height || 20);
      for (let distance = 0; distance < RS.drops; distance++) {
        const angle = Math.random() * TAU;
        spark(enemy.x + rand(-0.5, 0.5) * (ENEMIES[enemy.type]?.radius || 10), top, enemy.y + rand(-0.5, 0.5) * (ENEMIES[enemy.type]?.radius || 10),
          Math.cos(angle) * RS.speed, RS.speed * rand(0.8, 1.6), Math.sin(angle) * RS.speed, colors.drop, 1, 0.22, 0.35, 0.15, 700, 0.5, 0.015, top - 30);
      }
    }
    if (!fx.map.surface) return;
    for (let index = 0, amount = emits(RS.water * gain * dt); index < amount; index++) {
      const angle = Math.random() * TAU, distance = Math.sqrt(Math.random()) * RS.waterRange;
      const posX = fx.camPos.x + Math.cos(angle) * distance, posZ = fx.camPos.z + Math.sin(angle) * distance;
      if (WET.has(fx.surface(posX, posZ))) ripple(posX, fx.waterY(posX, posZ) + 0.3, posZ, RS.rippleSize[0], RS.rippleSize[1], 0.7, colors.water, 0.45, 0.25);
    }
  }

  return {
    footstep,
    handlers: {
      footstep: (ev: Ev<'footstep'>) => footstep(ev),
      jump: (ev: Ev<'jump'>) => (ev.boost ? thrust(ev) : footstep(ev, FS.jump)),
      land: (ev: Ev<'land'>) => footstep(ev, FS.land * ev.impact),
      explosion: waterBlast,
      hit: (ev: Ev<'hit'>) => { if (ev.ground && Number.isFinite(ev.x + ev.y)) groundHit(ev.x, ev.z ?? ground(ev.x, ev.y), ev.y); },
    },
    draw(world: World, dt: number) {
      drawWakes(world, dt);
      drawRain(world, dt);
    },
  };
}

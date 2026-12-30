// The guns that people have mounted (units/mounts.ts draws them): the great ones' shots shake the air about them and their breech throws out a case in a cloud of smoke; a plate that comes off sparks; a gun
// without plates smokes, one that is nearly gone burns, and its end is a blast after which the wreck burns on. A shell of a great one that meets a giant tears splinters off it. Turrets left behind or run
// out blow their charges.
import * as pigment from '../../theme/effects.ts';
import type { World, Sentry } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Combat } from './combat.ts';
import type { Ev } from '../types.ts';
import { FX, VISUALS } from '../../config/index.ts';
import { TAU, dist2 } from '../../core/math.ts';
import { loadingOf } from '../../sim/siegeguns.ts';
import { emits, count, pick, rand, rgb, NO_FLOOR } from './util.ts';

interface Wreck { x: number; y: number; z: number; floor: number; k: number; t: number }

const mountsLook = FX.mounts, smokeLook = mountsLook.smoke, { siege: GREAT, load: LOAD } = VISUALS.sentries;

/** @returns {{handlers: object, draw: (world: object, dt: number) => void}} */
export function createMountEffects(fx: Toolkit, combat: Combat) {
  const { smokePuff, fireball, spark, sparkBurst, flash, dustRing, transient, streaks, lights, debris, ground, camPos } = fx;
  const looks = Object.fromEntries((['hurt', 'dying', 'wreck'] as const).map((gain) => [gain, { ...smokeLook[gain], c: rgb(smokeLook[gain].color) }]));
  const colors = {
    fire: rgb(smokeLook.fire.color), plate: rgb(mountsLook.plate.color), dust: rgb(mountsLook.plate.dust),
    shot: rgb(mountsLook.shot.color), muzzle: rgb(mountsLook.shot.fire.color), white: rgb(pigment.sand969),
    breech: rgb(mountsLook.breech.color), brass: rgb(mountsLook.breech.brass),
    struck: rgb(mountsLook.struck.color), steel: rgb(mountsLook.struck.steel)
  };
  const wrecks: Wreck[] = [], opened = new WeakMap<Sentry, number>(); // sentry -> the share of its loading that was drawn last

  const near = (posX: number, posY: number, range: number) => dist2(posX, posY, camPos.x, camPos.z) < range * range;
  const sizeOf = (kind: string) => (kind === 'siege' ? smokeLook.great : 1);

  /** Smoke out of a gun, or what is left of it, whose top is at height y. */
  type SmokeLook = typeof looks[string];
  function smoke(look: SmokeLook, posX: number, posY: number, posZ: number, fraction: number, dt: number, share = 1) {
    const [wx, wz] = fx.wind();
    for (let index = emits(look.rate * share * dt * fx.em); index > 0; index--) {
      smokePuff(
        posX + rand(-7, 7) * fraction, posY, posZ + rand(-7, 7) * fraction, wx + rand(-6, 6),
        look.rise * rand(0.7, 1.2), wz + rand(-6, 6), look.c, look.size[0] * fraction,
        look.size[1] * fraction * rand(0.7, 1.2), pick(look.life), look.rise, 0.6, 0, NO_FLOOR, 0, null,
        look.opacity * share
      );
    }
  }

  /** Flames that lick out of it, and the light they give. */
  function burn(posX: number, posY: number, posZ: number, fraction: number, dt: number, seed: number, share = 1) {
    const fireLook = smokeLook.fire;
    for (let index = emits(fireLook.rate * share * dt * fx.em); index > 0; index--) fireball(
      posX + rand(-6, 6) * fraction, posY - 4 * fraction, posZ + rand(-6, 6) * fraction, 0, fireLook.rise, 0,
      colors.fire, 1.5, fireLook.size[0] * fraction, fireLook.size[1] * fraction, pick(fireLook.life),
      fireLook.rise, 1.2, 0, NO_FLOOR, 0.6
    );
    streaks.glow(posX, posY, posZ, fireLook.glow * fraction, colors.fire, fireLook.gain * share * (0.75 + 0.25 * Math.sin(fx.now * 11 + seed)));
  }

  function drawHurt(sentry: Sentry, dt: number) {
    if (!sentry.town || !sentry.plates.length || sentry.plates.some((plate) => plate.hp > 0)) return;
    const gain = sizeOf(sentry.kind);
    if (!near(sentry.x, sentry.y, smokeLook.range[gain > 1 ? 0 : 1])) return;
    const groundY = ground(sentry.x, sentry.y) + sentry.up + 34 * gain, dying = sentry.hp < sentry.maxHp / 2;
    smoke(looks[dying ? 'dying' : 'hurt'], sentry.x, groundY, sentry.y, gain, dt);
    if (dying) burn(sentry.x, groundY - 6 * gain, sentry.y, gain, dt, sentry.id);
    if (Math.random() < smokeLook.sparks * dt) sparkBurst(sentry.x + rand(-9, 9) * gain, groundY - 8 * gain, sentry.y + rand(-9, 9) * gain, 6, 120, colors.plate, 0.5, 0.9, 500);
  }

  function drawWrecks(dt: number) {
    let amount = 0;
    for (const wreck of wrecks) {
      wreck.t += dt;
      if (wreck.t > smokeLook.burns || Math.abs(ground(wreck.x, wreck.z) - wreck.floor) > 6) continue;
      wrecks[amount++] = wreck;
      if (!near(wreck.x, wreck.z, smokeLook.range[wreck.k > 1 ? 0 : 1])) continue;
      const share = 1 - wreck.t / smokeLook.burns;
      smoke(looks.wreck, wreck.x, wreck.y, wreck.z, wreck.k, dt, 0.35 + 0.65 * share);
      if (share > 0.4) burn(wreck.x, wreck.y - 8 * wreck.k, wreck.z, wreck.k * 0.9, dt, wreck.x, (share - 0.4) / 0.6);
    }
    wrecks.length = amount;
  }

  /** A gun on the wall goes off (look: M.shot, M.small): fire bursts out ahead of its muzzle at (x, y, z) and to both sides through its brake. */
  type GunLook = typeof mountsLook.small | typeof mountsLook.shot;
  function blaze({ fire, flash: [size, gain, life] }: GunLook, posX: number, posY: number, posZ: number, cosine: number, sine: number, pitch: number) {
    const flat = Math.cos(pitch!);
    flash(posX + cosine * size * 0.07, posY, posZ + sine * size * 0.07, size, colors.muzzle, gain, life);
    flash(posX + cosine * size * 0.03, posY, posZ + sine * size * 0.03, size * 0.35, colors.white, gain * 1.4, life * 0.7);
    const tongue = (amount: number, ahead: number, aside: number) => {
      for (let index = 0; index < amount; index++) {
        const speed = pick(fire.speed) * (aside ? 0.5 : 1), off = rand(-0.14, 0.14);
        fireball(
          posX, posY, posZ, (cosine * ahead - sine * (aside + off)) * flat * speed,
          (Math.sin(pitch!) * ahead + rand(-0.1, 0.16)) * speed,
          (sine * ahead + cosine * (aside + off)) * flat * speed, colors.muzzle, fire.gain, fire.size[0],
          fire.size[1] * rand(0.6, 1.1) * (aside ? 0.6 : 1), pick(fire.life), 30, fire.drag, 0, NO_FLOOR, 1.2
        );
      }
    };
    tongue(count(fire.ahead * fx.em, 2), 1, 0);
    for (const side of [-1, 1]) tongue(count(fire.aside * fx.em, 1), 0.25, side);
  }

  /** The breech of the barrel that fired last has just come open: smoke rolls out, and the case of the last shot with it. */
  function drawBreech(sentry: Sentry) {
    const breechLook = mountsLook.breech, progress = loadingOf(sentry, sentry.side!), was = opened.get(sentry) ?? 1, at = (LOAD.open[0] + LOAD.open[1]) / 2;
    opened.set(sentry, progress);
    if (!(was < at && progress >= at) || !near(sentry.x, sentry.y, breechLook.range)) return;
    const cosine = Math.cos(sentry.aim), sine = Math.sin(sentry.aim), back = breechLook.at[0] * GREAT.scale, off = sentry.side! * VISUALS.sentries.apart * GREAT.scale, posX = sentry.x + cosine * back - sine * off, posZ = sentry.y + sine * back + cosine * off, floor = ground(sentry.x, sentry.y) + sentry.up, posY = floor + (GREAT.axis + breechLook.at[1]) * GREAT.scale;
    for (let index = count(breechLook.puffs * fx.em, 3); index > 0; index--) smokePuff(
      posX + rand(-8, 8), posY + rand(-8, 8), posZ + rand(-8, 8), -cosine * rand(20, 90), rand(8, 40),
      -sine * rand(20, 90), colors.breech, breechLook.size[0], breechLook.size[1] * rand(0.6, 1.1),
      pick(breechLook.life), 26, 1.8, 0, floor, 0.15, null, breechLook.opacity
    );
    debris.launch(posX, posY, posZ, floor, -cosine * rand(70, 120) - sine * rand(-30, 30), rand(30, 70), -sine * rand(70, 120) + cosine * rand(-30, 30), breechLook.case, colors.brass, 1, 1);
  }

  return {
    handlers: {
      sentryShot({ kind, side, x: posX, y: posZ, up, aim, pitch }: Ev<'sentryShot'>) {
        const mountLook = kind === 'siege' ? GREAT : kind === 'turret' ? VISUALS.sentries.turret : null;
        if (!mountLook || side === undefined || (mountLook !== GREAT && !near(posX, posZ, mountsLook.small.range))) return;
        const shotLook = mountsLook.shot, cosine = Math.cos(aim), sine = Math.sin(aim);
        const out = mountLook.tip * mountLook.scale * Math.cos(pitch), floor = ground(posX, posZ) + up;
        const posY = floor + (mountLook.axis + mountLook.tip * Math.sin(pitch)) * mountLook.scale;
        const off = side * VISUALS.sentries.apart * mountLook.scale;
        const mx = posX + cosine * out - sine * off, mz = posZ + sine * out + cosine * off;
        if (mountLook !== GREAT) return blaze(mountsLook.small, mx, posY, mz, cosine, sine, pitch);
        lights.pulse(mx, posY, mz, smokeLook.fire.color, shotLook.light, shotLook.reach, 0.22);
        blaze(mountsLook.shot, mx, posY, mz, cosine, sine, pitch);
        if (!near(posX, posZ, smokeLook.range[0])) return;
        dustRing(posX, posZ, floor, shotLook.dust, shotLook.ring, fx.blastDust(fx.surface(posX, posZ)));
        for (let index = count(shotLook.puffs * fx.em, 4); index > 0; index--) {
          const speed = pick(shotLook.speed), side = rand(-0.35, 0.35) * speed;
          smokePuff(
            mx + cosine * rand(0, 50), posY, mz + sine * rand(0, 50), cosine * speed - sine * side,
            Math.sin(pitch) * speed + rand(0, 40), sine * speed + cosine * side, colors.shot, shotLook.size[0],
            shotLook.size[1] * rand(0.7, 1.2), pick(shotLook.life), 18, 2.2, 0, NO_FLOOR, 0.55, null, 0.7
          );
        }
      },
      gunPlate({ kind, x: posX, y: posZ, up, a: angle }: Ev<'gunPlate'>) {
        const plateLook = mountsLook.plate, gain = sizeOf(kind), { out } = VISUALS.sentries.plates[kind as 'turret' | 'siege'] ?? { out: 2 }, radius = out * (gain > 1 ? GREAT.scale : 10), px = posX + Math.cos(angle) * radius, pz = posZ + Math.sin(angle) * radius, floor = ground(posX, posZ) + up, posY = floor + 16 * gain;
        if (!near(posX, posZ, smokeLook.range[gain > 1 ? 0 : 1])) return;
        flash(px, posY, pz, plateLook.flash * gain, colors.plate, 1, 0.12);
        sparkBurst(px, posY, pz, count(plateLook.sparks * gain * fx.em, 6), plateLook.speed * Math.sqrt(gain), colors.plate, 0.8, 1.2);
        for (let index = count(plateLook.puffs * fx.em, 2); index > 0; index--) smokePuff(
          px, posY, pz, Math.cos(angle) * rand(10, 70), rand(5, 40), Math.sin(angle) * rand(10, 70), colors.dust,
          5 * gain, 24 * gain, rand(0.8, 1.6), 16, 1.6, 0, floor, 0, null, 0.6
        );
      },
      sentryEnd({ kind, x: posX, y: posZ, up = 0, town, cause }: Ev<'sentryEnd'>) {
        const endLook = (town && mountsLook.end[kind as keyof typeof mountsLook.end]) || mountsLook.end.other, gain = sizeOf(kind), floor = ground(posX, posZ), posY = floor + up;
        combat.explosion(posX, posZ, endLook.size, kind === 'siege', 'rocket', up + endLook.lift);
        for (let index = count(endLook.chunks * fx.em, 0); index > 0; index--) debris.spawn(
          posX + rand(-12, 12) * gain, posY + rand(10, 40) * gain, posZ + rand(-12, 12) * gain, posY,
          rand(140, 420), endLook.size2 * rand(0.5, 1.4), colors.steel, index % 3 === 0
        );
        if (town && cause !== 'felled') wrecks.push({ x: posX, z: posZ, y: posY + 26 * gain, floor, k: gain, t: 0 });
      },
      siegeHit({ x: posX, y: posZ, lift, weak }: Ev<'siegeHit'>) {
        const struckLook = mountsLook.struck, gain = weak ? struckLook.weak : 1, floor = ground(posX, posZ), posY = floor + lift * 0.85;
        flash(posX, posY, posZ, struckLook.flash * gain, colors.struck, 1.2, 0.16);
        transient('shock', posX, posZ, posY, struckLook.shock * gain, 0.45, colors.struck, 0.3);
        for (let index = count(struckLook.sparks * gain * fx.em, 12); index > 0; index--) {
          const angle = Math.random() * TAU, speed = rand(0.3, 1) * struckLook.speed;
          spark(posX, posY, posZ, Math.cos(angle) * speed, rand(-0.2, 0.8) * struckLook.speed, Math.sin(angle) * speed, colors.struck, 2, rand(0.5, 1.2), 2.4, 0.5, 520, 0.8, 0.05, floor);
        }
        for (let index = count(struckLook.chunks * gain * fx.em, 3); index > 0; index--) debris.spawn(
          posX + rand(-30, 30), posY, posZ + rand(-30, 30), floor, rand(160, 420), pick(struckLook.size),
          colors.steel, index % 2 === 0
        );
      },
    },
    draw(world: World, dt: number) {
      for (const sentry of world.sentries) {
        drawHurt(sentry, dt);
        if (sentry.kind === 'siege') drawBreech(sentry);
      }
      drawWrecks(dt);
    },
  };
}

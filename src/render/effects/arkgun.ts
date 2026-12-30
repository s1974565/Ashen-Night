// The ark as it jumps in, and its gun (config/fleet/ark.ts): the light that comes in with it and the streak behind it; the light that gathers at the mouth of the barrel, the flash, and the beam it fires over the horizon: there at once
// from end to end of the sky, blinding for a moment, then the air it tore open, glowing, with rings that run outward from it. The blast is arkblast.ts.
import type { RenderEnv, Position } from '../types.ts';
import type { World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import { ARK, RENDER } from '../../config/index.ts';
import { beamEnd } from '../../core/flight/ark.ts';
import { clamp, lerp, smoothstep, TAU } from '../../core/math.ts';
import { createStreaks } from './streaks.ts';
import { rgb } from './util.ts';

type Ark = NonNullable<RenderEnv['ark']>;
type Triple = [number, number, number];
interface Shot {
  from: Position;
  to: Position;
  across: Triple; up: Triple; begun: number;
}

const shotLook = ARK.shot, beamLook = shotLook.beam, jumpLook = ARK.way.jump, MOUTH = ARK.barrel.wide[1] * ARK.scale; // half as wide as the mouth of the barrel, units

export function createArkGun(fx: Toolkit) {
  const { scene, env } = fx, colors = { shot: rgb(shotLook.color), wake: rgb(beamLook.wake.color), white: [1, 1, 1], jump: rgb(ARK.way.cast.color) };
  const beams = createStreaks(scene, 420, { ...fx.U, uShip: env.arkDrawn }, true), shots: Shot[] = []; // {from, to (the end of the beam), across, up (unit, square to it), begun}

  /** It fires at (x, y): out of the barrel, which is laid on it (sky/ark.ts), to the horizon. */
  function fire({ x: posX, y: posY }: Point) {
    const gun = env.ark?.gun, from = gun ? { ...gun } : { x: posX, y: 60000, z: posY + 60000 }, to = beamEnd({ x: posX, y: posY }, fx.camPos.x, fx.camPos.z, {}), dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, flat = Math.hypot(dx, dz), long = Math.hypot(flat, dy);
    shots.push({ from, to, across: [-dz / flat, 0, dx / flat], up: [(-dx * dy) / flat / long, flat / long, (-dz * dy) / flat / long], begun: fx.now });
    if (env.ark) env.ark.shot = 1;
  }

  /** How it jumps in, t s after it begins to show: a streak from where it came, which dies away behind it, a glow around its bow and one at its stern. */
  function drawJump({ now, lamp }: Ark, time: number) {
    const [width, gain, fade] = jumpLook.trail, strength = smoothstep(0, 0.2, time) * (1 - smoothstep(jumpLook.time, jumpLook.time + fade, time));
    if (strength <= 0 || !lamp) return;
    const cosine = Math.cos(now.yaw), sine = Math.sin(now.yaw), half = (ARK.length / 2) * ARK.scale, posX = now.x - cosine * half, posZ = now.z + sine * half, [size, bright] = jumpLook.glow, flash = Math.sin(Math.PI * clamp(time / (jumpLook.time * 1.3), 0, 1));
    beams.add(posX - cosine * jumpLook.reach, now.y, posZ + sine * jumpLook.reach, posX, now.y, posZ, width, colors.jump, gain * strength, 0);
    beams.add(posX - cosine * jumpLook.reach * 0.4, now.y, posZ + sine * jumpLook.reach * 0.4, posX, now.y, posZ, width * 0.3, colors.white, gain * strength, 0);
    beams.glow(posX, now.y, posZ, jumpLook.flare, colors.jump, gain * strength);
    beams.glow(lamp.x, lamp.y, lamp.z, size, colors.jump, bright * flash);
    beams.glow(lamp.x, lamp.y, lamp.z, size * 0.3, colors.white, bright * flash);
  }

  /** Light gathers between the prows, then the flash as the round leaves them. */
  function drawMuzzle({ gun, charge = 0, shot }: Ark) {
    if (!gun) return;
    const { gather, muzzle } = shotLook, gain = charge ** 2;
    if (gain > 0.01) {
      const beat = 1 + 0.08 * Math.sin(fx.now * 31) * charge;
      beams.glow(gun.x, gun.y, gun.z, gather.size * gain * beat, colors.shot, gather.gain * gain);
      beams.glow(gun.x, gun.y, gun.z, gather.size * 0.35 * gain, colors.white, gather.gain * 1.5 * gain);
    }
    if (shot > 0) beams.glow(gun.x, gun.y, gun.z, muzzle.size * (1.3 - 0.6 * shot), colors.shot, muzzle.gain * shot * shot);
  }

  /** The point at share u of a beam. */
  const along = ({ from: start, to: end }: Shot, progress: number): Triple => [lerp(start.x, end.x, progress), lerp(start.y, end.y, progress), lerp(start.z, end.z, progress)];

  /** How bright the beam is, t s after the shot: in full while it lasts, trembling, then gone. */
  const lasts = (time: number) => (time < beamLook.hold ? 1 - 0.12 * Math.random() : Math.exp((beamLook.hold - time) / beamLook.fade));

  /** A ring of torn air round the beam at share u of it, `r` wide. */
  function drawRing({ across, up }: Shot, [posX, posY, posZ]: readonly number[], radius: number, wide: number, gain: number) {
    const count = beamLook.rings.sides, at = (index: number): Triple => { const cosine = Math.cos((index / count) * TAU) * radius, sine = Math.sin((index / count) * TAU) * radius; return [posX + across[0] * cosine + up[0] * sine, posY + up[1] * sine, posZ + across[2] * cosine + up[2] * sine]; };
    for (let index = 0, point = at(0); index < count; index++) { const nextPoint = at(index + 1); beams.add(...point, ...nextPoint, wide, colors.shot, gain, 1); point = nextPoint; }
  }

  function drawBeam(shot: Shot, calm: number) {
    const time = fx.now - shot.begun, start = along(shot, 0), head = along(shot, Math.min(1, time / beamLook.cross)), gain = lasts(time) * calm, wide = MOUTH * (1 + beamLook.swell * smoothstep(0, beamLook.hold, time));
    if (gain > 0.01) {
      beams.add(...start, ...head, wide * beamLook.halo.wide, colors.shot, beamLook.halo.gain * gain, 1);
      beams.add(...start, ...head, wide * beamLook.sheath.wide, colors.shot, beamLook.sheath.gain * gain, 1);
      beams.add(...start, ...head, wide * beamLook.core.wide, colors.white, beamLook.core.gain * gain, 1);
      if (time > beamLook.cross) beams.glow(...head, beamLook.strikes.size, colors.shot, beamLook.strikes.gain * gain);
    }
    const { wake, rings } = beamLook, left = clamp(1 - time / wake.life, 0, 1), old = clamp((time - beamLook.cross) / rings.life, 0, 1);
    beams.add(...start, ...head, MOUTH * wake.wide * (1 + wake.spreads * (1 - left)), colors.wake, wake.gain * left * left * calm, 1);
    if (old < 1) for (const progress of rings.at) drawRing(shot, along(shot, progress), rings.size * (0.35 + 0.65 * (1 - (1 - old) ** 3)), rings.width, rings.gain * (1 - old) ** 1.5 * calm);
  }

  return {
    fire,
    draw(world: World, dt: number) {
      const { ark } = env;
      beams.begin();
      if (ark) {
        ark.shot = Math.max(0, (ark.shot ?? 0) - dt / shotLook.muzzle.life);
        if (world.fleet) drawJump(ark, world.time - world.fleet.t0);
        drawMuzzle(ark);
      }
      for (let index = shots.length - 1; index >= 0; index--) { if (fx.now > shots[index].begun + beamLook.wake.life) shots.splice(index, 1); else drawBeam(shots[index], fx.calm ? RENDER.glareCalm : 1); }
      beams.end();
    },
    /** How much the beam lights the whole land now, from over the middle of it: { light, sky, x, y, z } or null. */
    glare() {
      const shot = shots.at(-1), time = shot ? fx.now - shot.begun : Infinity;
      if (!shot || time > beamLook.wake.life) return null;
      const { at, rest, quick } = beamLook.light, gain = lasts(time) * (rest + (1 - rest) * Math.exp(-time / quick)), [posX, posY, posZ] = along(shot, at);
      return { light: beamLook.light.light * gain, sky: beamLook.light.sky * gain, x: posX, y: posY, z: posZ };
    },
    dispose() { beams.dispose(); },
  };
}

// The planes leave the ark (event `launch`): out of the lit rows of its hangars in lines, light after light, that fall away behind the field, from where the wing comes in (fleetplanes.ts).
// From then on one goes and one comes home every now and then. They are lights and nothing else, a function of the time since then.
import type { ArkPose } from '../../core/flight/ark.ts';
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Streaks } from './streaks.ts';
import type { Vector, Motion, Curve } from '../../core/curve.ts';
import { ARK, ARMADA } from '../../config/index.ts';
import { aboardArk, arkAt, BAYS } from '../../core/flight/ark.ts';
import { hermite } from '../../core/curve.ts';
import { smoothstep, TAU } from '../../core/math.ts';
import { hash, rgb } from './util.ts';

const streamLook = ARK.stream;

export function createLaunches(fx: Toolkit, tracers: Streaks) {
  const drive = rgb(streamLook.color), warm = rgb(streamLook.warm);
  const from: Vector = { x: 0, y: 0, z: 0 }, out = { ...from };
  const ship: ArkPose = { ...from, yaw: 0, pitch: 0, stretch: 1 };
  const motion: Motion = { ...from, dx: 0, dy: 0, dz: 0 };
  const way: Curve = {
    x0: 0, y0: 0, z0: 0, vx0: 0, vy0: 0, vz0: 0, T: streamLook.time,
    x1: 0, y1: 0, z1: 0, vx1: 0, vy1: 0, vz1: -streamLook.speed,
  };

  /** Light j out of bay b, `since` s after it left; home: the other way, back into it. */
  function draw(bayIndex: number, planeIndex: number, since: number, world: World, home: boolean = false) {
    const time = home ? streamLook.time - since : since, tail = home ? -streamLook.tail : streamLook.tail, bay = BAYS[bayIndex], id = bayIndex * 7.3 + planeIndex * 1.9, angle = hash(id) * TAU, far = Math.sqrt(hash(id + 0.4)) * streamLook.spread;
    aboardArk(ship, bay.at, from); aboardArk(ship, [bay.at[0] + 0.5, bay.at[1] - 0.45, bay.at[2] + bay.out], out);
    const strength = streamLook.out / ARK.scale, dx = (out.x - from.x) * strength, dy = (out.y - from.y) * strength, dz = (out.z - from.z) * strength;
    Object.assign(way, {
      x0: from.x, y0: from.y, z0: from.z, vx0: dx, vy0: dy, vz0: dz,
      x1: world.arena.w / 2 + Math.cos(angle) * far, y1: streamLook.height * (0.7 + 0.6 * hash(id + 0.8)),
      z1: world.arena.h / 2 + streamLook.south + Math.sin(angle) * far, vx1: 0, vy1: 0, vz1: -streamLook.speed
    });
    hermite(way, time / streamLook.time, motion);
    const gain = smoothstep(0, 0.12, time) * (1 - smoothstep(streamLook.time * 0.72, streamLook.time, time)), distance = Math.hypot(
      motion.x - fx.camPos.x, motion.y - fx.camPos.y, motion.z - fx.camPos.z
    ), wide = distance * streamLook.least;
    tracers.add(motion.x - motion.dx * tail, motion.y - motion.dy * tail, motion.z - motion.dz * tail, motion.x, motion.y, motion.z, wide * 0.7, drive, streamLook.gain * gain, 0);
    tracers.glow(motion.x, motion.y, motion.z, wide * 1.7, time < 0.8 ? warm : drive, streamLook.gain * gain);
  }

  return {
    draw(world: World) {
      const { fleet } = world;
      if (!fleet) return;
      const since = world.time - fleet.t0 - ARMADA.wing.leaves;
      if (since < 0) return;
      arkAt(world.arena, world.time - fleet.t0, ship);
      if (since < streamLook.time + streamLook.over) for (let index = 0; index < BAYS.length; index++) for (let stepIndex = 0; stepIndex < streamLook.each; stepIndex++) {
        const left = since - (stepIndex + 0.6 * hash(index * 3.1)) * (streamLook.over / streamLook.each);
        if (left > 0 && left < streamLook.time) draw(index, stepIndex, left, world);
      }
      const late = since - streamLook.over;
      for (let gain = Math.max(0, Math.ceil((late - streamLook.time) / streamLook.next)); gain * streamLook.next < late; gain++) for (const home of [false, true]) draw(
        Math.floor(hash(gain * 5.7 + (home ? 0.5 : 0)) * BAYS.length), gain, late - gain * streamLook.next,
        world, home
      );
    },
  };
}

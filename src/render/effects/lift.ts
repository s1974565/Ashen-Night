// The way home (world.lift, sim/director/lift.ts): a column of light that shows from everywhere where the carrier waits, the ring on the ground one walks into, and
// what happens as it takes hold.
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { FX, PICKUP } from '../../config/index.ts';
import { TAU, clamp, smoothstep } from '../../core/math.ts';
import { rgb } from './util.ts';

const liftLook = FX.lift;

export function createLiftEffects(fx: Toolkit) {
  const { tracers, streaks, outline, lights, sparkBurst, transient, ground, camPos, fogTransmission } = fx;
  const colors = { light: rgb(liftLook.color), core: rgb(liftLook.core), spark: rgb(liftLook.sparks.color, 1.5) };
  let shown = 0; // 0..1: it comes up slowly and is gone once the player hangs

  function draw({ lift }: World, dt: number) {
    const wanted = lift && !lift.from ? 1 : 0;
    shown = lift ? clamp(shown + (wanted ? dt / liftLook.rise : -dt / liftLook.fall), 0, 1) : 0;
    if (!shown || !lift) return;
    const { x: posX, y: posZ, r: radius, board } = lift, groundY = ground(posX, posZ), [high, width, gain] = liftLook.column, distance = Math.hypot(posX - camPos.x, posZ - camPos.z);
    const pulse = 0.86 + 0.14 * Math.sin(fx.now * TAU * liftLook.pulse), near = smoothstep(...liftLook.near, distance); // from close by it would only be in the way
    const wide = Math.max(width, distance * liftLook.least);
    // Tracers skip shader fog, so apply the beacon's visibility floor directly.
    const strength = gain * shown * pulse * Math.max(liftLook.floor, fogTransmission(posX, groundY + 300, posZ));
    const from = lift.state === 'coming' ? groundY : lift.carrier.z + liftLook.over;
    tracers.add(posX, groundY + high, posZ, posX, from, posZ, wide * 2.4, colors.light, strength * 0.3 * near, 0);
    tracers.add(posX, groundY + high * 0.8, posZ, posX, from, posZ, wide * 0.5, colors.core, strength * near, 0);
    const [ring, posts, turn] = liftLook.ring, inside = lift.holding ? liftLook.inside : 1;
    outline.ring(posX, posZ, radius, colors.light, ring * shown * inside, 1, fx.now * turn, posts);
    if (board > 0) outline.ring(posX, posZ, radius * 0.86, colors.core, ring * 1.6 * shown, board, -Math.PI / 2, 0, liftLook.width);
    streaks.glow(posX, groundY + 5, posZ, liftLook.glow, colors.light, 0.7 * shown * pulse);
    lights.pulse(posX, groundY + 26, posZ, liftLook.color, liftLook.light * shown * pulse, liftLook.reach, 0.2, 'lift');
  }

  return {
    handlers: {
      liftHere: ({ x: posX, y: posY }: Ev<'liftHere'>) => transient('shock', posX, posY, ground(posX, posY), PICKUP.r * 2.6, 1.1, colors.light),
      liftLatch: ({ x: posX, y: posY }: Ev<'liftLatch'>) => sparkBurst(
        posX, ground(posX, posY) + 46, posY, Math.max(6, Math.round(liftLook.sparks.n * fx.em)),
        liftLook.sparks.speed, colors.spark, 0.5, 0.9, 700, 0.04, ground(posX, posY), 0.2
      ),
    },
    draw,
  };
}

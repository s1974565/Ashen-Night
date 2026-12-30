// The way home (world.lift, sim/director/lift.js): a column of light that shows from everywhere where the carrier waits, the ring on the ground one walks into, and
// what happens as it takes hold.
import { FX, PICKUP } from '../../config/index.js';
import { TAU, clamp, smoothstep } from '../../core/math.js';
import { rgb } from './util.js';

const F = FX.lift;

export function createLiftEffects(fx) {
  const { tracers, streaks, outline, lights, sparkBurst, transient, ground, camPos, through } = fx;
  const C = { light: rgb(F.color), core: rgb(F.core), spark: rgb(F.sparks.color, 1.5) };
  let shown = 0; // 0..1: it comes up slowly and is gone once the player hangs

  function draw({ lift }, dt) {
    const wanted = lift && !lift.from ? 1 : 0;
    shown = lift ? clamp(shown + (wanted ? dt / F.rise : -dt / F.fall), 0, 1) : 0;
    if (!shown) return;
    const { x, y: z, r, board } = lift, g = ground(x, z), [high, width, gain] = F.column, d = Math.hypot(x - camPos.x, z - camPos.z);
    const pulse = 0.86 + 0.14 * Math.sin(fx.now * TAU * F.pulse), near = smoothstep(...F.near, d); // from close by it would only be in the way
    const wide = width * Math.max(1, d * F.least), k = gain * shown * pulse * through(x, g + 300, z, F.floor);
    const from = lift.state === 'coming' ? g : lift.carrier.z + F.over;
    tracers.add(x, g + high, z, x, from, z, wide * 2.4, C.light, k * 0.3 * near, 0);
    tracers.add(x, g + high * 0.8, z, x, from, z, wide * 0.5, C.core, k * near, 0);
    const [ring, posts, turn] = F.ring, inside = lift.holding ? F.inside : 1;
    outline.ring(x, z, r, C.light, ring * shown * inside, 1, fx.now * turn, posts);
    if (board > 0) outline.ring(x, z, r * 0.86, C.core, ring * 1.6 * shown, board, -Math.PI / 2, 0, F.width);
    streaks.glow(x, g + 5, z, F.glow, C.light, 0.7 * shown * pulse);
    lights.pulse(x, g + 26, z, F.color, F.light * shown * pulse, F.reach, 0.2, 'lift');
  }

  return {
    handlers: {
      liftHere: ({ x, y }) => transient('shock', x, y, ground(x, y), PICKUP.r * 2.6, 1.1, C.light),
      liftLatch: ({ x, y }) => sparkBurst(x, ground(x, y) + 46, y, Math.max(6, Math.round(F.sparks.n * fx.em)), F.sparks.speed, C.spark, 0.5, 0.9, 700, 0.04, ground(x, y), 0.2),
    },
    draw,
  };
}

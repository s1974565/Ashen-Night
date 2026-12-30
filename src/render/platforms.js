// Every landing platform as it is right now (config/opening.js PLATFORM), for what draws it (units/platforms.js) and its flames (effects/platform.js): the one under the
// player's seat in the opening drop, those that bring a new machine into a fight, and those that stand where they came down.
import { PLATFORM, PLAYER, VISUALS } from '../config/index.js';
import { clamp, smoothstep } from '../core/math.js';
import { TOUCH_TIME, rushAt } from '../core/opening.js';
import { eachPod } from './units/support.js';

const V = VISUALS.platform, rush = {};
/** One of them: where the ground under its middle would be if it stood (x, y (up), z), which way it faces (yaw, sim), what its engines do and how hot they
 * are (0..1), how high it is, how far its flaps and its clamps are open (radians), and whether it brings a machine that has to be drawn. */
const p = { x: 0, y: 0, z: 0, yaw: 0, thrust: 0, hot: 0, height: 0, flaps: 0, clamps: 0, brings: false };

const say = (fn, key, o) => { Object.assign(p, { thrust: 0, brings: false }, o); fn(p, key); };

/** Calls fn(platform, key) for each; the platform is one scratch object. */
export function eachPlatform(world, seat, heightAt, fn) {
  const [hang, rise] = V.flaps, [open, takes] = V.clamps;
  if (world.opening && seat.falling) {
    say(fn, seat, { x: seat.eye.x, y: seat.eye.y - PLAYER.eye.mech - PLATFORM.deck, z: seat.eye.z, yaw: seat.yaw, thrust: seat.thrust, hot: seat.thrust, height: seat.height, flaps: hang, clamps: 0 });
  }
  for (const at of world.platforms) {
    const age = world.opening ? Math.max(0, seat.t - TOUCH_TIME) : world.time - at.at;
    say(fn, at, { x: at.x, y: heightAt(at.x, at.y), z: at.y, yaw: at.yaw, hot: Math.exp(-age * 3 / PLATFORM.fresh), height: 0, flaps: hang * (1 - smoothstep(0, rise, age)),
      clamps: open * smoothstep(0, takes, age - Math.max(0, at.held - takes)) });
  }
  eachPod(world, (n, x, y, left, delay, big, key) => {
    if (!big || !rushAt(left, rush).seen) return;
    const { ship } = world, a = Math.atan2(ship.z - y, ship.x - x);
    say(fn, key, { x: x + Math.cos(a) * rush.behind, y: heightAt(x, y) + rush.height, z: y + Math.sin(a) * rush.behind, yaw: a + Math.PI, thrust: rush.thrust, hot: rush.thrust,
      height: rush.height, flaps: hang, clamps: 0, brings: true });
  });
}

/** How brightly the engines glow at a heat of 0..1. */
export const engineGlow = (hot) => V.glow[1] + (V.glow[0] - V.glow[1]) * clamp(hot, 0, 1);

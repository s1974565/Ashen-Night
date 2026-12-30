// Every landing platform as it is right now (config/fleet/opening.ts PLATFORM), for what draws it (units/platforms.ts) and its flames (effects/platform.ts): the one under the
// player's seat in the opening drop, those that bring a new machine into a fight, and those that stand where they came down.
import type { World } from '../sim/types.ts';
import type { RenderEnv, HeightAt } from './types.ts';
import { PLATFORM, PLAYER, VISUALS } from '../config/index.ts';
import { clamp, smoothstep } from '../core/math.ts';
import { TOUCH_TIME, rushAt } from '../core/flight/opening.ts';
import { eachPod } from './units/support.ts';

export type PlatformPose = typeof pad;
type PlatformVisitor = (platform: PlatformPose, key: unknown) => void;

const platformLook = VISUALS.platform, rush = {} as { height: number; behind: number; thrust: number };
/** One of them: where the ground under its middle would be if it stood (x, y (up), z), which way it faces (yaw, sim), what its engines do and how hot they
 * are (0..1), how high it is, how far its flaps and its clamps are open (radians), and whether it brings a machine that has to be drawn. */
const pad = { x: 0, y: 0, z: 0, yaw: 0, thrust: 0, hot: 0, height: 0, flaps: 0, clamps: 0, brings: false };

const say = (fn: PlatformVisitor, key: unknown, pose: Partial<PlatformPose>) => { Object.assign(pad, { thrust: 0, brings: false }, pose); fn(pad, key); };

/** Calls fn(platform, key) for each; the platform is one scratch object. */
export function eachPlatform(world: World, seat: RenderEnv['seat'], heightAt: HeightAt, fn: PlatformVisitor) {
  const [hang, rise] = platformLook.flaps, [open, takes] = platformLook.clamps;
  if (world.opening && seat.falling) {
    say(fn, seat, {
      x: seat.eye.x, y: seat.eye.y - PLAYER.eye.mech - PLATFORM.deck, z: seat.eye.z, yaw: seat.yaw,
      thrust: seat.thrust, hot: seat.thrust, height: seat.height, flaps: hang, clamps: 0
    });
  }
  for (const at of world.platforms) {
    const age = world.opening ? Math.max(0, seat.t - TOUCH_TIME) : world.time - at.at;
    say(fn, at, { x: at.x, y: heightAt(at.x, at.y), z: at.y, yaw: at.yaw, hot: Math.exp(-age * 3 / PLATFORM.fresh), height: 0, flaps: hang * (1 - smoothstep(0, rise, age)),
      clamps: open * smoothstep(0, takes, age - Math.max(0, at.held - takes)) });
  }
  eachPod(world, (count, posX, posY, left, delay, big, key) => {
    if (!big || !rushAt(left, rush).seen) return;
    const { ship } = world, angle = Math.atan2(ship.z - posY, ship.x - posX);
    say(fn, key, { x: posX + Math.cos(angle) * rush.behind, y: heightAt(posX, posY) + rush.height, z: posY + Math.sin(angle) * rush.behind, yaw: angle + Math.PI, thrust: rush.thrust, hot: rush.thrust,
      height: rush.height, flaps: hang, clamps: 0, brings: true });
  });
}

/** How brightly the engines glow at a heat of 0..1. */
export const engineGlow = (hot: number) => platformLook.glow[1] + (platformLook.glow[0] - platformLook.glow[1]) * clamp(hot, 0, 1);

// The engines of the landing platforms (render/platforms.ts): four flames as one brakes, the light they throw down, the dust they drive out along the ground, and the
// smoke and heat that hang over them for a while once it stands.
import type { World } from '../../sim/types.ts';
import type { PlatformPose } from '../platforms.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { FX, VISUALS } from '../../config/index.ts';
import { TAU, lerp } from '../../core/math.ts';
import { eachPlatform } from '../platforms.ts';
import { count, emits, pick, rand, rgb } from './util.ts';

const platformLook = FX.platform, { scale, nozzle: [OUT, UP] } = VISUALS.platform;

export function createPlatformEffects(fx: Toolkit) {
  const { streaks, smokePuff, sparkBurst, lights, dustRing, transient, ground, env } = fx;
  const colors = { flame: rgb(platformLook.color), core: rgb(platformLook.core), smoke: rgb(platformLook.smoke.color), spark: rgb(platformLook.sparks.color, 1.6) };
  let dt = 0;

  function burn(platform: PlatformPose, key: unknown) {
    const thrust = platform.thrust;
    for (let index = 0; index < 4; index++) {
      const angle = platform.yaw + (index + 0.5) * (Math.PI / 2);
      const posX = platform.x + Math.cos(angle) * OUT * scale, posY = platform.y + UP * scale, posZ = platform.z + Math.sin(angle) * OUT * scale, room = Math.max(6, posY - ground(posX, posZ));
      const long = Math.min(room, platformLook.flame.long * thrust * rand(0.85, 1.12)), at = (distance: number): [number, number, number] => [posX, posY - distance, posZ];
      streaks.add(...at(long), posX, posY, posZ, platformLook.flame.width, colors.flame, platformLook.flame.gain * thrust, 0);
      streaks.add(...at(long * 0.55), posX, posY, posZ, platformLook.flame.width * 0.5, colors.core, platformLook.flame.gain * thrust, 0);
      streaks.glow(posX, posY, posZ, platformLook.flame.glow * rand(0.85, 1.1), colors.flame, platformLook.flame.gain * 0.5 * thrust);
      if (room < platformLook.flame.long * 1.2) streaks.glow(...at(room - 2), platformLook.flame.glow * 1.5, colors.flame, platformLook.flame.gain * 0.5 * thrust); // splashes on the ground
    }
    const groundY = ground(platform.x, platform.z), near = 1 - (platform.y - groundY) / platformLook.wash.from;
    lights.pulse(platform.x, platform.y - 30, platform.z, platformLook.color, platformLook.light * thrust, platformLook.reach, 0.12, key);
    if (near > 0) blow(platform, groundY, near * thrust);
    fx.stir.raise(platform.x, platform.z, platform.y - groundY, thrust, platform.brings ? FX.stir.others : 1);
  }

  /** What is loose on the ground goes outward in a low wall. */
  function blow(platform: PlatformPose, floor: number, share: number) {
    const washLook = platformLook.wash, dust = fx.stir.dust(platform.x, platform.z), loose = fx.stir.loose(platform.x, platform.z), moreLook = FX.stir.more, big = lerp(1, moreLook.size, loose), alpha = Math.min(0.85, washLook.alpha * lerp(1, moreLook.alpha, loose));
    for (let index = emits(washLook.rate * lerp(1, moreLook.rate, loose) * share * fx.em * dt); index > 0; index--) {
      const angle = Math.random() * TAU, distance = pick(washLook.ring), speed = pick(washLook.speed) * share, posX = platform.x + Math.cos(angle) * distance, posZ = platform.z + Math.sin(angle) * distance, groundY = ground(posX, posZ);
      smokePuff(
        posX, groundY + 4, posZ, Math.cos(angle) * speed, rand(6, 34) * share, Math.sin(angle) * speed, dust.c,
        washLook.size[0] * big, washLook.size[1] * big * rand(0.6, 1.2), pick(washLook.life), 6, 1.9, 0, groundY,
        0, null, alpha
      );
    }
  }

  /** It stands: smoke off the bells while they are hot. */
  function cool(platform: PlatformPose) {
    const smokeLook = platformLook.smoke;
    for (let index = emits(smokeLook.rate * platform.hot ** 2 * fx.em * dt); index > 0; index--) {
      const angle = platform.yaw + (Math.floor(Math.random() * 4) + 0.5) * (Math.PI / 2), posX = platform.x + Math.cos(angle) * OUT * scale, posZ = platform.z + Math.sin(angle) * OUT * scale;
      smokePuff(
        posX + rand(-8, 8), platform.y + rand(4, 26), posZ + rand(-8, 8), rand(-6, 6), rand(...smokeLook.rise),
        rand(-6, 6), colors.smoke, smokeLook.size[0], smokeLook.size[1], pick(smokeLook.life), 10, 0.7, 0,
        platform.y, 0, null, smokeLook.alpha
      );
    }
  }

  function draw(platform: PlatformPose, key: unknown) {
    if (platform.thrust > 0.01) burn(platform, key);
    else if (!platform.height && platform.hot > 0.12) cool(platform);
  }

  /** One comes down at (x, z). */
  function stand(posX: number, posZ: number, share: number) {
    const loose = fx.stir.loose(posX, posZ), groundY = ground(posX, posZ), { ring: [radius, time], dust: [wide, puffs], sparks: [amount, speed] } = platformLook.landing;
    transient('shock', posX, posZ, groundY, radius, time, colors.flame);
    dustRing(posX, posZ, groundY, wide * lerp(1, 1.5, loose), count(puffs * lerp(1, FX.stir.more.rate, loose) * fx.em, 4), fx.stir.dust(posX, posZ));
    fx.stir.burst(posX, posZ, share);
    sparkBurst(posX, groundY + 6, posZ, count(amount * fx.em, 4), speed, colors.spark, 0.7, 1.2, 800, 0.05, groundY + 0.5, 0.4);
    lights.pulse(posX, groundY + 30, posZ, platformLook.color, platformLook.light, platformLook.reach, 0.35);
  }

  return {
    handlers: {
      dropLand: (ev: Ev<'dropLand'>) => stand(ev.x, ev.y, 1),
      pod: (ev: Ev<'pod'>) => { if (ev.big) stand(ev.x, ev.y, FX.stir.others); },
    },
    draw(world: World, step: number) {
      dt = step;
      if (dt > 0) eachPlatform(world, env.seat, ground, draw);
    },
  };
}

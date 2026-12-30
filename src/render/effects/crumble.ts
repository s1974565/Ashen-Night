// The wreck of a colossus as it falls to ash (ENEMIES[type].lies; its body: units/corpses.ts): ash that runs off it from the top down and drifts away with the wind, embers that fly up out of it, and dust along the ground.
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { FX } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';
import { count, emits, pick, rand, rgb } from './util.ts';

interface Cloud { x: number; y: number; r: number; height: number; time: number; t: number }

const crumbleLook = FX.crumble;

export function createCrumble(fx: Toolkit) {
  const { smokePuff, spark, dustRing, em, ground } = fx, color = { ash: rgb(crumbleLook.ash.color), ember: rgb(crumbleLook.embers.color) }, falling: Cloud[] = []; // {x, y, r, height, time, t}

  function pour(cloud: Cloud, dt: number) {
    const progress = cloud.t / cloud.time, sine = Math.sin(Math.PI * Math.min(1, progress + 0.12)), top = cloud.height * crumbleLook.lies * (1 - progress), [wx, wz] = fx.wind(), y0 = ground(cloud.x, cloud.y);
    const at = () => { const angle = Math.random() * TAU, distance = cloud.r * Math.sqrt(Math.random()) * 0.9; return [cloud.x + Math.cos(angle) * distance, cloud.y + Math.sin(angle) * distance]; };
    const { ash, embers } = crumbleLook;
    for (let index = emits(ash.rate * sine * em * dt); index > 0; index--) {
      const [posX, posZ] = at(), size = pick(ash.size);
      smokePuff(
        posX, y0 + top * rand(0.2, 1), posZ, wx * ash.wind + rand(-8, 8), pick(ash.up),
        wz * ash.wind + rand(-8, 8), color.ash, size * 0.35, size, pick(ash.life), ash.rise, 0.5, 0, y0, 0, null,
        ash.alpha
      );
    }
    for (let index = emits(embers.rate * sine * em * dt); index > 0; index--) {
      const [posX, posZ] = at();
      spark(posX, y0 + top * rand(0, 1), posZ, wx + rand(-24, 24), pick(embers.up), wz + rand(-24, 24), color.ember, embers.gain, pick(embers.life), 1.8, 0.5, -24, 0.4, 0.04, y0);
    }
  }

  return {
    handlers: {
      crumble({ x: posX, y: posY, r: radius, height, time }: Ev<'crumble'>) {
        falling.push({ x: posX, y: posY, r: radius, height, time, t: 0 });
        dustRing(posX, posY, ground(posX, posY), radius * crumbleLook.ring, count(crumbleLook.puffs * em, 6), fx.blastDust(fx.surface(posX, posY)));
      },
    },
    draw(world: World, dt: number) {
      if (dt <= 0) return;
      for (let index = falling.length - 1; index >= 0; index--) {
        const cloud = falling[index];
        cloud.t += dt;
        if (cloud.t >= cloud.time) falling.splice(index, 1);
        else pour(cloud, dt);
      }
    },
  };
}

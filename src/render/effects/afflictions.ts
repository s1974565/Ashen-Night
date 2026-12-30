// What shows on single machines of the swarm: flecks of light off shells that an EMP has softened, motes that rise off those that listen to a sound, and the light
// a gun gathers before it fires. One pass over the swarm a frame; what all of them emit together has a ceiling, shared evenly.
import type { World, Enemy } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import { ENEMIES, FX, STRIKES, VISUALS } from '../../config/index.ts';
import { TAU, lerp } from '../../core/math.ts';
import { rgb, rand, pick, emits, NO_FLOOR } from './util.ts';

interface Dimensions { height: number; radius: number }

const { range, bare: BA, rapt: RA, charge: CH } = FX.afflictions;

/** Effects on afflicted machines on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createAfflictions(fx: Toolkit) {
  const { spark, streaks, ground, camPos } = fx;
  const colors = { bare: rgb(STRIKES.emp.color), rapt: rgb(VISUALS.enemyAnim.listen.color) };
  const gather = Object.fromEntries(Object.entries(CH).map(([type, look]) => {
    const { height, burst, aim } = ENEMIES[type];
    return [type, { ...look, c: rgb(look.color), up: height * burst!.muzzle, aim }];
  }));
  let open = 0, rapt = 0; // how many stood open and listened in the last frame

  /** Chance of each of n machines to emit in this frame. */
  const share = ({ each, most }: { each: number; most: number }, count: number, dt: number) => Math.min(each, most / Math.max(1, count)) * fx.em * dt;

  function fleck(enemy: Enemy, posY: number, { radius, height }: Dimensions) {
    const angle = Math.random() * TAU, ca = Math.cos(angle), sa = Math.sin(angle), speed = pick(BA.speed);
    spark(enemy.x + ca * radius, posY + height * rand(0.4, 1), enemy.y + sa * radius, ca * speed, speed, sa * speed, colors.bare, BA.gain, pick(BA.life),
      BA.width, BA.width * 0.3, 0, 1, 0.06, NO_FLOOR);
  }

  function mote(enemy: Enemy, posY: number, { radius, height }: Dimensions) {
    const angle = Math.random() * TAU, distance = Math.sqrt(Math.random()) * radius * 1.1;
    spark(enemy.x + Math.cos(angle) * distance, posY + height * rand(0.2, 1), enemy.y + Math.sin(angle) * distance, rand(-RA.drift, RA.drift), pick(RA.rise), rand(-RA.drift, RA.drift), colors.rapt, RA.gain * enemy.rapt, pick(RA.life),
      RA.width, RA.width * 0.3, 0, 0.4, 0.05, NO_FLOOR);
  }

  /** Light gathering at a gun's mouth, k 0 → 1 until it fires. */
  type Gather = typeof gather[string];
  function gathering(enemy: Enemy, posY: number, charge: Gather, fraction: number, dt: number) {
    streaks.glow(enemy.x, posY + charge.up, enemy.y, lerp(charge.size[0], charge.size[1], fraction), charge.c, lerp(charge.gain[0], charge.gain[1], fraction * fraction));
    for (let index = emits(charge.motes * fx.em * dt); index > 0; index--) {
      const angle = Math.random() * TAU, progress = rand(-0.6, 0.9), height = Math.sqrt(1 - progress * progress), dx = Math.cos(angle) * height * charge.from,
        dy = progress * charge.from, dz = Math.sin(angle) * height * charge.from;
      spark(
        enemy.x + dx, posY + charge.up + dy, enemy.y + dz, -dx / charge.life, -dy / charge.life,
        -dz / charge.life, charge.c, 1.6, charge.life, charge.width, charge.width * 0.4, 0, 0, 0.05, NO_FLOOR
      );
    }
  }

  return {
    handlers: {},
    draw(world: World, dt: number) {
      const flecks = share(BA, open, dt), motes = share(RA, rapt, dt);
      open = rapt = 0;
      for (const enemy of world.enemies) {
        const charge = enemy.state === 'charge' ? gather[enemy.type] : undefined;
        if (!(enemy.bare > 0 || enemy.rapt > 0 || charge) || enemy.dead || (enemy.x - camPos.x) ** 2 + (enemy.y - camPos.z) ** 2 > range * range) continue;
        const groundY = ground(enemy.x, enemy.y) + (enemy.z || 0), def = ENEMIES[enemy.type];
        if (enemy.bare > 0) {
          open++;
          if (Math.random() < flecks) fleck(enemy, groundY, def);
        }
        if (enemy.rapt > 0) {
          rapt++;
          if (Math.random() < motes * (def.boss ? 12 : 1)) mote(enemy, groundY, def);
        }
        if (charge) gathering(enemy, groundY, charge, 1 - Math.max(0, enemy.st) / charge.aim!, dt);
      }
    },
  };
}

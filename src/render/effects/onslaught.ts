// A one-sided assault or horde seen from afar: dust and dirt boil up along its whole line while it gathers, thicker as it pours out.
// Where the mission fixes the places the swarm comes from (world.heads) it is a cloud over each of them instead.
import type { World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import { FX, HORDE } from '../../config/index.ts';
import { TAU, lerp } from '../../core/math.ts';
import { rand, pick, emits } from './util.ts';

type Front = NonNullable<World['assault']>;

const assaultLook = FX.assault, ONCE = { rate: 1, size: 1 };

/** The dust line on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createOnslaught(fx: Toolkit) {
  const at = [0, 0];

  /** Somewhere along the line around the player. */
  function onLine(front: Front, point: Point) {
    const { dist: [near, far], spread } = front.form.line;
    const angle = front.a + rand(-1, 1) * spread, radius = rand(near, far);
    at[0] = point.x + Math.cos(angle) * radius;
    at[1] = point.y + Math.sin(angle) * radius;
  }

  /** Somewhere in the crowd at one of the places the swarm comes from. */
  function atHead(heads: number[][], spread: number) {
    const [posX, posY] = heads[Math.floor(Math.random() * heads.length)], angle = Math.random() * TAU, radius = Math.sqrt(Math.random()) * spread;
    at[0] = posX + Math.cos(angle) * radius;
    at[1] = posY + Math.sin(angle) * radius;
  }

  function puffUp(posX: number, posZ: number, scale: number) {
    const groundY = fx.ground(posX, posZ), size = pick(assaultLook.size) * scale;
    fx.smokePuff(posX, groundY + size * 0.4, posZ, rand(-1, 1) * assaultLook.drift, pick(assaultLook.up), rand(-1, 1) * assaultLook.drift, fx.surfaceDust(fx.surface(posX, posZ)),
      size * assaultLook.grow[0], size * assaultLook.grow[1], pick(assaultLook.life), assaultLook.rise, assaultLook.drag, 0, groundY, 0, null, assaultLook.opacity, assaultLook.stretch);
  }

  return {
    handlers: {},
    draw(world: World, dt: number) {
      const assault = world.assault;
      if (!assault) return;
      const { w: width, h: height } = world.arena, full = assaultLook.rate[1], spots = assault.sites ?? world.heads, far = spots ? assaultLook.atHeads : ONCE, big = assault.form === HORDE ? assaultLook.horde : ONCE;
      const rate = assault.phase === 'warn' ? lerp(assaultLook.rate[0], full, 1 - assault.t / assault.total) : full;
      for (let index = emits(rate * far.rate * big.rate * fx.em * dt); index > 0; index--) {
        if (spots) atHead(spots, assault.form.headSpread);
        else onLine(assault, world.player);
        const [posX, posZ] = at;
        if (posX >= 0 && posZ >= 0 && posX <= width && posZ <= height) puffUp(posX, posZ, Math.max(far.size, big.size));
      }
    },
  };
}

import type { World } from '../../sim/types.ts';
import type { Obstacle } from '../../sim/terrain.ts';
import type { ModelEnv } from './model.ts';
// The growth that shuts the great mouth of the mine (mine.ts) and lives off the large base before it: with the base it falls, and the mouth lies open.
import { PROPS } from '../../config/index.ts';
import { breachDone } from '../../sim/director.ts';
import { createBuilder, meshesFrom } from './builder.ts';
import { mouthShade, sealModel } from './mine.ts';
import { MODE, SETTLED } from './patterns.ts';

const seal = PROPS.mine.seal;

const isMouth = (obstacle: Obstacle): obstacle is Obstacle & { shape: 'box' } => obstacle.kind === 'minemouth' && obstacle.style === 'great';
/** Object slots it takes. */
export const sealSlots = (world: World) => (world.breach && world.map.obstacles.some(isMouth) ? 1 : 0);

/** Step generator: the seal of a breakthrough's mine -> update(world, time), or null where there is none. */
export function* buildSeal({ ctx, shading, slots, parent, map }: ModelEnv, world: World) {
  const mouth = world.breach && map.obstacles.find(isMouth);
  if (!mouth) return null;
  const { x: posX, y: posY, rot, height, hw } = mouth, base = ctx.heightAt(posX, posY), slot = slots.alloc(posX + Math.cos(rot) * hw, base, posY + Math.sin(rot) * hw, height), builder = createBuilder(ctx);
  sealModel(builder.begin(posX, base, posY, -rot, { pid: slot, chunk: 'seal', cast: true, seed: 5 }), hw, height);
  for (const mesh of meshesFrom(ctx, shading, yield* builder.buildGeometries())) parent.add(mesh);
  parent.add(mouthShade(ctx, mouth, base));
  let met = false, fallen = false;
  return (world: World, time: number) => {
    if (!fallen && breachDone(world)) {
      fallen = true;
      slots.collapse(slot, MODE.crumble, met ? time + seal.after : 0, 0, met ? seal.dur : SETTLED, seal.tilt);
    }
    met = true;
  };
}

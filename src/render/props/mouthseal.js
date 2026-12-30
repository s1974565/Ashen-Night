// The growth that shuts the great mouth of the mine (mine.js) and lives off the large base before it: with the base it falls, and the mouth lies open.
import { PROPS } from '../../config/index.js';
import { createBuilder, meshesFrom } from './builder.js';
import { mouthShade, sealModel } from './mine.js';
import { MODE, SETTLED } from './patterns.js';

const S = PROPS.mine.seal;

const isMouth = (o) => o.kind === 'minemouth' && o.style === 'great';
/** Object slots it takes. */
export const sealSlots = (world) => (world.breach && world.map.obstacles.some(isMouth) ? 1 : 0);

/** Step generator: the seal of a breakthrough's mine -> update(world, time), or null where there is none. */
export function* buildSeal({ ctx, shading, slots, parent, map }, world) {
  const mouth = world.breach && map.obstacles.find(isMouth);
  if (!mouth) return null;
  const { x, y, rot, height, hw } = mouth, base = ctx.heightAt(x, y), slot = slots.alloc(x + Math.cos(rot) * hw, base, y + Math.sin(rot) * hw, height), b = createBuilder(ctx);
  sealModel(b.begin(x, base, y, -rot, { pid: slot, chunk: 'seal', cast: true, seed: 5 }), hw, height);
  for (const m of meshesFrom(ctx, shading, yield* b.buildGeometries())) parent.add(m);
  parent.add(mouthShade(ctx, mouth, base));
  let met = false, fallen = false;
  return ({ breach }, time) => {
    if (!fallen && breach.base.state === 'done') {
      fallen = true;
      slots.collapse(slot, MODE.crumble, met ? time + S.after : 0, 0, met ? S.dur : SETTLED, S.tilt);
    }
    met = true;
  };
}

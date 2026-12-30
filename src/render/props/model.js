// A prop that moves or falls on its own: its pieces in a group of their own, with the shared prop material and an object slot.
import { createBuilder, meshesFrom } from './builder.js';

/** Build a model into its own group (local frame at the origin) with object slot `pid`. */
export function* buildModel(env, rotY, pid, fn) {
  const b = createBuilder(env.ctx);
  b.begin(0, 0, 0, rotY, { pid, chunk: 'dyn', cast: true, seed: pid + 3 });
  fn(b);
  yield;
  const group = new env.ctx.THREE.Group();
  for (const m of meshesFrom(env.ctx, env.shading, yield* b.buildGeometries())) { m.matrixAutoUpdate = true; group.add(m); }
  return { group, b };
}

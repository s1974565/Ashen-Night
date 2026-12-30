import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { Builder, BuildPieces } from './builder.ts';
import type { Shading } from './shader.ts';
import type { Slots } from './slots.ts';
// A prop that moves or falls on its own: its pieces in a group of their own, with the shared prop material and an object slot.
import { createBuilder, meshesFrom } from './builder.ts';

export interface ModelEnv { ctx: RenderContext; parent: Three.Group; map: GameMap; shading: Shading; slots: Slots }
export interface BuiltModel { group: Three.Group; b: Builder }
export type Haloed = (model: BuiltModel) => Three.Group;
export interface Rotor { at: [number, number, number]; fn: BuildPieces }

/** Build a model into its own group (local frame at the origin) with object slot `pid`. */
export function* buildModel(env: ModelEnv, rotY: number, pid: number, fn: (builder: Builder) => void) {
  const builder: Builder = createBuilder(env.ctx);
  builder.begin(0, 0, 0, rotY, { pid, chunk: 'dyn', cast: true, seed: pid + 3 });
  fn(builder);
  yield;
  const group = new env.ctx.THREE.Group();
  for (const mesh of meshesFrom(env.ctx, env.shading, yield* builder.buildGeometries())) { mesh.matrixAutoUpdate = true; group.add(mesh); }
  return { group, b: builder };
}

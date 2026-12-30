// Everything that lies on the ground for one map: the splatted ground, far terrain out to the horizon, tread marks, roads,
// water and camera-following clutter. Materials outlive the map (materials.keep): their per-map values are uniforms, so a new
// map links no new programs.
import { part } from '../core/tasks.js';
import { deckOver, groundAt, heightAt, isBroken, onSlabs, surfaceAt } from '../sim/terrain.js';
import { buildClutter } from './clutter.js';
import { surfacePalette } from './look.js';
import { disposeTree } from './materials.js';
import { buildRoads } from './roads.js';
import { buildFarTerrain, farHeightFn } from './terrain/farland.js';
import { gridBounds } from '../core/valley.js';
import { armGround } from './terrain/groundmaterial.js';
import { buildGround, meshHeightFn } from './terrain/groundmesh.js';
import { analyseGrid, bakeSplat } from './terrain/splat.js';
import { buildTracks } from './terrain/tracks.js';
import { buildWater } from './water.js';

/**
 * Step generator: ground, far terrain, tread marks, roads, water and clutter for one map, looked at through `look`
 * (render/look.js). env: shared uniforms { gEnv, gSnowCol, gSkyRefl } the renderer animates (wetness, snow, rain, time, sky
 * reflection colour). Dispose the previous map's terrain first: both use the same materials.
 */
export function* buildTerrain(ctx, map, arena, look, env) {
  const { THREE } = ctx;
  const group = new THREE.Group();
  group.name = 'terrain';
  const grid = map.height;
  const hAt = (x, y) => groundAt(map, x, y);
  const sAt = (x, y) => surfaceAt(map, x, y);
  const pal = surfacePalette(look);
  const fields = yield* part(analyseGrid(map, look.B.scorch > 0), 0, 0.15);
  const splat = yield* part(bakeSplat(THREE, map, fields, pal, look, ctx.quality), 0.15, 0.55);
  const texSet = ctx.textures?.ground?.() || null;
  const ground = yield* part(buildGround(ctx, grid, hAt, armGround(ctx, texSet, splat, pal, env, map.growth && look.B.growth, !map.outflow, look.snowy && !look.B.quarry && !map.pall)), 0.55, 0.75);
  group.add(ground);
  const standAt = (x, y) => (map.decks && deckOver(map.decks, x, y) ? heightAt(map, x, y) : map.breaches ? onSlabs(map.breaches, x, y, landAt(x, y)) : landAt(x, y));
  let regraded = map.regraded?.length ?? 0;
  const farH = farHeightFn(grid, hAt, look, map);
  const far = yield* part(buildFarTerrain(ctx, map, hAt, farH, pal, look, texSet), 0.75, 0.82), { x0, y0, x1, y1 } = gridBounds(grid);
  const landAt = (x, y) => (x < x0 || y < y0 || x > x1 || y > y1 ? far.userData.heightAt : farH)(x, y);
  group.add(far);
  group.add(yield* buildTracks(ctx, map, arena, sAt));
  yield;
  const onMesh = meshHeightFn(grid, hAt, ctx.quality.terrainCell);
  const roads = yield* part(buildRoads(ctx, map.roads || [], { hAt: (x, y) => Math.max(hAt(x, y), onMesh(x, y)), sAt, env, texSet, arena, broken: (x, y) => isBroken(map.breaches, x, y) }), 0.82, 0.92);
  group.add(roads);
  const water = yield* buildWater(ctx, map, { hAt, sAt, env, look });
  group.add(water.group);
  yield 0.95;
  const clutter = yield* part(buildClutter(ctx, map, { hAt, sAt, look, env, rowAt: (x, y) => surfaceAt({ surface: fields.rows }, x, y) }), 0.95, 1);
  group.add(clutter.group);
  return {
    group,
    /** Height of the ground anywhere, out to the horizon as it is drawn there. */
    heightAt: map.decks || map.crown ? standAt : landAt,
    /** The land beyond the battlefield, for the sky's distant settlement: centre, half diagonal, far terrain height. */
    horizon: { centre: [x0 + (x1 - x0) / 2, y0 + (y1 - y0) / 2], radius: Math.hypot(x1 - x0, y1 - y0) / 2, heightAt: farH },
    lit: water.lit,
    /** Animate water and recycle clutter around the camera position (three.js space). */
    update(time, cam) {
      for (; regraded < (map.regraded?.length ?? 0); regraded++) for (const laid of [ground, roads]) laid.regrade(map.regraded[regraded]);
      water.update(time, cam);
      clutter.update(cam);
    },
    dispose() {
      for (const t of splat.textures) t.dispose();
      clutter.dispose();
      disposeTree(group);
    },
  };
}

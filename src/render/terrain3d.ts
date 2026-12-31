// Everything that lies on the ground for one map: the splatted ground, far terrain out to the horizon, tread marks, roads,
// water and camera-following clutter. Materials outlive the map (materials.keep): their per-map values are uniforms, so a new
// map links no new programs.
import type { GameMap } from '../sim/terrain.ts';
import type { Arena } from '../core/math.ts';
import type { RenderContext, ResolvedLook, GroundUniforms } from './types.ts';
import type * as Three from 'three';
import { part } from '../core/tasks.ts';
import { deckOver, groundAt, heightAt, isBroken, onSlabs, surfaceAt } from '../sim/terrain.ts';
import { buildClutter } from './clutter.ts';
import { surfacePalette } from './look.ts';
import { disposeTree } from './materials.ts';
import { buildRoads } from './roads.ts';
import { buildFarTerrain, farHeightFn } from './terrain/farland.ts';
import { damLandscape } from './terrain/downriver.ts';
import { gridBounds } from '../core/world/valley.ts';
import { armGround } from './terrain/groundmaterial.ts';
import { buildGround, meshHeightFn } from './terrain/groundmesh.ts';
import { analyseGrid, bakeSplat } from './terrain/splat.ts';
import { buildTracks } from './terrain/tracks.ts';
import { buildWater } from './water.ts';

/**
 * Step generator: ground, far terrain, tread marks, roads, water and clutter for one map, looked at through `look`
 * (render/look.ts). env: shared uniforms { gEnv, gSnowCol, gSkyRefl } the renderer animates (wetness, snow, rain, time, sky
 * reflection colour). Dispose the previous map's terrain first: both use the same materials.
 */
export function* buildTerrain(ctx: RenderContext, worldMap: GameMap, arena: Arena, look: ResolvedLook, env: GroundUniforms) {
  const { THREE } = ctx;
  const map = yield* damLandscape(worldMap);
  const group = new THREE.Group();
  group.name = 'terrain';
  const grid = map.height;
  const hAt = (posX: number, posY: number) => groundAt(map, posX, posY);
  const sAt = (posX: number, posY: number) => surfaceAt(map, posX, posY);
  const pal = surfacePalette(look);
  const fields = yield* part(analyseGrid(map, look.B.scorch > 0), 0, 0.15);
  const splat = yield* part(bakeSplat(THREE, map, fields, pal, look, ctx.quality), 0.15, 0.55);
  const texSet = ctx.textures?.ground?.() || null;
  const ground = yield* part(
    buildGround(ctx, grid, hAt, armGround(ctx, texSet, splat, pal, env, map.growth && look.B.growth, !map.outflow, look.snowy && !look.B.quarry && !map.pall)),
    0.55, 0.75
  );
  group.add(ground);
  const standAt = (posX: number, posY: number) => (map.decks && deckOver(map.decks, posX, posY) ? heightAt(map, posX, posY) : map.breaches ? onSlabs(map.breaches, posX, posY, landAt(posX, posY)) : landAt(posX, posY));
  let regraded = map.regraded?.length ?? 0;
  const farH = farHeightFn(grid, hAt, look, map);
  const far = yield* part(buildFarTerrain(ctx, map, hAt, farH, pal, look, texSet), 0.75, 0.82), { x0, y0, x1, y1 } = gridBounds(grid);
  const landAt = (posX: number, posY: number) => (posX < x0 || posY < y0 || posX > x1 || posY > y1 ? far.userData.heightAt : farH)(posX, posY);
  group.add(far);
  group.add(yield* buildTracks(ctx, map, arena, sAt));
  yield;
  const onMesh = meshHeightFn(grid, hAt, ctx.quality.terrainCell);
  const roads = yield* part(
    buildRoads(ctx, map.roads || [], { hAt: (posX: number, posY: number) => Math.max(hAt(posX, posY), onMesh(posX, posY)), sAt, env, texSet, arena, broken: (posX: number, posY: number) => isBroken(map.breaches, posX, posY) }),
    0.82, 0.92
  );
  group.add(roads);
  const water = yield* buildWater(ctx, map, { hAt, sAt, env, look });
  group.add(water.group);
  yield 0.95;
  const clutter = yield* part(buildClutter(ctx, map, { hAt, sAt, look, env, rowAt: (posX: number, posY: number) => surfaceAt({ surface: fields.rows }, posX, posY) }), 0.95, 1);
  group.add(clutter.group);
  return {
    group,
    /** Height of the ground anywhere, out to the horizon as it is drawn there. */
    heightAt: map.decks || map.crown ? standAt : landAt,
    /** The land beyond the battlefield, for the sky's distant settlement: centre, half diagonal, far terrain height. */
    horizon: { centre: [x0 + (x1 - x0) / 2, y0 + (y1 - y0) / 2], radius: Math.hypot(x1 - x0, y1 - y0) / 2, heightAt: farH },
    lit: water.lit,
    /** Animate water and recycle clutter around the camera position (three.js space). */
    update(time: number, cam: Three.Vector3) {
      const changes = map.regraded;
      if (changes) {
        for (; regraded < changes.length; regraded++) {
          ground.regrade(changes[regraded]);
          roads.regrade(changes[regraded]);
        }
      }
      water.update(time, cam);
      clutter.update(cam);
    },
    dispose() {
      for (const texture of splat.textures) texture.dispose();
      clutter.dispose();
      disposeTree(group);
    },
  };
}

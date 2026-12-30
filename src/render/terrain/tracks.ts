import * as swatch from '../../theme/materials.ts';
import type { RenderContext, HeightAt } from '../types.ts';
import type { Arena } from '../../core/math.ts';
import type { GameMap } from '../../sim/terrain.ts';
import { RENDER, SURFACE_ID } from '../../config/index.ts';
import { createRng } from '../../core/rng.ts';
import { overlapsObstacle } from '../../sim/terrain.ts';
import { WATERY } from './splat.ts';

/** Wandering tread marks across the arena (stop at obstacles, water and the arena edge). Yields per track. */
export function* buildTracks(ctx: RenderContext, map: GameMap, arena: Arena, sAt: HeightAt) {
  const { THREE, heightAt, materials } = ctx;
  const tracks = RENDER.terrain.tracks, rnd = createRng((map.seed ?? 1) * 7 + 3);
  const pos = [], uv = [], index = [];
  const ok = (posX: number, posY: number) => posX > 0 && posY > 0 && posX < arena.w && posY < arena.h && !overlapsObstacle(map, posX, posY, tracks.width)
    && !WATERY.has(sAt(posX, posY)) && sAt(posX, posY) !== SURFACE_ID.bridge;
  for (let progress = 0; progress < tracks.count; progress++) {
    yield;
    let posX = rnd.range(0, arena.w), posY = rnd.range(0, arena.h), angle = rnd.range(0, Math.PI * 2), across = 0, open = false;
    const steps = Math.round(rnd.range(tracks.length[0], tracks.length[1]) / tracks.segment);
    for (let localIndex = 0; localIndex < steps && ok(posX, posY); localIndex++) {
      const base = pos.length / 3, nx = -Math.sin(angle), ny = Math.cos(angle), hw = tracks.width + tracks.gap / 2;
      for (const side of [-1, 1]) {
        const px = posX + nx * hw * side, py = posY + ny * hw * side;
        pos.push(px, heightAt(px, py) + tracks.lift, py);
        uv.push(side < 0 ? 0 : 1, across);
      }
      if (open) index.push(base - 2, base, base - 1, base - 1, base, base + 1);
      open = true;
      angle += rnd.range(-tracks.turn, tracks.turn);
      posX += Math.cos(angle) * tracks.segment;
      posY += Math.sin(angle) * tracks.segment;
      across += tracks.segment / (tracks.width * 2 + tracks.gap) / 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = materials.keep('tracks', () => new THREE.MeshStandardMaterial({ color: swatch.white, map: materials.textures.tread, roughness: 1,
    transparent: true, opacity: tracks.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = -2;
  mesh.name = 'tracks';
  return mesh;
}

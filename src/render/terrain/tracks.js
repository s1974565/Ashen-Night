import { RENDER, SURFACE_ID } from '../../config/index.js';
import { createRng } from '../../core/rng.js';
import { overlapsObstacle } from '../../sim/terrain.js';
import { WATERY } from './splat.js';

/** Wandering tread marks across the arena (stop at obstacles, water and the arena edge). Yields per track. */
export function* buildTracks(ctx, map, arena, sAt) {
  const { THREE, heightAt, materials } = ctx;
  const R = RENDER.terrain.tracks, rnd = createRng((map.seed ?? 1) * 7 + 3);
  const pos = [], uv = [], index = [];
  const ok = (x, y) => x > 0 && y > 0 && x < arena.w && y < arena.h && !overlapsObstacle(map, x, y, R.width)
    && !WATERY.has(sAt(x, y)) && sAt(x, y) !== SURFACE_ID.bridge;
  for (let t = 0; t < R.count; t++) {
    yield;
    let x = rnd.range(0, arena.w), y = rnd.range(0, arena.h), a = rnd.range(0, Math.PI * 2), v = 0, open = false;
    const steps = Math.round(rnd.range(R.length[0], R.length[1]) / R.segment);
    for (let i = 0; i < steps && ok(x, y); i++) {
      const base = pos.length / 3, nx = -Math.sin(a), ny = Math.cos(a), hw = R.width + R.gap / 2;
      for (const s of [-1, 1]) {
        const px = x + nx * hw * s, py = y + ny * hw * s;
        pos.push(px, heightAt(px, py) + R.lift, py);
        uv.push(s < 0 ? 0 : 1, v);
      }
      if (open) index.push(base - 2, base, base - 1, base - 1, base, base + 1);
      open = true;
      a += rnd.range(-R.turn, R.turn);
      x += Math.cos(a) * R.segment;
      y += Math.sin(a) * R.segment;
      v += R.segment / (R.width * 2 + R.gap) / 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = materials.keep('tracks', () => new THREE.MeshStandardMaterial({ color: 0xffffff, map: materials.textures.tread, roughness: 1,
    transparent: true, opacity: R.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = -2;
  mesh.name = 'tracks';
  return mesh;
}

// The splatted ground mesh over the height grid: chunks with LOD levels and skirts.
import { RENDER } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { chunkLayout } from './grid.js';

const T = RENDER.terrain;

/** The splatted ground over the whole height grid, split into chunks; each chunk carries LOD levels when the quality allows. Yields per level. */
export function* buildGround(ctx, grid, hAt, material) {
  const { THREE, quality: Q } = ctx;
  const group = new THREE.Group();
  group.name = 'ground';
  const { x0, y0, nx, ny, w, h } = chunkLayout(grid), laid = [];
  /** The heights in this box have changed (map.regraded): lay the chunks over it anew. */
  group.regrade = (box) => {
    for (const { b, cell, geo } of laid) {
      if (b.x1 < box.x0 || b.x0 > box.x1 || b.y1 < box.y0 || b.y0 > box.y1) continue;
      const fresh = chunkGeometry(THREE, b, cell, hAt, grid.cell);
      for (const name of ['position', 'normal']) { geo.attributes[name].array.set(fresh.attributes[name].array); geo.attributes[name].needsUpdate = true; }
      fresh.dispose();
    }
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const b = { x0: x0 + i * w, y0: y0 + j * h, x1: x0 + (i + 1) * w, y1: y0 + (j + 1) * h };
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    const levels = [];
    for (let l = 0; l <= (Q.lod || 0); l++) {
      const cell = Q.terrainCell * 2 ** l, geo = chunkGeometry(THREE, b, cell, hAt, grid.cell);
      levels.push(geo);
      laid.push({ b, cell, geo });
      yield (j * nx + i) / (nx * ny);
    }
    if (levels.length === 1) {
      const mesh = new THREE.Mesh(levels[0], material);
      mesh.receiveShadow = true;
      group.add(mesh);
      continue;
    }
    const lod = new THREE.LOD();
    lod.position.set(cx, hAt(cx, cy), cy);
    levels.forEach((geo, l) => {
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      mesh.position.copy(lod.position).negate();
      lod.addLevel(mesh, l === 0 ? 0 : T.lodDist[l - 1]);
    });
    group.add(lod);
  }
  return group;
}

/**
 * Height of the drawn ground (the finest LOD's triangles, laid out exactly as buildGround/chunkGeometry do) at (x, y). Decals
 * placed on max(true height, this) never sink under a triangle that cuts above the true surface in a hollow.
 */
export function meshHeightFn(grid, hAt, cell) {
  const { x0, y0, nx, ny, w: cw, h: ch } = chunkLayout(grid);
  const kx = Math.max(1, Math.round(cw / cell)), ky = Math.max(1, Math.round(ch / cell)), sx = cw / kx, sy = ch / ky;
  return (x, y) => {
    const ci = clamp(Math.floor((x - x0) / cw), 0, nx - 1), cj = clamp(Math.floor((y - y0) / ch), 0, ny - 1);
    const bx = x0 + ci * cw, by = y0 + cj * ch;
    const k = clamp(Math.floor((x - bx) / sx), 0, kx - 1), j = clamp(Math.floor((y - by) / sy), 0, ky - 1);
    const u = clamp((x - bx) / sx - k, 0, 1), v = clamp((y - by) / sy - j, 0, 1);
    const ax = bx + k * sx, ay = by + j * sy;
    const h00 = hAt(ax, ay), h10 = hAt(ax + sx, ay), h01 = hAt(ax, ay + sy), h11 = hAt(ax + sx, ay + sy);
    // triangles (00, 01, 10) and (10, 01, 11), split along the 10-01 diagonal
    return u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  };
}

/**
 * One chunk (bounds b) at a grid spacing: vertices in world space, normals from height differences over ±e, skirts on all four
 * sides.
 */
function chunkGeometry(THREE, b, cell, hAt, e) {
  const nx = Math.max(1, Math.round((b.x1 - b.x0) / cell)), ny = Math.max(1, Math.round((b.y1 - b.y0) / cell));
  const sx = (b.x1 - b.x0) / nx, sy = (b.y1 - b.y0) / ny;
  const perim = 2 * (nx + ny);
  const count = (nx + 1) * (ny + 1) + perim;
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const put = (i, x, y, z) => {
    pos[i * 3] = x; pos[i * 3 + 1] = z; pos[i * 3 + 2] = y;
    const dx = (hAt(x + e, y) - hAt(x - e, y)) / (2 * e), dy = (hAt(x, y + e) - hAt(x, y - e)) / (2 * e);
    const l = Math.hypot(dx, 1, dy);
    nrm[i * 3] = -dx / l; nrm[i * 3 + 1] = 1 / l; nrm[i * 3 + 2] = -dy / l;
    uv[i * 2] = x / T.detailRepeat; uv[i * 2 + 1] = y / T.detailRepeat;
  };
  for (let j = 0, i = 0; j <= ny; j++) for (let k = 0; k <= nx; k++, i++) {
    const x = b.x0 + k * sx, y = b.y0 + j * sy;
    put(i, x, y, hAt(x, y));
  }
  const index = [];
  for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
    const a = j * (nx + 1) + k, c = a + nx + 1;
    index.push(a, c, a + 1, a + 1, c, c + 1);
  }
  // skirt: the perimeter walked once, each vertex copied down; both windings so it shows from either side
  const ring = [];
  for (let k = 0; k < nx; k++) ring.push(k);
  for (let j = 0; j < ny; j++) ring.push(j * (nx + 1) + nx);
  for (let k = nx; k > 0; k--) ring.push(ny * (nx + 1) + k);
  for (let j = ny; j > 0; j--) ring.push(j * (nx + 1));
  const base = (nx + 1) * (ny + 1);
  ring.forEach((v, n) => {
    const i = base + n;
    pos[i * 3] = pos[v * 3]; pos[i * 3 + 1] = pos[v * 3 + 1] - T.skirt; pos[i * 3 + 2] = pos[v * 3 + 2];
    nrm.copyWithin(i * 3, v * 3, v * 3 + 3);
    uv.copyWithin(i * 2, v * 2, v * 2 + 2);
  });
  for (let n = 0; n < ring.length; n++) {
    const a = ring[n], b2 = ring[(n + 1) % ring.length], sa = base + n, sb = base + ((n + 1) % ring.length);
    index.push(a, sa, b2, b2, sa, sb, a, b2, sa, b2, sb, sa);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

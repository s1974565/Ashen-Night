import type * as Three from 'three';
import type { RenderContext, HeightAt } from '../types.ts';
import type { Grid, Box } from '../../sim/terrain.ts';
// The splatted ground mesh over the height grid: chunks with LOD levels and skirts.
import { RENDER } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { gridBounds } from '../../core/world/valley.ts';

const terrain = RENDER.terrain;

/** Ground chunks over a height grid: nx × ny of them, each w × h units from (x0, y0). */
function chunkLayout(grid: Grid) {
  const { x0, y0, x1, y1 } = gridBounds(grid);
  const nx = Math.max(1, Math.round((x1 - x0) / terrain.chunk)), ny = Math.max(1, Math.round((y1 - y0) / terrain.chunk));
  return { x0, y0, nx, ny, w: (x1 - x0) / nx, h: (y1 - y0) / ny };
}

/** The splatted ground over the whole height grid, split into chunks; each chunk carries LOD levels when the quality allows. Yields per level. */
export function* buildGround(ctx: RenderContext, grid: Grid, hAt: HeightAt, material: Three.Material) {
  const { THREE, quality } = ctx;
  const group = new THREE.Group();
  group.name = 'ground';
  const { x0, y0, nx, ny, w: width, h: height } = chunkLayout(grid);
  const laid: ReturnType<typeof chunkGeometry>[] = [];
  /** The heights in this box have changed (map.regraded): lay the chunks over it anew. */
  const regrade = (box: Box) => {
    for (const { bounds, refresh } of laid) {
      if (bounds.x1 < box.x0 || bounds.x0 > box.x1 || bounds.y1 < box.y0 || bounds.y0 > box.y1) continue;
      refresh();
    }
  };
  for (let row = 0; row < ny; row++) for (let column = 0; column < nx; column++) {
    const bounds = { x0: x0 + column * width, y0: y0 + row * height, x1: x0 + (column + 1) * width, y1: y0 + (row + 1) * height };
    const cx = (bounds.x0 + bounds.x1) / 2, cy = (bounds.y0 + bounds.y1) / 2;
    const levels = [];
    for (let level = 0; level <= (quality.lod || 0); level++) {
      const chunk = chunkGeometry(THREE, bounds, quality.terrainCell * 2 ** level, hAt, grid.cell);
      levels.push(chunk.geometry);
      laid.push(chunk);
      yield (row * nx + column) / (nx * ny);
    }
    if (levels.length === 1) {
      const mesh = new THREE.Mesh(levels[0], material);
      mesh.receiveShadow = true;
      group.add(mesh);
      continue;
    }
    const lod = new THREE.LOD();
    lod.position.set(cx, hAt(cx, cy), cy);
    levels.forEach((geo, level) => {
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      mesh.position.copy(lod.position).negate();
      lod.addLevel(mesh, level === 0 ? 0 : terrain.lodDist[level - 1]);
    });
    group.add(lod);
  }
  return Object.assign(group, { regrade });
}

/**
 * Height of the drawn ground (the finest LOD's triangles, laid out exactly as buildGround/chunkGeometry do) at (x, y). Decals
 * placed on max(true height, this) never sink under a triangle that cuts above the true surface in a hollow.
 */
export function meshHeightFn(grid: Grid, hAt: HeightAt, cell: number) {
  const { x0, y0, nx, ny, w: cw, h: ch } = chunkLayout(grid);
  const kx = Math.max(1, Math.round(cw / cell)), ky = Math.max(1, Math.round(ch / cell)), sx = cw / kx, sy = ch / ky;
  return (posX: number, posY: number) => {
    const ci = clamp(Math.floor((posX - x0) / cw), 0, nx - 1), cj = clamp(Math.floor((posY - y0) / ch), 0, ny - 1);
    const bx = x0 + ci * cw, by = y0 + cj * ch;
    const column = clamp(Math.floor((posX - bx) / sx), 0, kx - 1), row = clamp(Math.floor((posY - by) / sy), 0, ky - 1);
    const weightX = clamp((posX - bx) / sx - column, 0, 1), weightY = clamp((posY - by) / sy - row, 0, 1);
    const ax = bx + column * sx, ay = by + row * sy;
    const h00 = hAt(ax, ay), h10 = hAt(ax + sx, ay), h01 = hAt(ax, ay + sy), h11 = hAt(ax + sx, ay + sy);
    // triangles (00, 01, 10) and (10, 01, 11), split along the 10-01 diagonal
    return weightX + weightY <= 1 ? h00 + (h10 - h00) * weightX + (h01 - h00) * weightY : h11 + (h01 - h11) * (1 - weightX) + (h10 - h11) * (1 - weightY);
  };
}

/** Only the heights and normals change during regrading. Keep the same buffers, topology, UVs and LOD bounds. */
function chunkGeometry(THREE: typeof Three, bounds: Box, cell: number, heightAt: HeightAt, sampleStep: number) {
  const nx = Math.max(1, Math.round((bounds.x1 - bounds.x0) / cell)), ny = Math.max(1, Math.round((bounds.y1 - bounds.y0) / cell));
  const sx = (bounds.x1 - bounds.x0) / nx, sy = (bounds.y1 - bounds.y0) / ny;
  const base = (nx + 1) * (ny + 1), count = base + 2 * (nx + ny);
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), uv = new Float32Array(count * 2);

  // Walk the perimeter once. Each edge vertex has a copy below it to hide cracks between LODs.
  const ring: number[] = [];
  for (let column = 0; column < nx; column++) ring.push(column);
  for (let row = 0; row < ny; row++) ring.push(row * (nx + 1) + nx);
  for (let column = nx; column > 0; column--) ring.push(ny * (nx + 1) + column);
  for (let row = ny; row > 0; row--) ring.push(row * (nx + 1));

  function sample(initial: boolean) {
    for (let row = 0, vertex = 0; row <= ny; row++) for (let column = 0; column <= nx; column++, vertex++) {
      const worldX = bounds.x0 + column * sx, worldY = bounds.y0 + row * sy, offset = vertex * 3;
      positions[offset + 1] = heightAt(worldX, worldY);
      const dx = (heightAt(worldX + sampleStep, worldY) - heightAt(worldX - sampleStep, worldY)) / (2 * sampleStep);
      const dy = (heightAt(worldX, worldY + sampleStep) - heightAt(worldX, worldY - sampleStep)) / (2 * sampleStep);
      const length = Math.hypot(dx, 1, dy);
      normals[offset] = -dx / length; normals[offset + 1] = 1 / length; normals[offset + 2] = -dy / length;
      if (initial) {
        positions[offset] = worldX; positions[offset + 2] = worldY;
        uv[vertex * 2] = worldX / terrain.detailRepeat; uv[vertex * 2 + 1] = worldY / terrain.detailRepeat;
      }
    }
    for (let edge = 0; edge < ring.length; edge++) {
      const top = ring[edge], bottom = base + edge;
      positions[bottom * 3 + 1] = positions[top * 3 + 1] - terrain.skirt;
      normals.copyWithin(bottom * 3, top * 3, top * 3 + 3);
      if (initial) {
        positions[bottom * 3] = positions[top * 3]; positions[bottom * 3 + 2] = positions[top * 3 + 2];
        uv.copyWithin(bottom * 2, top * 2, top * 2 + 2);
      }
    }
  }

  sample(true);
  const index = [];
  for (let row = 0; row < ny; row++) for (let column = 0; column < nx; column++) {
    const top = row * (nx + 1) + column, bottom = top + nx + 1;
    index.push(top, bottom, top + 1, top + 1, bottom, bottom + 1);
  }
  for (let edge = 0; edge < ring.length; edge++) {
    const next = (edge + 1) % ring.length, from = ring[edge], to = ring[next], lowFrom = base + edge, lowTo = base + next;
    index.push(from, lowFrom, to, to, lowFrom, lowTo, from, to, lowFrom, to, lowTo, lowFrom);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return {
    bounds, geometry,
    refresh() {
      sample(false);
      geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
    },
  };
}

import type { GameMap, Obstacle, ObstacleIndex } from './types.ts';
// The obstacle index: every obstacle owns a slot in a flat typed-array geometry table and is registered in a bucket index (CSR
// with live counts), so lookups stay O(1) and a destroyed obstacle leaves its buckets without a rebuild. Obstacle ids are stable
// and never reused.
import { MAP_RULES } from '../../config/index.ts';
import { shapeDist } from '../../core/geom.ts';

export const GEOMETRY_STRIDE = 9; // geometry stride: x, y, cos, sin, hw, hh, r (circle radius, 0 for boxes), blocksShots, height

// ---------- geometry ----------

export const geoDist = (geometry: Float64Array, index: number, positionX: number, positionY: number) => shapeDist(
  geometry[index], geometry[index + 1], geometry[index + 2], geometry[index + 3], geometry[index + 4],
  geometry[index + 5], geometry[index + 6], positionX, positionY
);

/** Half extents of the axis-aligned box around geometry slot i. */
export function geoExtents(geometry: Float64Array, index: number) {
  if (geometry[index + 6] > 0) return [geometry[index + 6], geometry[index + 6]];
  const column = Math.abs(geometry[index + 2]), slot = Math.abs(geometry[index + 3]);
  return [column * geometry[index + 4] + slot * geometry[index + 5], slot * geometry[index + 4] + column * geometry[index + 5]];
}

const SPAN = [0, 0]; // segSpan's answer (reused)

/** The part [from, to] of segment (x0,y0)-(x1,y1), as shares of it, that lies over obstacle i, or null. Box: slab clip in local space. */
export function segSpan(geometry: Float64Array, index: number, x0: number, y0: number, x1: number, y1: number) {
  const ox = geometry[index], oy = geometry[index + 1], row = geometry[index + 6];
  let t0 = 0, t1 = 1;
  if (row > 0) {
    const dx = x1 - x0, dy = y1 - y0, fx = x0 - ox, fy = y0 - oy, angle = dx * dx + dy * dy, other = fx * dx + fy * dy, column = fx * fx + fy * fy - row * row;
    if (angle < 1e-9) return column <= 0 ? span(0, 1) : null;
    const candidate = other * other - angle * column;
    if (candidate < 0) return null;
    t0 = Math.max(0, (-other - Math.sqrt(candidate)) / angle);
    t1 = Math.min(1, (-other + Math.sqrt(candidate)) / angle);
    return t0 > t1 ? null : span(t0, t1);
  }
  const column = geometry[index + 2], slot = geometry[index + 3], hw = geometry[index + 4], hh = geometry[index + 5];
  const ax = (x0 - ox) * column + (y0 - oy) * slot, ay = (y0 - oy) * column - (x0 - ox) * slot;
  const dx = (x1 - x0) * column + (y1 - y0) * slot, dy = (y1 - y0) * column - (x1 - x0) * slot;
  return boxSpan(ax, ay, dx, dy, hw, hh);
}

/** As segSpan for a box centred at the origin, in its local axes. */
export function boxSpan(ax: number, ay: number, dx: number, dy: number, hw: number, hh: number) {
  let t0 = 0, t1 = 1;
  for (let bucketIndex = 0; bucketIndex < 2; bucketIndex++) {
    const point = bucketIndex ? ay : ax, distance = bucketIndex ? dy : dx, end = bucketIndex ? hh : hw;
    if (Math.abs(distance) < 1e-9) {
      if (point < -end || point > end) return null;
      continue;
    }
    const ta = (-end - point) / distance, tb = (end - point) / distance;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 > t1) return null;
  }
  return span(t0, t1);
}

function span(from: number, to: number) {
  SPAN[0] = from;
  SPAN[1] = to;
  return SPAN;
}

// ---------- obstacle index ----------

/** Give every obstacle without a usable id a fresh one (existing ids are kept; duplicates get new ones). */
function ensureIds(obs: Obstacle[]) {
  let next = obs.reduce((middle, obstacle) => (Number.isInteger(obstacle.id) && obstacle.id >= middle ? obstacle.id + 1 : middle), 0);
  const seen = new Set();
  for (const obstacle of obs) {
    if (!Number.isInteger(obstacle.id) || seen.has(obstacle.id)) obstacle.id = next++;
    seen.add(obstacle.id);
  }
}

/** Bucket rectangle [c0, r0, c1, r1] covered by geometry slot `slot` grown by the index pad. */
function slotSpan(obstacleIndex: Pick<ObstacleIndex, 'geo' | 'pad' | 'cell' | 'cols' | 'rows' | 'x0' | 'y0'>, slot: number) {
  const index = slot * GEOMETRY_STRIDE, [ex, ey] = geoExtents(obstacleIndex.geo, index), padding = obstacleIndex.pad, cell = obstacleIndex.cell;
  return [Math.max(0, Math.floor((obstacleIndex.geo[index] - ex - padding - obstacleIndex.x0) / cell)), Math.max(0, Math.floor((obstacleIndex.geo[index + 1] - ey - padding - obstacleIndex.y0) / cell)),
    Math.min(obstacleIndex.cols - 1, Math.floor((obstacleIndex.geo[index] + ex + padding - obstacleIndex.x0) / cell)), Math.min(
      obstacleIndex.rows - 1, Math.floor((obstacleIndex.geo[index + 1] + ey + padding - obstacleIndex.y0) / cell)
    )];
}

/** Build the geometry table and bucket index for map.obstacles (slots follow array order; ids are left alone). */
export function indexObstacles(map: Omit<GameMap, 'index'>): GameMap {
  const obs = map.obstacles;
  ensureIds(obs);
  const { indexCell: cell, indexPad: pad } = MAP_RULES;
  const geo = new Float64Array(obs.length * GEOMETRY_STRIDE);
  let minX = 0, minY = 0, maxX = map.arena.w, maxY = map.arena.h;
  obs.forEach((obstacle, index) => {
    const box = obstacle.shape === 'box', rot = obstacle.rot || 0;
    geo.set([obstacle.x, obstacle.y, box ? Math.cos(rot) : 1, box ? Math.sin(rot) : 0, box ? obstacle.hw : 0, box ? obstacle.hh : 0, box ? 0 : obstacle.r,
      obstacle.blocksShots ? 1 : 0, obstacle.height ?? 0], index * GEOMETRY_STRIDE);
    const [ex, ey] = geoExtents(geo, index * GEOMETRY_STRIDE);
    minX = Math.min(minX, obstacle.x - ex); maxX = Math.max(maxX, obstacle.x + ex);
    minY = Math.min(minY, obstacle.y - ey); maxY = Math.max(maxY, obstacle.y + ey);
  });
  const x0 = minX - pad, y0 = minY - pad;
  const cols = Math.ceil((maxX + pad - x0) / cell), rows = Math.ceil((maxY + pad - y0) / cell);
  const layout = { geo, cell, pad, x0, y0, cols, rows };
  const start = new Int32Array(cols * rows + 1), count = new Int32Array(cols * rows);
  const each = (visit: (bucket: number, slot: number) => void) => {
    for (let slot = 0; slot < obs.length; slot++) {
      const [c0, r0, c1, r1] = slotSpan(layout, slot);
      for (let row = r0; row <= r1; row++) for (let column = c0; column <= c1; column++) visit(row * cols + column, slot);
    }
  };
  each((bucketIndex) => count[bucketIndex]++);
  for (let bucketIndex = 0; bucketIndex < cols * rows; bucketIndex++) start[bucketIndex + 1] = start[bucketIndex] + count[bucketIndex];
  const items = new Int32Array(start[cols * rows]);
  count.fill(0);
  each((bucketIndex, slot) => { items[start[bucketIndex] + count[bucketIndex]++] = slot; });
  const index: ObstacleIndex = { ...layout, start, count, items, objs: obs.slice(), slotOf: new Map(obs.map((obstacle, slot) => [obstacle.id, slot])),
    alive: new Uint8Array(obs.length).fill(1), stamp: new Uint32Array(obs.length), scratch: new Int32Array(obs.length), tick: 0, log: [] };
  return Object.assign(map, { index });
}

/** Take slot `slot` out of the index (its buckets drop it by swap-with-last) and log its footprint for nav. */
export function unindex(obstacleIndex: ObstacleIndex, slot: number) {
  const [c0, r0, c1, r1] = slotSpan(obstacleIndex, slot);
  for (let row = r0; row <= r1; row++) {
    for (let column = c0; column <= c1; column++) {
      const bucketIndex = row * obstacleIndex.cols + column, otherSlot = obstacleIndex.start[bucketIndex], end = otherSlot + obstacleIndex.count[bucketIndex] - 1;
      for (let offset = otherSlot; offset <= end; offset++) if (obstacleIndex.items[offset] === slot) { obstacleIndex.items[offset] = obstacleIndex.items[end]; obstacleIndex.count[bucketIndex]--; break; }
    }
  }
  obstacleIndex.alive[slot] = 0;
  const index = slot * GEOMETRY_STRIDE, [ex, ey] = geoExtents(obstacleIndex.geo, index);
  obstacleIndex.log.push(obstacleIndex.geo[index] - ex, obstacleIndex.geo[index + 1] - ey, obstacleIndex.geo[index] + ex, obstacleIndex.geo[index + 1] + ey);
}

/** Put slot `slot` back in: the buckets still have the room it had. Logged for nav like its removal. */
export function reindex(obstacleIndex: ObstacleIndex, slot: number) {
  const [c0, r0, c1, r1] = slotSpan(obstacleIndex, slot);
  for (let row = r0; row <= r1; row++) {
    for (let column = c0; column <= c1; column++) {
      const bucketIndex = row * obstacleIndex.cols + column;
      obstacleIndex.items[obstacleIndex.start[bucketIndex] + obstacleIndex.count[bucketIndex]++] = slot;
    }
  }
  obstacleIndex.alive[slot] = 1;
  const index = slot * GEOMETRY_STRIDE, [ex, ey] = geoExtents(obstacleIndex.geo, index);
  obstacleIndex.log.push(obstacleIndex.geo[index] - ex, obstacleIndex.geo[index + 1] - ey, obstacleIndex.geo[index] + ex, obstacleIndex.geo[index + 1] + ey);
}

/** Bucket key containing (x, y), or -1 outside the indexed area. */
export function bucket(obstacleIndex: ObstacleIndex, positionX: number, positionY: number) {
  const column = Math.floor((positionX - obstacleIndex.x0) / obstacleIndex.cell), row = Math.floor((positionY - obstacleIndex.y0) / obstacleIndex.cell);
  return column < 0 || row < 0 || column >= obstacleIndex.cols || row >= obstacleIndex.rows ? -1 : row * obstacleIndex.cols + column;
}

/** Collect the live slots registered in buckets overlapping the rectangle into ix.scratch (deduplicated); returns the count. */
export function gather(obstacleIndex: ObstacleIndex, x0: number, y0: number, x1: number, y1: number) {
  const tick = ++obstacleIndex.tick, cell = obstacleIndex.cell;
  const c0 = Math.max(0, Math.floor((x0 - obstacleIndex.x0) / cell)), c1 = Math.min(obstacleIndex.cols - 1, Math.floor((x1 - obstacleIndex.x0) / cell));
  const r0 = Math.max(0, Math.floor((y0 - obstacleIndex.y0) / cell)), r1 = Math.min(obstacleIndex.rows - 1, Math.floor((y1 - obstacleIndex.y0) / cell));
  let count = 0;
  for (let row = r0; row <= r1; row++) {
    for (let column = c0; column <= c1; column++) {
      const bucketIndex = row * obstacleIndex.cols + column;
      for (let offset = obstacleIndex.start[bucketIndex], index = offset + obstacleIndex.count[bucketIndex]; offset < index; offset++) {
        const item = obstacleIndex.items[offset];
        if (obstacleIndex.stamp[item] !== tick) { obstacleIndex.stamp[item] = tick; obstacleIndex.scratch[count++] = item; }
      }
    }
  }
  return count;
}

// Reuse the range so hot queries allocate nothing. The returned list belongs to the map.
export const CANDIDATES = { lo: 0, hi: 0 };

/** Set CANDIDATES to the slots that could touch a circle (x, y, r): one bucket when r <= pad, else a bucket rectangle. */
export function candidates(map: GameMap, positionX: number, positionY: number, radius: number) {
  const obstacleIndex = map.index;
  if (radius > obstacleIndex.pad) {
    CANDIDATES.lo = 0;
    CANDIDATES.hi = gather(obstacleIndex, positionX - radius, positionY - radius, positionX + radius, positionY + radius);
    return obstacleIndex.scratch;
  }
  const bucketIndex = bucket(obstacleIndex, positionX, positionY);
  CANDIDATES.lo = bucketIndex < 0 ? 0 : obstacleIndex.start[bucketIndex];
  CANDIDATES.hi = bucketIndex < 0 ? 0 : obstacleIndex.start[bucketIndex] + obstacleIndex.count[bucketIndex];
  return obstacleIndex.items;
}

/** Live obstacles whose footprint lies within r of (x, y), with their footprint distances (re-entrant: copies first). */
export function nearList(map: GameMap, positionX: number, positionY: number, radius: number) {
  const obstacleIndex = map.index, geometry = obstacleIndex.geo;
  const count = gather(obstacleIndex, positionX - radius, positionY - radius, positionX + radius, positionY + radius);
  const out = [];
  for (let offset = 0; offset < count; offset++) {
    const slot = obstacleIndex.scratch[offset], distance = geoDist(geometry, slot * GEOMETRY_STRIDE, positionX, positionY);
    if (distance <= radius) out.push(obstacleIndex.objs[slot], Math.max(0, distance));
  }
  return out;
}

/** The live obstacle with this id, or null (destroyed or unknown). */
export function obstacleById(map: GameMap, id: number) {
  const obstacleIndex = map.index, slot = obstacleIndex.slotOf.get(id);
  return slot !== undefined && obstacleIndex.alive[slot] ? obstacleIndex.objs[slot] : null;
}

/** Visit the footprints (AABB x0, y0, x1, y1) of obstacles removed since `cursor`; returns the new cursor (nav patches its grid). */
export function changesSince(map: GameMap, cursor: number, fn: (x0: number, y0: number, x1: number, y1: number) => void) {
  const log = map.index.log;
  for (let offset = cursor; offset < log.length; offset += 4) fn(log[offset], log[offset + 1], log[offset + 2], log[offset + 3]);
  return log.length;
}

/** Call fn(obstacle, footprintDistance) for every live obstacle within r of (x, y). fn may destroy obstacles. */
export function obstaclesNear(map: GameMap, positionX: number, positionY: number, radius: number, fn: (obstacle: Obstacle, distance: number) => void) {
  const list = nearList(map, positionX, positionY, radius);
  for (let offset = 0; offset < list.length; offset += 2) {
    const obstacle = list[offset], distance = list[offset + 1];
    if (typeof obstacle !== 'number' && typeof distance === 'number') fn(obstacle, distance);
  }
}

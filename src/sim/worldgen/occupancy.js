// Where obstacles already stand: a bucket hash of the placed ones for neighbourhood queries (the generation context holds it, place.js fills it).
import { WORLDGEN } from '../../config/worldgen.js';
import { extents } from '../../core/geom.js';

/** Bucket hash of placed obstacles for neighbourhood queries. */
export function createOccupancy(cell = WORLDGEN.occCell) {
  return { cell, buckets: new Map(), tick: 0 };
}

const key = (c, r) => (c + 4096) * 8192 + (r + 4096);

/** Buckets that o's box grown by pad covers: [first column, first row, last column, last row]. */
function occSpan(occ, o, pad) {
  const [ex, ey] = extents(o);
  return [Math.floor((o.x - ex - pad) / occ.cell), Math.floor((o.y - ey - pad) / occ.cell),
    Math.floor((o.x + ex + pad) / occ.cell), Math.floor((o.y + ey + pad) / occ.cell)];
}

/** Register an obstacle in the occupancy hash. */
export function occInsert(occ, o) {
  const [c0, r0, c1, r1] = occSpan(occ, o, 0);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const k = key(c, r);
      let b = occ.buckets.get(k);
      if (!b) occ.buckets.set(k, (b = []));
      b.push(o);
    }
  }
}

/** Call fn(p) once for each placed obstacle whose bucket overlaps o's box grown by pad; stops when fn returns true. */
export function occNear(occ, o, pad, fn) {
  const [c0, r0, c1, r1] = occSpan(occ, o, pad), tick = ++occ.tick;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const b = occ.buckets.get(key(c, r));
      if (!b) continue;
      for (const p of b) {
        if (p._tick === tick) continue;
        p._tick = tick;
        if (fn(p)) return true;
      }
    }
  }
  return false;
}

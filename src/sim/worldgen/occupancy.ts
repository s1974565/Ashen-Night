import type { Occupancy, Scenery, Shape } from './types.ts';
// Where obstacles already stand: a bucket hash of the placed ones for neighbourhood queries (the generation context holds it, place.ts fills it).
import { WORLDGEN } from '../../config/world/worldgen.ts';
import { extents } from '../../core/geom.ts';

/** Bucket hash of placed obstacles for neighbourhood queries. */
export function createOccupancy(cell = WORLDGEN.occCell): Occupancy {
  return { cell, buckets: new Map(), tick: 0 };
}

const key = (column: number, radius: number) => (column + 4096) * 8192 + (radius + 4096);

/** Buckets that o's box grown by pad covers: [first column, first row, last column, last row]. */
function occSpan(occ: Occupancy, shape: Shape, pad: number) {
  const [ex, ey] = extents(shape);
  return [Math.floor((shape.x - ex - pad) / occ.cell), Math.floor((shape.y - ey - pad) / occ.cell),
    Math.floor((shape.x + ex + pad) / occ.cell), Math.floor((shape.y + ey + pad) / occ.cell)];
}

/** Register an obstacle in the occupancy hash. */
export function occInsert(occ: Occupancy, scenery: Scenery) {
  const [c0, r0, c1, r1] = occSpan(occ, scenery, 0);
  for (let row = r0; row <= r1; row++) {
    for (let column = c0; column <= c1; column++) {
      const slot = key(column, row);
      let scenerys = occ.buckets.get(slot);
      if (!scenerys) occ.buckets.set(slot, (scenerys = []));
      scenerys.push(scenery);
    }
  }
}

/** Call fn(p) once for each placed obstacle whose bucket overlaps o's box grown by pad; stops when fn returns true. */
export function occNear(occ: Occupancy, shape: Shape, pad: number, fn: (item: Scenery) => boolean | void) {
  const [c0, r0, c1, r1] = occSpan(occ, shape, pad), tick = ++occ.tick;
  for (let row = r0; row <= r1; row++) {
    for (let column = c0; column <= c1; column++) {
      const scenerys = occ.buckets.get(key(column, row));
      if (!scenerys) continue;
      for (const scenery of scenerys) {
        if (scenery._tick === tick) continue;
        scenery._tick = tick;
        if (fn(scenery)) return true;
      }
    }
  }
  return false;
}

// Collision and sight against the obstacles of a map: pushing circles out, clear ground, shots and lines of sight.
import { clamp, lerp, TAU } from '../../core/math.js';
import { G, bucket, candidates, geoDist, nearList, Q, segHits } from './obstacles.js';

/** Push a circle (obj.x, obj.y, radius r) out of every obstacle higher than `clear`. Mutates obj; returns the last one that moved it, or null. */
export function resolveObstacles(map, obj, r, clear = -1) {
  const g = map.index.geo;
  let last = -1;
  candidates(map, obj.x, obj.y, r);
  for (let j = Q.lo; j < Q.hi; j++) {
    const i = Q.list[j] * G;
    if (g[i + 8] <= clear) continue;
    const dx = obj.x - g[i], dy = obj.y - g[i + 1], rr = g[i + 6];
    if (rr > 0) {
      const d2 = dx * dx + dy * dy, lim = rr + r;
      if (d2 >= lim * lim) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-6) obj.x += lim;
      else { obj.x += (dx / d) * (lim - d); obj.y += (dy / d) * (lim - d); }
      last = Q.list[j];
      continue;
    }
    const c = g[i + 2], s = g[i + 3], hw = g[i + 4], hh = g[i + 5];
    const lx = dx * c + dy * s, ly = dy * c - dx * s;
    let ex = lx - clamp(lx, -hw, hw), ey = ly - clamp(ly, -hh, hh);
    const e2 = ex * ex + ey * ey;
    if (e2 >= r * r) continue;
    if (e2 > 1e-12) {
      const k = (r - Math.sqrt(e2)) / Math.sqrt(e2);
      ex *= k; ey *= k;
    } else if (hw - Math.abs(lx) < hh - Math.abs(ly)) {
      ex = (lx < 0 ? -1 : 1) * (hw + r) - lx; ey = 0;
    } else {
      ex = 0; ey = (ly < 0 ? -1 : 1) * (hh + r) - ly;
    }
    obj.x += ex * c - ey * s;
    obj.y += ex * s + ey * c;
    last = Q.list[j];
  }
  return last < 0 ? null : map.index.objs[last];
}

/** The highest obstacle no higher than `top` under a circle (x, y, r), or null. */
export function footing(map, x, y, r, top) {
  const ix = map.index, g = ix.geo;
  let best = -1, high = 0;
  candidates(map, x, y, r);
  for (let j = Q.lo; j < Q.hi; j++) {
    const slot = Q.list[j], h = g[slot * G + 8];
    if (h > high && h <= top && geoDist(g, slot * G, x, y) < r) { best = slot; high = h; }
  }
  return best < 0 ? null : ix.objs[best];
}

/** True if a circle (x, y, r) overlaps any obstacle (spawn / drop placement checks). */
export function overlapsObstacle(map, x, y, r = 0) {
  const g = map.index.geo;
  candidates(map, x, y, r);
  for (let j = Q.lo; j < Q.hi; j++) if (geoDist(g, Q.list[j] * G, x, y) < r) return true;
  return false;
}

/** The nearest place around (x, y), in rings `step` apart, where a circle of radius r touches no obstacle; (x, y) itself if there is none. */
export function openGround(map, x, y, r, { step, reach }) {
  for (let d = 0; d <= reach; d += step) {
    const n = Math.max(1, Math.ceil((TAU * d) / step));
    for (let k = 0; k < n; k++) {
      const px = x + Math.cos((k / n) * TAU) * d, py = y + Math.sin((k / n) * TAU) * d;
      if (px >= r && py >= r && px <= map.arena.w - r && py <= map.arena.h - r && !overlapsObstacle(map, px, py, r)) return [px, py];
    }
  }
  return [x, y];
}

/**
 * The shot-blocking obstacle containing (x, y), or null. With `z` (height above the ground), obstacles lower than z let
 * the shot pass over them; without it height is ignored.
 */
export function shotBlocked(map, x, y, z) {
  const ix = map.index, g = ix.geo;
  candidates(map, x, y, 0);
  for (let j = Q.lo; j < Q.hi; j++) {
    const slot = Q.list[j], i = slot * G;
    if (g[i + 7] > 0 && !(z > g[i + 8]) && geoDist(g, i, x, y) <= 0) return ix.objs[slot];
  }
  return null;
}

/** True if no shot-blocking obstacle higher than `clear` crosses the segment. */
export function lineOfSight(map, x0, y0, x1, y1, clear = -1) {
  const ix = map.index, g = ix.geo;
  const tick = ++ix.tick;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.ceil(len / (ix.cell / 2)));
  for (let s = 0; s <= n; s++) {
    const k = bucket(ix, lerp(x0, x1, s / n), lerp(y0, y1, s / n));
    if (k < 0) continue;
    for (let j = ix.start[k], e = j + ix.count[k]; j < e; j++) {
      const o = ix.items[j];
      if (ix.stamp[o] === tick) continue;
      ix.stamp[o] = tick;
      if (g[o * G + 7] > 0 && g[o * G + 8] > clear && segHits(g, o * G, x0, y0, x1, y1)) return false;
    }
  }
  return true;
}

/** Call fn(obstacle, footprintDistance) for every live obstacle within r of (x, y). fn may destroy obstacles. */
export function obstaclesNear(map, x, y, r, fn) {
  const list = nearList(map, x, y, r);
  for (let j = 0; j < list.length; j += 2) fn(list[j], list[j + 1]);
}

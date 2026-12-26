// Plane geometry: obstacle footprints, polygons and polylines. Pure functions.
import { clamp, segDist } from './math.js';

/** Signed distance from (x, y) to a circle (r > 0) or rotated box (half sizes hw, hh). */
export function shapeDist(ox, oy, c, s, hw, hh, r, x, y) {
  const dx = x - ox, dy = y - oy;
  if (r > 0) return Math.sqrt(dx * dx + dy * dy) - r;
  const lx = Math.abs(dx * c + dy * s) - hw;
  const ly = Math.abs(dy * c - dx * s) - hh;
  const ex = lx > 0 ? lx : 0, ey = ly > 0 ? ly : 0;
  return Math.sqrt(ex * ex + ey * ey) + Math.min(Math.max(lx, ly), 0);
}

/** Distance from (x, y) to an obstacle object (build time, before indexing). */
export function objDist(o, x, y) {
  const rot = o.rot || 0;
  return o.shape === 'circle'
    ? shapeDist(o.x, o.y, 1, 0, 0, 0, o.r, x, y)
    : shapeDist(o.x, o.y, Math.cos(rot), Math.sin(rot), o.hw, o.hh, 0, x, y);
}

/** Half extents of an obstacle's axis-aligned bounding box. */
export function extents(o) {
  if (o.shape === 'circle') return [o.r, o.r];
  const c = Math.abs(Math.cos(o.rot)), s = Math.abs(Math.sin(o.rot));
  return [c * o.hw + s * o.hh, s * o.hw + c * o.hh];
}

/** Closest point to (px, py) on segment a-b. */
export function closestOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return [ax + dx * t, ay + dy * t];
}

/** Is (x, y) inside polygon [[x, y]...] (even-odd rule)? */
export function insidePolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from (x, y) to a polyline [[x, y]...], or with closed to the outline of a polygon. */
export function polylineDist(pts, x, y, closed = false) {
  let d = Infinity;
  for (let i = closed ? 0 : 1, j = closed ? pts.length - 1 : 0; i < pts.length; j = i++) {
    d = Math.min(d, segDist(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
  }
  return d;
}

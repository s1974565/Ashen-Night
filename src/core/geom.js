// Plane geometry: obstacle footprints, polygons and polylines. Pure functions.
import { clamp, lerp, segDist } from './math.js';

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

/** Distance from (x, y) to the tapered way between two points [x, y, half its width]; less than 0 on it. */
export function taperDist(x, y, [ax, ay, ar], [bx, by, br]) {
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) - lerp(ar, br, t);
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

/** Polyline length and cumulative distances. */
export function polyLength(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}

/** Point and unit tangent at distance s along a polyline (cum from polyLength). */
export function alongPoly(pts, cum, s) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i], seg = cum[i] - cum[i - 1] || 1, t = clamp((s - cum[i - 1]) / seg, 0, 1);
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / seg, ty: (b[1] - a[1]) / seg };
}

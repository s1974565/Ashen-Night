type Path = readonly (readonly number[])[];
type Footprint = { x: number; y: number; rot?: number } & (
  { shape: 'circle'; r: number } | { shape: 'box'; hw: number; hh: number }
);

// Plane geometry: obstacle footprints, polygons and polylines. Pure functions.
import { clamp, lerp, segDist } from './math.ts';

/** Signed distance from (x, y) to a circle (r > 0) or rotated box (half sizes hw, hh). */
export function shapeDist(ox: number, oy: number, cosine: number, sine: number, hw: number, hh: number, radius: number, x: number, y: number) {
  const dx = x - ox, dy = y - oy;
  if (radius > 0) return Math.sqrt(dx * dx + dy * dy) - radius;
  const lx = Math.abs(dx * cosine + dy * sine) - hw;
  const ly = Math.abs(dy * cosine - dx * sine) - hh;
  const ex = lx > 0 ? lx : 0, ey = ly > 0 ? ly : 0;
  return Math.sqrt(ex * ex + ey * ey) + Math.min(Math.max(lx, ly), 0);
}

/** Distance from (x, y) to an obstacle object (build time, before indexing). */
export function objDist(obstacle: Footprint, x: number, y: number) {
  const rot = obstacle.rot || 0;
  return obstacle.shape === 'circle'
    ? shapeDist(obstacle.x, obstacle.y, 1, 0, 0, 0, obstacle.r, x, y)
    : shapeDist(obstacle.x, obstacle.y, Math.cos(rot), Math.sin(rot), obstacle.hw, obstacle.hh, 0, x, y);
}

/** Half extents of an obstacle's axis-aligned bounding box. */
export function extents(obstacle: Footprint): [number, number] {
  if (obstacle.shape === 'circle') return [obstacle.r, obstacle.r];
  const cosine = Math.abs(Math.cos(obstacle.rot!)), sine = Math.abs(Math.sin(obstacle.rot!));
  return [cosine * obstacle.hw + sine * obstacle.hh, sine * obstacle.hw + cosine * obstacle.hh];
}

/** Closest point to (px, py) on segment a-b. */
export function closestOnSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const progress = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return [ax + dx * progress, ay + dy * progress];
}

/** Distance from (x, y) to the tapered way between two points [x, y, half its width]; less than 0 on it. */
export function taperDist(x: number, y: number, [ax, ay, ar]: readonly number[], [bx, by, br]: readonly number[]) {
  const dx = bx - ax, dy = by - ay, progress = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(x - ax - dx * progress, y - ay - dy * progress) - lerp(ar, br, progress);
}

/** Is (x, y) inside polygon [[x, y]...] (even-odd rule)? */
export function insidePolygon(poly: Path, x: number, y: number) {
  let inside = false;
  for (let index = 0, previous = poly.length - 1; index < poly.length; previous = index++) {
    const [xi, yi] = poly[index], [xj, yj] = poly[previous];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from (x, y) to a polyline [[x, y]...], or with closed to the outline of a polygon. */
export function polylineDist(pts: Path, x: number, y: number, closed = false) {
  let nearest = Infinity;
  for (let index = closed ? 0 : 1, previous = closed ? pts.length - 1 : 0; index < pts.length; previous = index++) {
    nearest = Math.min(nearest, segDist(x, y, pts[previous][0], pts[previous][1], pts[index][0], pts[index][1]));
  }
  return nearest;
}

/** Polyline length and cumulative distances. */
export function polyLength(pts: Path) {
  const cum = [0];
  for (let index = 1; index < pts.length; index++) cum.push(cum[index - 1] + Math.hypot(pts[index][0] - pts[index - 1][0], pts[index][1] - pts[index - 1][1]));
  return cum;
}

/** Point and unit tangent at distance s along a polyline (cum from polyLength). */
export function alongPoly(pts: Path, cum: readonly number[], distance: number) {
  let index = 1;
  while (index < pts.length - 1 && cum[index] < distance) index++;
  const start = pts[index - 1], end = pts[index], seg = cum[index] - cum[index - 1] || 1, progress = clamp((distance - cum[index - 1]) / seg, 0, 1);
  return { x: start[0] + (end[0] - start[0]) * progress, y: start[1] + (end[1] - start[1]) * progress, tx: (end[0] - start[0]) / seg, ty: (end[1] - start[1]) / seg };
}

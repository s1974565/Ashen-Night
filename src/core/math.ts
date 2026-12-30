export interface Point { x: number; y: number }
export interface Arena { w: number; h: number }

// Small vector and scalar helpers used everywhere (no dependencies).
export const TAU = Math.PI * 2;
/** The angle toward the north (-y), where the enemy comes from. */
export const NORTH = -TAU / 4;
/** Steps of this share of a width or a turn never fall on the same place and leave no wide gap. */
export const GOLDEN = 0.618034;
export const clamp = (value: number, minimum: number, maximum: number) => (value < minimum ? minimum : value > maximum ? maximum : value);
export const lerp = (start: number, end: number, fraction: number) => start + (end - start) * fraction;
export const smoothstep = (start: number, end: number, x: number) => {
  const fraction = clamp((x - start) / (end - start), 0, 1);
  return fraction * fraction * (3 - 2 * fraction);
};
export const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt(dist2(ax, ay, bx, by));
export const angleTo = (ax: number, ay: number, bx: number, by: number) => Math.atan2(by - ay, bx - ax);
export function norm(x: number, y: number): [number, number] {
  const length = Math.sqrt(x * x + y * y);
  return length > 1e-9 ? [x / length, y / length] : [0, 0];
}
export function angleDiff(start: number, end: number) {
  let difference = (end - start) % TAU;
  if (difference > Math.PI) difference -= TAU;
  if (difference < -Math.PI) difference += TAU;
  return difference;
}
/** Shortest distance from point (px,py) to segment (ax,ay)-(bx,by). */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const fraction = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return dist(px, py, ax + dx * fraction, ay + dy * fraction);
}
/** The piece of the line from a to b ({x, y}) that lies in a box, [ax, ay, bx, by]; null: none of it. */
export function clipSegment(start: Point, end: Point, x0: number, x1: number, y0: number, y1: number): [number, number, number, number] | null {
  const dx = end.x - start.x, dy = end.y - start.y;
  let from = 0, to = 1;
  for (const [delta, low, high] of [[dx, x0 - start.x, x1 - start.x], [dy, y0 - start.y, y1 - start.y]]) {
    if (delta === 0 ? low > 0 || high < 0 : !Number.isFinite(delta)) return null;
    if (delta === 0) continue;
    from = Math.max(from, Math.min(low / delta, high / delta));
    to = Math.min(to, Math.max(low / delta, high / delta));
  }
  return from < to ? [start.x + dx * from, start.y + dy * from, start.x + dx * to, start.y + dy * to] : null;
}
/** Exponential approach factor for frame-rate independent smoothing. */
export const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

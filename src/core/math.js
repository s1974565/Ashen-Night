// Small vector and scalar helpers used everywhere (no dependencies).
export const TAU = Math.PI * 2;
/** The angle toward the north (-y), where the enemy comes from. */
export const NORTH = -TAU / 4;
/** Steps of this share of a width or a turn never fall on the same place and leave no wide gap. */
export const GOLDEN = 0.618034;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
export const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
export function norm(x, y) {
  const l = Math.sqrt(x * x + y * y);
  return l > 1e-9 ? [x / l, y / l] : [0, 0];
}
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
/** Shortest distance from point (px,py) to segment (ax,ay)-(bx,by). */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return dist(px, py, ax + dx * t, ay + dy * t);
}
/** The piece of the line from a to b ({x, y}) that lies in a box, [ax, ay, bx, by]; null: none of it. */
export function clipSegment(a, b, x0, x1, y0, y1) {
  const dx = b.x - a.x, dy = b.y - a.y;
  let from = 0, to = 1;
  for (const [d, low, high] of [[dx, x0 - a.x, x1 - a.x], [dy, y0 - a.y, y1 - a.y]]) {
    if (d === 0 ? low > 0 || high < 0 : !Number.isFinite(d)) return null;
    if (d === 0) continue;
    from = Math.max(from, Math.min(low / d, high / d));
    to = Math.min(to, Math.max(low / d, high / d));
  }
  return from < to ? [a.x + dx * from, a.y + dy * from, a.x + dx * to, a.y + dy * to] : null;
}
/** Exponential approach factor for frame-rate independent smoothing. */
export const approach = (rate, dt) => 1 - Math.exp(-rate * dt);

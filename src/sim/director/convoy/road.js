// Places along the convoy's road {pts, cum (the distances along it), end}.
import { alongPoly } from '../../../core/geom.js';
import { dist2 } from '../../../core/math.js';

/** The point `s` along the road, `lat` to its right. */
export function onRoad(road, s, lat = 0) {
  const { x, y, tx, ty } = alongPoly(road.pts, road.cum, s);
  return { x: x - ty * lat, y: y + tx * lat, hx: tx, hy: ty };
}

/** How far along the road the point nearest to (x, y) lies. */
export function nearestOn({ pts, cum }, x, y) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = dist2(pts[i][0], pts[i][1], x, y);
    if (d < bd) { bd = d; best = i; }
  }
  return cum[best];
}

/** Puts a carrier at its place along the road, its nose along it but for its `yaw`. */
export function setOnRoad(road, t) {
  const { x, y, hx, hy } = onRoad(road, t.s, t.lat);
  Object.assign(t, { x, y, heading: Math.atan2(hy, hx) + t.yaw });
}

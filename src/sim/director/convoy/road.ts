import type { Road, Truck } from '../types.ts';
// Places along the convoy's road {pts, cum (the distances along it), end}.
import { alongPoly } from '../../../core/geom.ts';
import { dist2 } from '../../../core/math.ts';

/** The point `s` along the road, `lat` to its right. */
export function onRoad(road: Road, distanceAlong: number, lat = 0) {
  const { x: positionX, y: positionY, tx, ty } = alongPoly(road.pts, road.cum, distanceAlong);
  return { x: positionX - ty * lat, y: positionY + tx * lat, hx: tx, hy: ty };
}

/** How far along the road the point nearest to (x, y) lies. */
export function nearestOn({ pts, cum }: Road, positionX: number, positionY: number) {
  let best = 0, bd = Infinity;
  for (let index = 0; index < pts.length; index++) {
    const distanceSquared = dist2(pts[index][0], pts[index][1], positionX, positionY);
    if (distanceSquared < bd) { bd = distanceSquared; best = index; }
  }
  return cum[best];
}

/** Puts a carrier at its place along the road, its nose along it but for its `yaw`. */
export function setOnRoad(road: Road, truck: Truck) {
  const { x: positionX, y: positionY, hx, hy } = onRoad(road, truck.s, truck.lat);
  Object.assign(truck, { x: positionX, y: positionY, heading: Math.atan2(hy, hx) + truck.yaw });
}

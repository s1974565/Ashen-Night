// The shape of an energy dome, the swarm's (sim/shields.js) and the player's (sim/domes.js): half an ellipsoid {x, y (its middle), r (at its foot), h (how high), ground (the height it stands at)}. Heights are absolute.
import { clamp } from './math.js';

/** How far a dome reaches from its middle at the height z. */
export const reachAt = ({ r, h, ground }, z) => r * Math.sqrt(1 - clamp((z - ground) / h, 0, 1) ** 2);

/** How high it stands over a point d from its middle. */
export const topAt = ({ r, h, ground }, d) => ground + h * Math.sqrt(1 - Math.min(1, d / r) ** 2);

/** Is (x, y) in it, at the height z or anywhere below its top? */
export const covers = (dome, x, y, z = -Infinity) => (x - dome.x) ** 2 + (y - dome.y) ** 2 < reachAt(dome, z) ** 2;

/** Which share of the way from [x, y, z] to [x2, y2, z2] lies before it enters the dome: 1 where it does not, or starts inside. */
export function wayInto(dome, [x, y, z], [x2, y2, z2]) {
  if (covers(dome, x, y, z)) return 1;
  const { r, h } = dome, ax = (x - dome.x) / r, ay = (y - dome.y) / r, az = (z - dome.ground) / h, dx = (x2 - x) / r, dy = (y2 - y) / r, dz = (z2 - z) / h;
  const a = dx * dx + dy * dy + dz * dz, b = ax * dx + ay * dy + az * dz, c = ax * ax + ay * ay + az * az - 1, deep = b * b - a * c;
  if (!(a > 0) || deep <= 0) return 1;
  const at = (-b - Math.sqrt(deep)) / a;
  return at > 0 && at < 1 ? at : 1;
}

/** The point of the dome that lies nearest to (x, y): [x, y, z], over it, or at its foot. */
export function pointOn(dome, x, y) {
  const d = Math.hypot(x - dome.x, y - dome.y), k = Math.min(1, dome.r / Math.max(d, 1e-6));
  return [dome.x + (x - dome.x) * k, dome.y + (y - dome.y) * k, topAt(dome, d)];
}

/** The point of the dome on the side of (x, y), as high as the share `up` of it: [x, y, z]. */
export function sideAt(dome, x, y, up) {
  const z = dome.ground + dome.h * up;
  return [...beside(dome, x, y, reachAt(dome, z)), z];
}

/** Straight out from its middle to (x, y), and to the south from the middle itself: the unit way [x, y]. */
function outward(dome, x, y) {
  const d = Math.hypot(x - dome.x, y - dome.y);
  return d > 1 ? [(x - dome.x) / d, (y - dome.y) / d] : [0, 1];
}

/** The place `rim` from its middle on the side of (x, y): [x, y]. */
export function beside(dome, x, y, rim) {
  const [ux, uy] = outward(dome, x, y);
  return [dome.x + ux * rim, dome.y + uy * rim];
}

/** Body b moves `step` straight out. */
export function pushOut(dome, b, step) {
  const [ux, uy] = outward(dome, b.x, b.y);
  b.x += ux * step;
  b.y += uy * step;
}

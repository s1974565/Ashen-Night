import type { Point } from '../math.ts';
interface Cap { r: number; h: number; ground: number }
export interface Dome extends Point, Cap {}

// The shape of an energy dome, the swarm's (sim/shields.ts) and the player's (sim/domes.ts): half an ellipsoid {x, y (its middle), r (at its foot), h (how high), ground (the height it stands at)}. Heights are absolute.
import { clamp } from '../math.ts';

/** How far a dome reaches from its middle at the height z. */
export const reachAt = ({ r: radius, h: height, ground }: Cap, z: number) => radius * Math.sqrt(1 - clamp((z - ground) / height, 0, 1) ** 2);

/** How high it stands over a point d from its middle. */
export const topAt = ({ r: radius, h: height, ground }: Cap, distance: number) => ground + height * Math.sqrt(1 - Math.min(1, distance / radius) ** 2);

/** Is (x, y) in it, at the height z or anywhere below its top? */
export const covers = (dome: Dome, x: number, y: number, z = -Infinity) => (x - dome.x) ** 2 + (y - dome.y) ** 2 < reachAt(dome, z) ** 2;

function entry(directionSquared: number, projection: number, offset: number) {
  const deep = projection * projection - directionSquared * offset;
  if (!(directionSquared > 0) || deep <= 0) return 1;
  const at = (-projection - Math.sqrt(deep)) / directionSquared;
  return at >= 0 && at < 1 ? at : 1;
}

/** Fraction travelled before entering the dome, or 1 for a miss or a start inside. */
export function wayInto(dome: Dome, [x, y, z]: readonly number[], [x2, y2, z2]: readonly number[]) {
  if (covers(dome, x, y, z)) return 1;
  const { r: radius, h: height, ground } = dome;
  const ax = (x - dome.x) / radius, ay = (y - dome.y) / radius, az = (z - ground) / height;
  const dx = (x2 - x) / radius, dy = (y2 - y) / radius, dz = (z2 - z) / height;
  const length2 = dx * dx + dy * dy, projection = ax * dx + ay * dy, offset = ax * ax + ay * ay - 1;
  // On downhill terrain the shield continues straight down below its rim, as in reachAt.
  if (z < ground || z2 < ground) {
    const side = entry(length2, projection, offset);
    if (side < 1 && az + dz * side <= 0) return side;
  }
  return entry(length2 + dz * dz, projection + az * dz, offset + az * az);
}

/** The point of the dome that lies nearest to (x, y): [x, y, z], over it, or at its foot. */
export function pointOn(dome: Dome, x: number, y: number): [number, number, number] {
  const distance = Math.hypot(x - dome.x, y - dome.y), scale = Math.min(1, dome.r / Math.max(distance, 1e-6));
  return [dome.x + (x - dome.x) * scale, dome.y + (y - dome.y) * scale, topAt(dome, distance)];
}

/** The point of the dome on the side of (x, y), as high as the share `up` of it: [x, y, z]. */
export function sideAt(dome: Dome, x: number, y: number, up: number): [number, number, number] {
  const z = dome.ground + dome.h * up;
  return [...beside(dome, x, y, reachAt(dome, z)), z];
}

/** Straight out from its middle to (x, y), and to the south from the middle itself: the unit way [x, y]. */
function outward(dome: Point, x: number, y: number): [number, number] {
  const distance = Math.hypot(x - dome.x, y - dome.y);
  return distance > 1 ? [(x - dome.x) / distance, (y - dome.y) / distance] : [0, 1];
}

/** The place `rim` from its middle on the side of (x, y): [x, y]. */
export function beside(dome: Point, x: number, y: number, rim: number): [number, number] {
  const [ux, uy] = outward(dome, x, y);
  return [dome.x + ux * rim, dome.y + uy * rim];
}

/** Body b moves `step` straight out. */
export function pushOut(dome: Point, body: Point, step: number) {
  const [ux, uy] = outward(dome, body.x, body.y);
  body.x += ux * step;
  body.y += uy * step;
}

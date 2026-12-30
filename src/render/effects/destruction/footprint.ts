// Points on the footprint of an obstacle: {x, y} with {hw, hh, rot} (a box) or {r} (a circle).
import type { Obstacle } from '../../../sim/terrain.ts';
import { TAU } from '../../../core/math.ts';
import { rand } from '../util.ts';

type Footprint = Pick<Obstacle, 'x' | 'y' | 'rot' | 'hw' | 'hh' | 'r'>;

const point = { x: 0, z: 0, nx: 1, nz: 0 }; // the point both functions return (scratch)

/** A point on the footprint outline at u ∈ [0, 1) with its outward normal (box: rotated rectangle; circle: radius r). */
export function outline(object: Footprint, progress: number) {
  if (object.hw !== undefined && object.hw > 0 && object.hh !== undefined) {
    const hw = object.hw, hh = object.hh, per = 2 * (hw + hh);
    let distance = progress * per * 2, lx, lz, nx = 0, nz = 0;
    if (distance < 2 * hw) {
      lx = -hw + distance; lz = -hh; nz = -1;
    } else if ((distance -= 2 * hw) < 2 * hh) {
      lx = hw; lz = -hh + distance; nx = 1;
    } else if ((distance -= 2 * hh) < 2 * hw) {
      lx = hw - distance; lz = hh; nz = 1;
    } else {
      distance -= 2 * hw;
      lx = -hw; lz = hh - distance; nx = -1;
    }
    const cosine = Math.cos(object.rot || 0), sine = Math.sin(object.rot || 0);
    point.x = object.x + lx * cosine - lz * sine; point.z = object.y + lx * sine + lz * cosine;
    point.nx = nx * cosine - nz * sine; point.nz = nx * sine + nz * cosine;
  } else {
    const angle = progress * TAU, radius = object.r || 20;
    point.nx = Math.cos(angle); point.nz = Math.sin(angle);
    point.x = object.x + point.nx * radius; point.z = object.y + point.nz * radius;
  }
  return point;
}

/** A random point inside the footprint. */
export function inside(object: Footprint) {
  if (object.hw !== undefined && object.hw > 0 && object.hh !== undefined) {
    const lx = rand(-1, 1) * object.hw, lz = rand(-1, 1) * object.hh, cosine = Math.cos(object.rot || 0), sine = Math.sin(object.rot || 0);
    point.x = object.x + lx * cosine - lz * sine; point.z = object.y + lx * sine + lz * cosine;
  } else {
    const angle = Math.random() * TAU, distance = Math.sqrt(Math.random()) * (object.r || 20);
    point.x = object.x + Math.cos(angle) * distance; point.z = object.y + Math.sin(angle) * distance;
  }
  const dx = point.x - object.x, dz = point.z - object.y, range = Math.hypot(dx, dz);
  point.nx = range > 1e-3 ? dx / range : 1; point.nz = range > 1e-3 ? dz / range : 0;
  return point;
}

// Points on the footprint of an obstacle: {x, y} with {hw, hh, rot} (a box) or {r} (a circle).
import { TAU } from '../../../core/math.js';
import { rand } from '../util.js';

const P = { x: 0, z: 0, nx: 1, nz: 0 }; // the point both functions return (scratch)

/** A point on the footprint outline at u ∈ [0, 1) with its outward normal (box: rotated rectangle; circle: radius r). */
export function outline(o, u) {
  if (o.hw > 0) {
    const hw = o.hw, hh = o.hh, per = 2 * (hw + hh);
    let d = u * per * 2, lx, lz, nx = 0, nz = 0;
    if (d < 2 * hw) {
      lx = -hw + d; lz = -hh; nz = -1;
    } else if ((d -= 2 * hw) < 2 * hh) {
      lx = hw; lz = -hh + d; nx = 1;
    } else if ((d -= 2 * hh) < 2 * hw) {
      lx = hw - d; lz = hh; nz = 1;
    } else {
      d -= 2 * hw;
      lx = -hw; lz = hh - d; nx = -1;
    }
    const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
    P.x = o.x + lx * c - lz * s; P.z = o.y + lx * s + lz * c;
    P.nx = nx * c - nz * s; P.nz = nx * s + nz * c;
  } else {
    const a = u * TAU, r = o.r || 20;
    P.nx = Math.cos(a); P.nz = Math.sin(a);
    P.x = o.x + P.nx * r; P.z = o.y + P.nz * r;
  }
  return P;
}

/** A random point inside the footprint. */
export function inside(o) {
  if (o.hw > 0) {
    const lx = rand(-1, 1) * o.hw, lz = rand(-1, 1) * o.hh, c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
    P.x = o.x + lx * c - lz * s; P.z = o.y + lx * s + lz * c;
  } else {
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * (o.r || 20);
    P.x = o.x + Math.cos(a) * d; P.z = o.y + Math.sin(a) * d;
  }
  const dx = P.x - o.x, dz = P.z - o.y, l = Math.hypot(dx, dz);
  P.nx = l > 1e-3 ? dx / l : 1; P.nz = l > 1e-3 ? dz / l : 0;
  return P;
}

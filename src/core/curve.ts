export interface Vector { x: number; y: number; z: number }
export interface Motion extends Vector { dx: number; dy: number; dz: number }
export interface Curve {
  x0: number; y0: number; z0: number; vx0: number; vy0: number; vz0: number;
  x1: number; y1: number; z1: number; vx1: number; vy1: number; vz1: number; T: number;
}

// Smooth ways, through the air and over the ground.

/**
 * Point at share u of a cubic Hermite curve over T s from (x0, y0, z0) at velocity (vx0, vy0, vz0) to (x1, y1, z1) at (vx1, vy1, vz1),
 * written to out with the velocity there (dx, dy, dz).
 */
export function hermite({ x0, y0, z0, vx0, vy0, vz0, x1, y1, z1, vx1, vy1, vz1, T: duration }: Curve, progress: number, out: Partial<Motion>): Motion {
  const remaining = 1 - progress, startWeight = (1 + 2 * progress) * remaining * remaining, startVelocityWeight = progress * remaining * remaining * duration, endWeight = progress * progress * (3 - 2 * progress), endVelocityWeight = -progress * progress * remaining * duration;
  const da = (-6 * progress * remaining) / duration, db = remaining * (1 - 3 * progress), dd = progress * (3 * progress - 2);
  out.x = startWeight * x0 + startVelocityWeight * vx0 + endWeight * x1 + endVelocityWeight * vx1;
  out.y = startWeight * y0 + startVelocityWeight * vy0 + endWeight * y1 + endVelocityWeight * vy1;
  out.z = startWeight * z0 + startVelocityWeight * vz0 + endWeight * z1 + endVelocityWeight * vz1;
  out.dx = da * (x0 - x1) + db * vx0 + dd * vx1;
  out.dy = da * (y0 - y1) + db * vy0 + dd * vy1;
  out.dz = da * (z0 - z1) + db * vz0 + dd * vz1;
  return out as Motion;
}

/** Chaikin corner cutting (keeps the end points); what the points carry beyond their place is blended with it. */
export function chaikin(pts: number[][], passes: number): number[][];
export function chaikin(pts: readonly (readonly number[])[], passes: number): readonly (readonly number[])[];
export function chaikin(pts: readonly (readonly number[])[], passes: number) {
  let points = pts;
  for (let pass = 0; pass < passes && points.length > 2; pass++) {
    const out = [points[0]];
    for (let index = 0; index < points.length - 1; index++) {
      const start = points[index], end = points[index + 1];
      out.push(start.map((value, component) => value * 0.75 + end[component] * 0.25), start.map((value, component) => value * 0.25 + end[component] * 0.75));
    }
    out.push(points[points.length - 1]);
    points = out;
  }
  return points;
}

// Smooth ways, through the air and over the ground.

/**
 * Point at share u of a cubic Hermite curve over T s from (x0, y0, z0) at velocity (vx0, vy0, vz0) to (x1, y1, z1) at (vx1, vy1, vz1),
 * written to out with the velocity there (dx, dy, dz).
 */
export function hermite({ x0, y0, z0, vx0, vy0, vz0, x1, y1, z1, vx1, vy1, vz1, T }, u, out) {
  const v = 1 - u, a = (1 + 2 * u) * v * v, b = u * v * v * T, c = u * u * (3 - 2 * u), d = -u * u * v * T;
  const da = (-6 * u * v) / T, db = v * (1 - 3 * u), dd = u * (3 * u - 2);
  out.x = a * x0 + b * vx0 + c * x1 + d * vx1;
  out.y = a * y0 + b * vy0 + c * y1 + d * vy1;
  out.z = a * z0 + b * vz0 + c * z1 + d * vz1;
  out.dx = da * (x0 - x1) + db * vx0 + dd * vx1;
  out.dy = da * (y0 - y1) + db * vy0 + dd * vy1;
  out.dz = da * (z0 - z1) + db * vz0 + dd * vz1;
  return out;
}

/** Chaikin corner cutting (keeps the end points); what the points carry beyond their place is blended with it. */
export function chaikin(pts, passes) {
  let p = pts;
  for (let k = 0; k < passes && p.length > 2; k++) {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      out.push(a.map((v, k) => v * 0.75 + b[k] * 0.25), a.map((v, k) => v * 0.25 + b[k] * 0.75));
    }
    out.push(p[p.length - 1]);
    p = out;
  }
  return p;
}

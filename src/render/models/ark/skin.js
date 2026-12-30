// The hull of the ark as one skin: a surface over u (0 at the bow, 1 at the stern) and v (once around: 0 on the back, 0.25 on the flank +Z, 0.5 along the keel, 0.75 on -Z),
// a dark core under it and plates of armour laid on it, with narrow gaps in which the light of the inside shows. Nothing stands out of it.
import * as THREE from 'three';

const EPS = 1e-3;

/** surface(u, v) => [x, y, z]; middle(u) => [x, y, z] inside of it. */
export function createSkin(k, surface, middle) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), V = (p, out) => out.fromArray(p);
  const at = (u, v) => surface(Math.min(1, Math.max(0, u)), ((v % 1) + 1) % 1);
  let outward = 1;
  function normal(u, v) {
    const u0 = Math.max(0.002, Math.min(0.998, u));
    V(at(u0 + EPS, v), a).sub(V(at(u0 - EPS, v), c)); V(at(u0, v + EPS), b).sub(V(at(u0, v - EPS), c));
    a.cross(b).normalize();
    return a.multiplyScalar(outward).toArray();
  }
  outward = Math.sign(normal(0.5, 0)[1]); // up, on the back
  const lifted = (u, v, n, lift) => at(u, v).map((x, i) => x + n[i] * lift);

  /**
   * A plate over [u0, u1] × [v0, v1], `lift` above the skin and `wall` thick; its edges drawn in by `gap` units; bevel: how much narrower its upper side is. hard: every plate is flat across, for a hull with
   * edges. round: how it is divided for a whole turn, long: for the whole length.
   */
  function plate(u0, u1, v0, v1, { lift = 7, wall = 12, gap = 2.2, bevel = 2.5, round = 44, long = 40, hard = false, ...o } = {}) {
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, len = (p, q) => Math.hypot(...p.map((x, i) => x - q[i]));
    const gu = Math.min(0.3 * (u1 - u0), ((u1 - u0) * gap) / Math.max(1, len(at(u0, vm), at(u1, vm)))), gv = Math.min(0.3 * (v1 - v0), ((v1 - v0) * gap) / Math.max(1, len(at(um, v0), at(um, v1))));
    const nu = Math.max(1, Math.ceil((u1 - u0) * long)), nv = hard ? 1 : Math.max(1, Math.ceil((v1 - v0) * round));
    const grid = (more, high) => Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => {
      const u = u0 + gu * more + ((u1 - u0 - 2 * gu * more) * i) / nu, v = v0 + gv * more + ((v1 - v0 - 2 * gv * more) * j) / nv, n = normal(u, hard ? vm : v);
      return { p: lifted(u, v, n, high), n };
    }));
    const top = grid(1 + bevel / Math.max(gap, 0.5), lift), low = grid(1, lift - bevel * 0.7), deep = grid(1, lift - wall);
    const put = (q, n) => k.facet(q.map((x) => x.p), n ?? q.map((x) => x.n), o);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) put([top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]]);
    const rim = [];
    for (let i = 0; i < nu; i++) rim.push([i, 0, i + 1, 0], [i, nv, i + 1, nv]);
    for (let j = 0; j < nv; j++) rim.push([0, j, 0, j + 1], [nu, j, nu, j + 1]);
    const mid = grid(1, 0)[nu >> 1][nv >> 1].p;
    for (const [i, j, i2, j2] of rim) for (const [hi, lo] of [[top, low], [low, deep]]) {
      const q = [hi[i][j], hi[i2][j2], lo[i2][j2], lo[i][j]];
      V(q[2].p, a).sub(V(q[0].p, c)); V(q[3].p, b).sub(V(q[1].p, c)); a.cross(b).normalize();
      if (a.dot(V(q[0].p, b).sub(V(mid, c))) < 0) a.negate();
      const n = a.toArray(); put(q, [n, n, n, n]);
    }
  }

  /** The core through all u of `us` and v of `vs`; of(u, v) => { depth (below the skin), m, kind, street, shade } for the middle of a field; deep(u, v): depth at a point. */
  function core(us, vs, deep, of) {
    const p = us.map((u) => vs.map((v) => { const n = normal(u, v); return { p: lifted(u, v, n, -deep(u, v)), n }; }));
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const q = [p[i][j], p[i + 1][j], p[i + 1][j + 1], p[i][j + 1]];
      V(q[2].p, a).sub(V(q[0].p, c)); V(q[3].p, b).sub(V(q[1].p, c)); a.cross(b).normalize();
      if (a.dot(V(q[0].n, b)) < 0) a.negate();
      const n = a.toArray();
      k.facet(q.map((x) => x.p), [n, n, n, n], of((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2));
    }
  }
  /** Closes an end of the skin at u, `back` units behind it. */
  function cap(u, back, vs, o) {
    const m = middle(u), s = u < 0.5 ? 1 : -1, n = [s, 0, 0];
    for (let j = 0; j + 1 < vs.length; j++) {
      const p = [vs[j], vs[j + 1]].map((v) => { const q = at(u, v); return [q[0], m[1] + (q[1] - m[1]) * 0.96, q[2] * 0.96]; }), d = p.map((q) => [q[0] - s * back, m[1] + (q[1] - m[1]) * 0.8, q[2] * 0.8]);
      const wall = [0, 1].map((i) => { const y = m[1] - p[i][1], z = -p[i][2], l = Math.hypot(y, z) || 1; return [0, y / l, z / l]; });
      k.facet([p[0], p[1], d[1], d[0]], [wall[0], wall[1], wall[1], wall[0]], o);
      k.facet([d[0], d[1], [m[0] - s * back, m[1], 0], [m[0] - s * back, m[1], 0]], [n, n, n, n], o);
    }
  }
  /**
   * A long band of armour between v0 and v1 on the flank +Z and its mirror image: plates as long as `long` with joints that lie elsewhere in every band. skip(u, side): no plate there.
   */
  function band(u0, u1, v0, v1, { tile = 0.13, shift = 0, skip, tint = () => ({}), sides = [1, -1], ...o } = {}) {
    const cuts = [u0];
    for (let u = u0 + tile * (0.35 + (shift % 0.65)); u < u1 - tile * 0.3; u += tile) cuts.push(u);
    cuts.push(u1);
    for (const s of sides) for (let i = 0; i + 1 < cuts.length; i++) {
      const cut = skip?.(cuts[i], cuts[i + 1], s) ?? [[cuts[i], cuts[i + 1]]];
      for (const [a, b] of cut) if (b - a > 0.002) plate(a, b, ...(s > 0 ? [v0, v1] : [1 - v1, 1 - v0]), { kind: 3, ...o, ...tint(i, s) });
    }
  }
  return { at, normal, lifted, plate, core, cap, band };
}

/** Numbers from a to b in n steps. */
export const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** What is left of [a, b] outside of a hole [c, d]. */
export const around = (a, b, [c, d]) => (b <= c || a >= d ? [[a, b]] : [[a, Math.min(b, c)], [Math.max(a, d), b]].filter(([p, q]) => q > p));
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A value along the ship through stops [[u, value], ...], eased from one to the next. */
export const along = (stops) => (u) => {
  let i = 1; while (i < stops.length - 1 && stops[i][0] < u) i++;
  const [a, x] = stops[i - 1], [b, y] = stops[i];
  return x + (y - x) * smooth(a, b, u);
};

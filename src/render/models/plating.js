// Hard-edged hulls: a dark core through a row of frames, and large bevelled plates of armour laid on its faces with gaps between them.
import * as THREE from 'three';
import { lerp } from '../../core/math.js';

const V = (p) => new THREE.Vector3(...p);

/** Triangles of quads [a, b, c, d], each turned to face away from the point it is given with, as a flat-shaded geometry. */
function facing(quads) {
  const at = [];
  for (const [[a, b, c, d], from] of quads) {
    const [A, B, C, D] = [a, b, c, d].map(V), n = C.clone().sub(A).cross(D.clone().sub(B)), mid = A.clone().add(C).multiplyScalar(0.5);
    const list = n.dot(mid.sub(V(from))) > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C];
    for (const p of list) at.push(p.x, p.y, p.z);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}

const middle = (points) => points.reduce((m, p) => m.map((v, i) => v + p[i] / points.length), [0, 0, 0]);

/** A closed body through rings of as many points each. */
export const body = (rings) => () => {
  const quads = [], n = rings[0].length, mids = rings.map(middle), all = middle(mids);
  for (let r = 1; r < rings.length; r++) {
    const from = middle([mids[r - 1], mids[r]]);
    for (let i = 0; i < n; i++) quads.push([[rings[r - 1][i], rings[r - 1][(i + 1) % n], rings[r][(i + 1) % n], rings[r][i]], from]);
  }
  for (const e of [0, rings.length - 1]) for (let i = 0; i < n; i++) quads.push([[mids[e], rings[e][i], rings[e][(i + 1) % n], mids[e]], all]);
  return facing(quads);
};

/** A plate on the quad a, b, c, d, seen from the side away from `from`: `lift` thick, drawn in by `gap` around, its upper edge by `bevel` more. */
export const armour = (a, b, c, d, from, { lift = 5, gap = 3, bevel = 5 } = {}) => () => {
  const P = [a, b, c, d].map(V), n = P[2].clone().sub(P[0]).cross(P[3].clone().sub(P[1])).normalize(), mid = P.reduce((m, p) => m.addScaledVector(p, 0.25), new THREE.Vector3());
  if (n.dot(mid.clone().sub(V(from))) < 0) n.negate();
  const inward = (by) => P.map((p, i) => {
    const next = P[(i + 1) % 4], last = P[(i + 3) % 4], u = next.clone().sub(p), w = last.clone().sub(p), lu = u.length(), lw = w.length();
    return p.clone().addScaledVector(u, Math.min(0.4, by / Math.max(lu, 1e-3))).addScaledVector(w, Math.min(0.4, by / Math.max(lw, 1e-3)));
  });
  const low = inward(gap), top = inward(gap + bevel).map((p) => p.addScaledVector(n, lift)), arr = (p) => p.toArray();
  const under = mid.clone().addScaledVector(n, -50).toArray(), quads = [[top.map(arr), under]];
  for (let i = 0; i < 4; i++) quads.push([[low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]].map(arr), mid.toArray()]);
  return facing(quads);
};

/** The outline of a hull at x between its frames [[x, [[y, z], ...]], ...] (from bow to stern, points from the top down one side). */
export function frameAt(frames, x) {
  let i = 1;
  while (i < frames.length - 1 && frames[i][0] > x) i++;
  const [x0, p0] = frames[i - 1], [x1, p1] = frames[i], t = (x - x0) / (x1 - x0);
  return p0.map(([y, z], j) => [lerp(y, p1[j][0], t), lerp(z, p1[j][1], t)]);
}

/** Both sides of an outline as points of a ring at x, `off` beside the middle of the ship. */
const ringAt = (x, outline, off = 0) => [...outline.map(([y, z]) => [x, y, off + z]), ...outline.toReversed().map(([y, z]) => [x, y, off - z])];

/**
 * A hull through its frames: the core, and armour on its faces. cuts: where the plates end, from bow to stern; faces: for each face (0 between the
 * first two points of the outline) a function (n) => material of the plate n, or null for none. off: how far beside the middle of the ship it is;
 * rake(x, y): where a point of the frame at x stands, for a stem that leans.
 */
export function clad(k, frames, { cuts, faces, off = 0, ship, plate, rake = (x) => x }) {
  k.body(body(frames.map(([x, o]) => ringAt(x, o, off).map(([px, y, z]) => [rake(px, y), y, z]))), { m: 'dark', ship });
  for (let n = 1; n < cuts.length; n++) {
    const a = frameAt(frames, cuts[n - 1]), b = frameAt(frames, cuts[n]), xa = cuts[n - 1], xb = cuts[n];
    faces.forEach((of, f) => {
      const m = of?.(n - 1);
      if (!m) return;
      const at = (x, o, j, s) => [rake(x, o[j][0]), o[j][0], off + s * o[j][1]], from = [(xa + xb) / 2, (a[0][0] + a.at(-1)[0]) / 2, off];
      k.mirror((s) => k.body(armour(at(xa, a, f, s), at(xb, b, f, s), at(xb, b, f + 1, s), at(xa, a, f + 1, s), from, plate), { m }));
    });
  }
}

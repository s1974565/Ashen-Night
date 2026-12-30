// Shapes for bodies that grew: hides drawn through cross-sections along X, overlapping shell bands and flat blades. Used like the
// primitives of kit.js: each returns a function that makes its geometry later.
import * as THREE from 'three';
import { ball, level } from './kit.js';

const PI = Math.PI;
const mix = (a, b, t) => a.map((v, i) => v + ((b[i] ?? v) - v) * t);

/** A cross-section [x, y, half width, up, down = up], or the point [x, y] that closes an end. */
const full = ([x, y, w = 0, up = 0, down = up]) => [x, y, w, up, down];

/** The cross-section at share t of the way through `sections`. */
function along(sections, t) {
  const at = Math.min(Math.max(t, 0), 1) * (sections.length - 1), i = Math.min(Math.floor(at), sections.length - 2);
  return mix(full(sections[i]), full(sections[i + 1]), at - i);
}

/** Between b and c on a smooth curve through a, b, c, d. */
const curve = (a, b, c, d, t) => b.map((v, i) => 0.5 * (2 * v + (c[i] - a[i]) * t
  + (2 * a[i] - 5 * v + 4 * c[i] - d[i]) * t ** 2 + (3 * v - a[i] - 3 * c[i] + d[i]) * t ** 3));

/** A list of points or cross-sections with `extra` more on a smooth curve between every two. */
function smoothed(list, extra) {
  if (!extra) return list;
  const out = [];
  for (let i = 0; i < list.length - 1; i++) {
    const [a, b, c, d] = [list[i - 1] ?? list[i], list[i], list[i + 1], list[i + 2] ?? list[i + 1]];
    for (let j = 0; j <= extra; j++) out.push(curve(a, b, c, d, j / (extra + 1)));
  }
  return [...out, list.at(-1)];
}

/**
 * A body drawn through cross-sections from tail to head (rising x), `seg` sides round. arc: [from, to] in radians, 0 at +Z and up over
 * the back, leaves the rest open (a shell); a whole body is closed at both ends.
 */
export function hide(sections, seg = 7, arc = null) {
  const T = level(), n = seg + 2 * T;
  const rings = smoothed(sections.map(full), T).map(([x, y, ...size]) => [x, y, ...size.map((v) => Math.max(0, v))]);
  const [from, to] = arc ?? [0, 2 * PI];
  return () => {
    const at = [], index = [], cols = n + 1;
    for (const [x, y, w, up, down] of rings) {
      for (let j = 0; j <= n; j++) {
        const a = from + ((to - from) * j) / n, s = Math.sin(a);
        at.push(x, y + s * (s > 0 ? up : down), Math.cos(a) * w);
      }
    }
    for (let r = 0; r < rings.length - 1; r++) {
      const [tail, head] = [r, r + 1].map((i) => rings[i][2] < 1e-4 && rings[i][3] < 1e-4); // an end drawn to a point
      for (let j = 0; j < n; j++) {
        const a = r * cols + j, d = a + cols;
        if (!tail) index.push(a, d, a + 1);
        if (!head) index.push(d, d + 1, a + 1);
      }
    }
    if (!arc) {
      for (const [r, turned] of [[0, 0], [rings.length - 1, 1]]) {
        const [x, y, w] = rings[r], centre = at.length / 3;
        if (w < 1e-4) continue;
        at.push(x, y, 0);
        for (let j = 0; j < n; j++) index.push(centre, r * cols + j + turned, r * cols + j + 1 - turned);
      }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    if (!arc) weld(g, rings.length, cols);
    return g;
  };
}

/** Gives the first and the last side of each ring the same normal, so that no edge shows where a hide closes. */
function weld(g, rings, cols) {
  const N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let r = 0; r < rings; r++) {
    const i = r * cols, j = i + cols - 1;
    a.fromBufferAttribute(N, i).add(b.fromBufferAttribute(N, j)).normalize();
    N.setXYZ(i, a.x, a.y, a.z);
    N.setXYZ(j, a.x, a.y, a.z);
  }
}

const OVER = [-0.15, PI + 0.15]; // from flank to flank over the back

/**
 * Covers a body with `n` shell bands that overlap like roof tiles toward the tail; o: seg, arc, lap (share of a band), flare
 * (× at its rear edge), m: materials by turns, and the parts' joints by band.
 */
export function bands(k, sections, n, { seg = 7, arc = OVER, lap = 0.35, flare = 1.07, m = ['plate', 'armor'], joint = () => null } = {}) {
  const wide = ([x, y, w, up, down], s) => [x, y, w * s, up * s, down * s];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1 + lap) / n;
    const cut = [wide(along(sections, t0), flare), along(sections, (t0 + t1) / 2), wide(along(sections, t1), 0.97)];
    k.body(hide(cut, seg, arc), { m: m[i % m.length], ...joint(i) });
  }
}

/** Which way round an outline [[x, y], ...] runs: +1 against the clock. */
const winding = (points) => Math.sign(points.reduce((sum, [x, y], i) => {
  const [u, v] = points[(i + 1) % points.length];
  return sum + x * v - u * y;
}, 0));

/** An outline [[x, y], ...] with thin edges, `thick` deep in its middle along Z: blades, claws, fins, sails. The middle has to see every corner. */
export const blade = (points, thick) => () => {
  const at = [], n = points.length, turn = winding(points);
  const mid = [0, 1].map((i) => points.reduce((sum, p) => sum + p[i], 0) / n);
  points.forEach((p, i) => {
    const q = points[(i + 1) % n], [a, b] = turn > 0 ? [p, q] : [q, p];
    at.push(...mid, thick / 2, ...a, 0, ...b, 0, ...mid, -thick / 2, ...b, 0, ...a, 0);
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
};

/** A flat outline made `thick` deep along Z, centred, its rims chamfered where the model is a fine one: shovels, cheeks, hoods. */
export const plate = (points, thick) => {
  const chamfer = level() ? thick * 0.3 : 0;
  return () => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: thick - 2 * chamfer, bevelEnabled: chamfer > 0, bevelThickness: chamfer, bevelSize: chamfer, bevelOffset: -chamfer, bevelSegments: 1,
  }).translate(0, 0, chamfer - thick / 2);
};

/**
 * A curved slab: the closed outline [[distance, height], ...], listed against the clock, swung `half` radians to each side of +X about
 * the vertical axis. Shields, visors, lips.
 */
export function slab(outline, half, seg = 6) {
  const n = seg + 2 * level();
  return () => {
    const at = [], index = [];
    const put = ([r, y], j) => { const a = half * ((2 * j) / n - 1); at.push(Math.cos(a) * r, y, Math.sin(a) * r); };
    outline.forEach((p, i) => { // one smooth strip per side of the outline, with sharp edges between them
      const q = outline[(i + 1) % outline.length], base = at.length / 3;
      for (let j = 0; j <= n; j++) { put(p, j); put(q, j); }
      for (let a = base; a < base + 2 * n; a += 2) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    });
    for (const j of [0, n]) {
      const base = at.length / 3;
      outline.forEach((p) => put(p, j));
      for (let i = 1; i < outline.length - 1; i++) index.push(base, base + (j ? i : i + 1), base + (j ? i + 1 : i));
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
}

/** Rotation that turns +Y toward (x, y, z): for domes and spikes that stand on a round body. */
export const facing = (x, y, z) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());

/** A stretched ball from a to b, w thick: muscle and armour round a limb. */
export function bulge(k, a, b, w, o = {}) {
  const d = b.map((v, i) => v - a[i]);
  k.body(ball(1, o.fine ?? 0), { at: a.map((v, i) => v + d[i] / 2), quat: facing(...d), scale: [w, Math.hypot(...d) / 2, w * (o.flat ?? 1)],
    m: 'armor', ...o });
}

/** The side of a tube from ring a to ring b ({at, along, side, r}), n sides round; its normals run on into the next piece. */
const pipe = (a, b, n) => () => {
  const at = [], normals = [], out = new THREE.Vector3(), turn = new THREE.Quaternion();
  const corner = ({ at: c, along: t, side, r }, j) => {
    out.copy(side).applyQuaternion(turn.setFromAxisAngle(t, (j / n) * 2 * PI));
    at.push(c.x + out.x * r, c.y + out.y * r, c.z + out.z * r);
    normals.push(out.x, out.y, out.z);
  };
  for (let j = 0; j < n; j++) for (const [ring, i] of [[a, j], [a, j + 1], [b, j], [b, j], [a, j + 1], [b, j + 1]]) corner(ring, i);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
};

/**
 * A horn, tail or hose bent through `points`: w thick at its root and w × tip at its end, `seg` sides round. sway: {phase, k} swings it
 * sideways in the walk, more toward its end, null keeps it out of the sway around it; any other joint holds the whole of it.
 */
export function horn(k, points, w, { tip = 0.1, seg = 5, sway, ...o } = {}) {
  const T = level(), line = smoothed(points, T).map((p) => new THREE.Vector3(...p)), last = line.length - 1, n = seg + T;
  const rings = [];
  let side = null;
  line.forEach((at, i) => {
    const along = line[Math.min(i + 1, last)].clone().sub(line[Math.max(i - 1, 0)]).normalize();
    side ??= new THREE.Vector3(0, 0, 1);
    side = side.clone().addScaledVector(along, -side.dot(along)).normalize(); // points run ahead or up, never along Z alone
    rings.push({ at, along, side, r: w * (1 + (tip - 1) * (i / last)) });
  });
  for (let i = 0; i < last; i++) {
    const swing = (j) => (sway ? sway.k * (j / last) ** 2 : 0);
    const part = { m: 'armor', pivot: sway ? undefined : points[points.length >> 1], ...o }; // a wreck sheds it whole
    if (sway !== undefined) part.sway = sway && { phase: sway.phase, seg: [line[i].toArray(), line[i + 1].toArray(), swing(i), swing(i + 1)] };
    k.body(pipe(rings[i], rings[i + 1], n), part);
  }
}

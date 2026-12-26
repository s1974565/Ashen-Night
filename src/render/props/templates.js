// Unit shapes the prop builder copies pieces from: boxes, cylinders, roofs, cards, stones and blobs as plain arrays.
import { valueNoise } from '../../core/noise.js';

const units = new WeakMap(), named = new WeakMap();

/** Step generator: make the unit templates shared by every builder (CPU arrays only; kept for the page's lifetime). */
export function* buildTemplates(THREE) {
  if (!units.has(THREE)) units.set(THREE, yield* makeUnits(THREE));
}

/** The unit templates; buildTemplates must have run. */
export const unitTemplates = (THREE) => units.get(THREE);

/** A named template made once from make(THREE) -> BufferGeometry (real-size models use uv mode 'solid'). */
export function namedTemplate(THREE, key, make, mode) {
  if (!named.has(THREE)) named.set(THREE, new Map());
  const m = named.get(THREE);
  if (!m.has(key)) {
    const g = make(THREE);
    if (!g.attributes.normal) g.computeVertexNormals();
    m.set(key, fromGeometry(g, mode));
  }
  return m.get(key);
}

/**
 * Template {pos, nrm, uv, idx, count, uvMode} from a geometry. uvMode: 'planar' (world-unit uv across each face), 'solid' (the
 * same at real size, without face edges), 'wrap' (around an upright cylinder), 'raw' (0..1 as modelled), 'none'.
 */
function fromGeometry(g, uvMode, dropFaces = null) {
  const pos = Float32Array.from(g.attributes.position.array), nrm = Float32Array.from(g.attributes.normal.array);
  const uv = g.attributes.uv ? Float32Array.from(g.attributes.uv.array) : new Float32Array((pos.length / 3) * 2);
  let idx = g.index ? Array.from(g.index.array) : Array.from({ length: pos.length / 3 }, (_, i) => i);
  if (dropFaces) idx = idx.filter((_, i) => !dropFaces(Math.floor(i / 6)));
  g.dispose();
  return { pos, nrm, uv, idx: Uint32Array.from(idx), count: pos.length / 3, uvMode };
}

/** Weathered stone: an icosphere pushed by ridged multi-octave noise and faint strata, sheared by two fracture planes, flat underneath. */
function stone(THREE, seed, detail) {
  const merged = mergeVerts(THREE, new THREE.IcosahedronGeometry(0.5, detail));
  const p = merged.attributes.position;
  const cuts = [0, 1].map((i) => {
    const a = (seed * 2.39 + i * 2.1) % 6.28, e = 0.2 + 0.5 * valueNoise(seed, i * 7, 3);
    return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), 0.3 + 0.08 * valueNoise(i, seed, 9)];
  });
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let k = 0.8;
    for (let o = 0, amp = 0.36, fr = 2.1; o < 4; o++, amp *= 0.5, fr *= 2.13) {
      const nv = valueNoise(x * fr + seed * 7.3 + o * 3.1, z * fr + y * fr * 0.9 + o * 1.7, seed + o * 11);
      k += (o === 0 ? nv : 1 - Math.abs(nv * 2 - 1)) * amp - amp * 0.5;
    }
    k += 0.025 * Math.sin(y * 26 + valueNoise(x * 3, z * 3, seed) * 4);
    let px = x * k, py = y * k, pz = z * k;
    for (const [nx, ny, nz, d] of cuts) {
      const over = px * nx + py * ny + pz * nz - d;
      if (over > 0) { px -= nx * over * 0.85; py -= ny * over * 0.85; pz -= nz * over * 0.85; }
    }
    if (py < -0.12) py = -0.12 + (py + 0.12) * 0.25;
    p.setXYZ(i, px, py, pz);
  }
  merged.computeVertexNormals();
  return merged;
}

/** Indexed copy with coincident vertices merged (smooth normals across the old seams); the two sides of zero stay apart. */
export function mergeVerts(THREE, geo) {
  const src = geo.attributes.position.array, count = src.length / 3, seen = new Map(), pos = [], ids = new Uint32Array(count);
  const code = (v) => Math.round(Math.abs(v) * 1e4) * 2 + (v < 0 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2], key = `${code(x)},${code(y)},${code(z)}`;
    let id = seen.get(key);
    if (id === undefined) { seen.set(key, (id = pos.length / 3)); pos.push(x, y, z); }
    ids[i] = id;
  }
  geo.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(geo.index ? Array.from(geo.index.array, (i) => ids[i]) : Array.from(ids));
  return g;
}

/** Polygon soup -> geometry: quads/triangles as arrays of [x, y, z] points (counter-clockwise from outside). */
function polys(THREE, faces) {
  const pos = [];
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) pos.push(...f[0], ...f[i], ...f[i + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Soft lumpy sphere (blob canopies, bin bags). */
function blob(THREE, seed, amp) {
  const g = new THREE.SphereGeometry(0.5, 12, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 - amp * 0.5 + valueNoise(x * 3.1 + seed * 7, z * 3.1 + y * 2.3, seed) * amp;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}

function* makeUnits(THREE) {
  const lo = -0.5, hi = 0.5, T = { rocks: [], rocksLow: [], blobs: [] };
  const make = {
    box: () => fromGeometry(new THREE.BoxGeometry(1, 1, 1), 'planar'),
    // box without its bottom face (most pieces sit on something)
    block: () => fromGeometry(new THREE.BoxGeometry(1, 1, 1), 'planar', (face) => face === 3),
    cyl: () => fromGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), 'wrap'),
    cyl8: () => fromGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), 'wrap'),
    pole: () => fromGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true), 'wrap'),
    taper: () => fromGeometry(new THREE.CylinderGeometry(0.32, 0.5, 1, 8), 'wrap'),
    cone: () => fromGeometry(new THREE.ConeGeometry(0.5, 1, 10), 'wrap'),
    cone6: () => fromGeometry(new THREE.ConeGeometry(0.5, 1, 6), 'wrap'),
    ball: () => fromGeometry(new THREE.SphereGeometry(0.5, 14, 9), 'wrap'),
    ball6: () => fromGeometry(new THREE.SphereGeometry(0.5, 8, 5), 'wrap'),
    dome: () => fromGeometry(new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'wrap'),
    torus: () => fromGeometry(new THREE.TorusGeometry(0.36, 0.14, 6, 14), 'wrap'),
    plane: () => fromGeometry(new THREE.PlaneGeometry(1, 1), 'planar'),
    lightCone: () => fromGeometry(new THREE.ConeGeometry(0.5, 1, 16, 1, true), 'raw'),
    blade: () => fromGeometry(new THREE.ConeGeometry(0.5, 1, 3, 1, true), 'none'),
    // gable roof: ridge along X at the top, eaves along Z = +-0.5 at the bottom
    gable: () => fromGeometry(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [hi, hi, 0], [lo, hi, 0]], [[hi, lo, lo], [lo, lo, lo], [lo, hi, 0], [hi, hi, 0]],
      [[hi, lo, hi], [hi, lo, lo], [hi, hi, 0]], [[lo, lo, lo], [lo, lo, hi], [lo, hi, 0]],
    ]), 'planar'),
    // hip roof: ridge from x = -0.25 to 0.25
    hip: () => fromGeometry(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [0.25, hi, 0], [-0.25, hi, 0]], [[hi, lo, lo], [lo, lo, lo], [-0.25, hi, 0], [0.25, hi, 0]],
      [[hi, lo, hi], [hi, lo, lo], [0.25, hi, 0]], [[lo, lo, lo], [lo, lo, hi], [-0.25, hi, 0]],
    ]), 'planar'),
    pyramid: () => fromGeometry(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [0, hi, 0]], [[hi, lo, hi], [hi, lo, lo], [0, hi, 0]],
      [[hi, lo, lo], [lo, lo, lo], [0, hi, 0]], [[lo, lo, lo], [lo, lo, hi], [0, hi, 0]],
    ]), 'planar'),
    // lean-to wedge: high edge at z = -0.5, low edge at z = +0.5
    wedge: () => fromGeometry(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [hi, hi, lo], [lo, hi, lo]], [[hi, lo, lo], [lo, lo, lo], [lo, hi, lo], [hi, hi, lo]],
      [[hi, lo, hi], [hi, lo, lo], [hi, hi, lo]], [[lo, lo, lo], [lo, lo, hi], [lo, hi, lo]],
    ]), 'planar'),
    // branch: open six-sided taper (tree limbs, twigs)
    limb: () => fromGeometry(new THREE.CylinderGeometry(0.3, 0.5, 1, 6, 1, true), 'wrap'),
    // leaf / needle card: unit quad in the XY plane, raw 0..1 uv
    card: () => fromGeometry(new THREE.PlaneGeometry(1, 1), 'raw'),
  };
  for (const key of Object.keys(make)) {
    T[key] = make[key]();
    yield;
  }
  // smooth noisy stones (rocksLow: fewer triangles for 'low' quality), uvs unused (the rock shader is triplanar)
  for (const [list, detail] of [[T.rocks, 2], [T.rocksLow, 1]]) for (let i = 0; i < 6; i++) {
    list.push(fromGeometry(stone(THREE, i, detail), 'none'));
    yield;
  }
  for (let i = 0; i < 4; i++) {
    const g = blob(THREE, i + 11, 0.42);
    g.computeVertexNormals();
    T.blobs.push(fromGeometry(g, 'none'));
    yield;
  }
  return T;
}

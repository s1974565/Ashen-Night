import type * as Three from 'three';
// Unit shapes the prop builder copies pieces from: boxes, cylinders, roofs, cards, stones and blobs as plain arrays.
import { valueNoise } from '../../core/noise.ts';

export type Template = ReturnType<typeof fromGeometry>;
export type MakeTemplate = (three: typeof Three) => Three.BufferGeometry;
type Units = ReturnType<typeof makeUnits> extends Generator<unknown, infer Result> ? Result : never;

const units = new WeakMap<typeof Three, Units>(), named = new WeakMap<typeof Three, Map<string, Template>>();

/** Step generator: make the unit templates shared by every builder (CPU arrays only; kept for the page's lifetime). */
export function* buildTemplates(THREE: typeof Three) {
  if (!units.has(THREE)) units.set(THREE, yield* makeUnits(THREE));
}

/** The unit templates; buildTemplates must have run. */
export function unitTemplates(THREE: typeof Three) {
  const templates = units.get(THREE);
  if (!templates) throw new Error('Build prop templates before placing props');
  return templates;
}

/** A named template made once from make(THREE) -> BufferGeometry (real-size models use uv mode 'solid'). */
export function namedTemplate(THREE: typeof Three, key: string, make: MakeTemplate, mode: string) {
  let templates = named.get(THREE);
  if (!templates) {
    templates = new Map<string, Template>();
    named.set(THREE, templates);
  }
  const cached = templates.get(key);
  if (cached) return cached;
  const geometry = make(THREE);
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const template = fromGeometry(geometry, mode);
  templates.set(key, template);
  return template;
}

/**
 * Template {pos, nrm, uv, idx, count, uvMode} from a geometry. uvMode: 'planar' (world-unit uv across each face), 'solid' (the
 * same at real size, without face edges), 'wrap' (around an upright cylinder), 'raw' (0..1 as modelled), 'none'.
 */
function fromGeometry(geometry: Three.BufferGeometry, uvMode: string, dropFaces: ((face: number) => boolean) | null = null) {
  const pos = Float32Array.from(geometry.attributes.position.array), nrm = Float32Array.from(geometry.attributes.normal.array);
  const uv = geometry.attributes.uv ? Float32Array.from(geometry.attributes.uv.array) : new Float32Array((pos.length / 3) * 2);
  let idx = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: pos.length / 3 }, (_, index) => index);
  if (dropFaces) idx = idx.filter((_, index) => !dropFaces(Math.floor(index / 6)));
  geometry.dispose();
  return { pos, nrm, uv, idx: Uint32Array.from(idx), count: pos.length / 3, uvMode };
}

/** Weathered stone: an icosphere pushed by ridged multi-octave noise and faint strata, sheared by two fracture planes, flat underneath. */
function stone(THREE: typeof Three, seed: number, detail: number) {
  const merged = mergeVerts(THREE, new THREE.IcosahedronGeometry(0.5, detail));
  const point = merged.attributes.position;
  const cuts = [0, 1].map((index) => {
    const angle = (seed * 2.39 + index * 2.1) % 6.28, entry = 0.2 + 0.5 * valueNoise(seed, index * 7, 3);
    return [Math.cos(angle) * Math.cos(entry), Math.sin(entry), Math.sin(angle) * Math.cos(entry), 0.3 + 0.08 * valueNoise(index, seed, 9)];
  });
  for (let index = 0; index < point.count; index++) {
    const posX = point.getX(index), posY = point.getY(index), posZ = point.getZ(index);
    let offset = 0.8;
    for (let localOffset = 0, amp = 0.36, fr = 2.1; localOffset < 4; localOffset++, amp *= 0.5, fr *= 2.13) {
      const nv = valueNoise(posX * fr + seed * 7.3 + localOffset * 3.1, posZ * fr + posY * fr * 0.9 + localOffset * 1.7, seed + localOffset * 11);
      offset += (localOffset === 0 ? nv : 1 - Math.abs(nv * 2 - 1)) * amp - amp * 0.5;
    }
    offset += 0.025 * Math.sin(posY * 26 + valueNoise(posX * 3, posZ * 3, seed) * 4);
    let px = posX * offset, py = posY * offset, pz = posZ * offset;
    for (const [nx, ny, nz, depth] of cuts) {
      const over = px * nx + py * ny + pz * nz - depth;
      if (over > 0) { px -= nx * over * 0.85; py -= ny * over * 0.85; pz -= nz * over * 0.85; }
    }
    if (py < -0.12) py = -0.12 + (py + 0.12) * 0.25;
    point.setXYZ(index, px, py, pz);
  }
  merged.computeVertexNormals();
  return merged;
}

/** Indexed copy with coincident vertices merged (smooth normals across the old seams); the two sides of zero stay apart. */
export function mergeVerts(THREE: typeof Three, geo: Three.BufferGeometry) {
  const src = geo.attributes.position.array, count = src.length / 3, seen = new Map<string, number>(), pos: number[] = [], ids = new Uint32Array(count);
  const code = (value: number) => Math.round(Math.abs(value) * 1e4) * 2 + (value < 0 ? 1 : 0);
  for (let index = 0; index < count; index++) {
    const posX = src[index * 3], posY = src[index * 3 + 1], posZ = src[index * 3 + 2], key = `${code(posX)},${code(posY)},${code(posZ)}`;
    let id = seen.get(key);
    if (id === undefined) { seen.set(key, (id = pos.length / 3)); pos.push(posX, posY, posZ); }
    ids[index] = id;
  }
  geo.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(geo.index ? Array.from(geo.index.array, (index) => ids[index]) : Array.from(ids));
  return geometry;
}

/** Polygon soup -> geometry: quads/triangles as arrays of [x, y, z] points (counter-clockwise from outside). */
function polys(THREE: typeof Three, faces: number[][][]) {
  const pos: number[] = [];
  for (const factor of faces) for (let index = 1; index < factor.length - 1; index++) pos.push(...factor[0], ...factor[index], ...factor[index + 1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Soft lumpy sphere (blob canopies, bin bags). */
function blob(THREE: typeof Three, seed: number, amp: number) {
  const geometry = new THREE.SphereGeometry(0.5, 12, 8);
  const point = geometry.attributes.position;
  for (let index = 0; index < point.count; index++) {
    const posX = point.getX(index), posY = point.getY(index), posZ = point.getZ(index);
    const offset = 1 - amp * 0.5 + valueNoise(posX * 3.1 + seed * 7, posZ * 3.1 + posY * 2.3, seed) * amp;
    point.setXYZ(index, posX * offset, posY * offset, posZ * offset);
  }
  return geometry;
}

function* makeUnits(THREE: typeof Three) {
  const lo = -0.5, hi = 0.5;
  function* piece(...args: Parameters<typeof fromGeometry>) {
    const template = fromGeometry(...args);
    yield;
    return template;
  }
  const rocks: Template[] = [], rocksLow: Template[] = [], blobs: Template[] = [];
  const templates = {
    rocks, rocksLow, blobs,
    box: yield* piece(new THREE.BoxGeometry(1, 1, 1), 'planar'),
    // box without its bottom face (most pieces sit on something)
    block: yield* piece(new THREE.BoxGeometry(1, 1, 1), 'planar', (face) => face === 3),
    cyl: yield* piece(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), 'wrap'),
    cyl8: yield* piece(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), 'wrap'),
    pole: yield* piece(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true), 'wrap'),
    taper: yield* piece(new THREE.CylinderGeometry(0.32, 0.5, 1, 8), 'wrap'),
    cone: yield* piece(new THREE.ConeGeometry(0.5, 1, 10), 'wrap'),
    cone6: yield* piece(new THREE.ConeGeometry(0.5, 1, 6), 'wrap'),
    ball: yield* piece(new THREE.SphereGeometry(0.5, 14, 9), 'wrap'),
    ball6: yield* piece(new THREE.SphereGeometry(0.5, 8, 5), 'wrap'),
    dome: yield* piece(new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'wrap'),
    torus: yield* piece(new THREE.TorusGeometry(0.36, 0.14, 6, 14), 'wrap'),
    plane: yield* piece(new THREE.PlaneGeometry(1, 1), 'planar'),
    lightCone: yield* piece(new THREE.ConeGeometry(0.5, 1, 16, 1, true), 'raw'),
    blade: yield* piece(new THREE.ConeGeometry(0.5, 1, 3, 1, true), 'none'),
    // gable roof: ridge along X at the top, eaves along Z = +-0.5 at the bottom
    gable: yield* piece(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [hi, hi, 0], [lo, hi, 0]], [[hi, lo, lo], [lo, lo, lo], [lo, hi, 0], [hi, hi, 0]],
      [[hi, lo, hi], [hi, lo, lo], [hi, hi, 0]], [[lo, lo, lo], [lo, lo, hi], [lo, hi, 0]],
    ]), 'planar'),
    // hip roof: ridge from x = -0.25 to 0.25
    hip: yield* piece(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [0.25, hi, 0], [-0.25, hi, 0]], [[hi, lo, lo], [lo, lo, lo], [-0.25, hi, 0], [0.25, hi, 0]],
      [[hi, lo, hi], [hi, lo, lo], [0.25, hi, 0]], [[lo, lo, lo], [lo, lo, hi], [-0.25, hi, 0]],
    ]), 'planar'),
    pyramid: yield* piece(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [0, hi, 0]], [[hi, lo, hi], [hi, lo, lo], [0, hi, 0]],
      [[hi, lo, lo], [lo, lo, lo], [0, hi, 0]], [[lo, lo, lo], [lo, lo, hi], [0, hi, 0]],
    ]), 'planar'),
    // lean-to wedge: high edge at z = -0.5, low edge at z = +0.5
    wedge: yield* piece(polys(THREE, [
      [[lo, lo, hi], [hi, lo, hi], [hi, hi, lo], [lo, hi, lo]], [[hi, lo, lo], [lo, lo, lo], [lo, hi, lo], [hi, hi, lo]],
      [[hi, lo, hi], [hi, lo, lo], [hi, hi, lo]], [[lo, lo, lo], [lo, lo, hi], [lo, hi, lo]],
    ]), 'planar'),
    // branch: open six-sided taper (tree limbs, twigs)
    limb: yield* piece(new THREE.CylinderGeometry(0.3, 0.5, 1, 6, 1, true), 'wrap'),
    // leaf / needle card: unit quad in the XY plane, raw 0..1 uv
    card: yield* piece(new THREE.PlaneGeometry(1, 1), 'raw'),
  };
  // smooth noisy stones (rocksLow: fewer triangles for 'low' quality), uvs unused (the rock shader is triplanar)
  for (const [list, detail] of [[templates.rocks, 2], [templates.rocksLow, 1]] as const) for (let index = 0; index < 6; index++) {
    list.push(fromGeometry(stone(THREE, index, detail), 'none'));
    yield;
  }
  for (let index = 0; index < 4; index++) {
    const geometry = blob(THREE, index + 11, 0.42);
    geometry.computeVertexNormals();
    templates.blobs.push(fromGeometry(geometry, 'none'));
    yield;
  }
  return templates;
}

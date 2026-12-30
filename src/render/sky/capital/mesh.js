// The capital as one mesh: walls, veils of haze between them, lights and beams in a single draw call, back to front (it writes no depth,
// so the order of its triangles is what hides one tower behind another). material.js draws it.
import { CAPITAL, RENDER } from '../../../config/index.js';
import { hash2 } from '../../../core/noise.js';
import { capitalPlan } from './plan.js';

const C = RENDER.sky.capital;
/** What a triangle is (material.js). */
export const PART = { wall: 0, light: 1, beam: 2, veil: 3, glow: 4, land: 5 };
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const CHAMFER = 0.2; // share of a tower's width that turns away at each edge

/** Whether what stands at (x, z) loses its power with the eastern half: block by block along a border that wanders, and here and there a house with a generator of its own keeps its light. */
function fails(x, z, seed) {
  const D = C.dark;
  return x > D.from + D.wander * Math.sin(z / D.bay) + D.ragged * hash2(Math.floor(z / D.block), 0, 57) && hash2(Math.floor(seed * 4096), 0, 59) >= D.keep;
}

/** Collects quads: four corners, each with its place, two vec4 and a vec3. */
function quads() {
  const pos = [], a = [], b = [], way = [], index = [];
  return {
    add(corners) {
      const n = pos.length / 3;
      for (const [p, qa, qb, w] of corners) { pos.push(...p); a.push(...qa); b.push(...qb); way.push(...w); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    },
    geometry(THREE) {
      const geo = new THREE.BufferGeometry();
      for (const [name, data, size] of [['position', pos, 3], ['cityA', a, 4], ['cityB', b, 4], ['way', way, 3]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
      geo.setIndex(index);
      return geo;
    },
  };
}

/** The outline of a ring seen from the north: [x, z] from its left flank to its right one. */
function outline({ x, z, w, d }) {
  const c = Math.min(w, d) * CHAMFER, l = x - w / 2, r = x + w / 2, n = z - d / 2, s = z + d / 2;
  return [[l, s], [l, n + c], [l + c, n], [r - c, n], [r, n + c], [r, s]];
}

/** The faces of a mass that look north: rings joined from the foot up. `way`: where a face looks (rad), the z of the mass, the height of its top (below 0: a slender
 * one, bare toward its tip). */
function mass(out, m) {
  const east = fails(m.x, m.z, m.seed) ? 1 : 0, skip = m.x > 0 ? 4 : 0; // the flank turned away from the middle is never seen
  const { y: top, w: tip } = m.rings[m.rings.length - 1], slim = tip < 0.3 * m.rings[0].w && m.rings[0].w < 0.36 * top;
  for (let i = 1; i < m.rings.length; i++) {
    const lo = m.rings[i - 1], hi = m.rings[i];
    if (hi.y - lo.y < 1) continue;
    const P = outline(lo), Q = outline(hi);
    let u = 0;
    for (let k = 0; k < 5; k++) {
      const [[x0, z0], [x1, z1]] = [P[k], P[k + 1]], len = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / (len || 1), nz = -(x1 - x0) / (len || 1);
      const from = u;
      u += len;
      if (k === skip || (m.wall && k !== 2) || (m.low && (k === 1 || k === 3))) continue;
      const bTag = [PART.wall, m.seed, m.lit, east], n = [Math.atan2(nx, nz), m.z, slim ? -top : top], [X0, Z0] = Q[k], [X1, Z1] = Q[k + 1];
      const corner = (x, y, z, along, across) => [[x, y, z], m.arm ? [across + k * 10, y, x, 3] : [along + k * 777, y, m.glow, m.outside ? -1 : m.great ? 1 : m.wall ? 2 : 0], bTag, n];
      const mid = from + len / 2, half = Math.hypot(X1 - X0, Z1 - Z0) / 2;
      out.add([corner(x0, lo.y, z0, from, 0), corner(x1, lo.y, z1, u, 1), corner(X1, hi.y, Z1, mid + half, 1), corner(X0, hi.y, Z0, mid - half, 0)]);
    }
  }
}

/** The land all around, from `from` (units of the plan) off the middle outward. */
function land(out, from) {
  const { rings, around } = C.land, corner = (r, k) => { const a = (k / around) * Math.PI * 2, d = from + r / C.unit; return [[Math.cos(a) * d, 0, Math.sin(a) * d], [0, 0, 0, 0], [PART.land, 0, 0, 0], [0, 0, 0]]; };
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < around; k++) out.add([corner(rings[i - 1], k), corner(rings[i - 1], k + 1), corner(rings[i], k + 1), corner(rings[i], k)]);
}

const meshOf = (THREE, geometry, material, name) => Object.assign(new THREE.Mesh(geometry, material), { name, frustumCulled: false });

/** Nothing but that land, for maps from which there is no capital to be seen. */
export function landMesh(THREE, material) {
  const out = quads();
  land(out, 0);
  return meshOf(THREE, out.geometry(THREE), material, 'land-below');
}

/** The mesh; material: capitalMaterial. density: share of the lesser towers. A step generator. */
export function* capitalMesh(THREE, material, density) {
  const { masses, outside, lights, beams } = capitalPlan(density), out = quads(), R = CAPITAL.radius / C.unit;
  yield;
  const flat = (part, x, y, z, w, h, seed, gain) => out.add(CORNERS.map(([cx, cy]) => [[x + cx * w, y + cy * h, z], [cx, cy, gain, 0], [part, seed, 0, 0], [0, 0, 0]]));
  flat(PART.glow, 0, 3000, R * 0.4, R * 1.3, 11000, 0.3, 1);
  const veils = [...C.veils.map(([z, h, gain]) => [0, h * 0.25, z * R, R * 1.5, h, gain]), ...C.clouds.map(([x, y, z, w, h, gain]) => [x, y * C.tall, C.middle + z, w, h, gain])]
    .sort((a, b) => b[2] - a[2]);
  let next = 0;
  for (const [n, m] of masses.entries()) {
    for (; next < veils.length && veils[next][2] >= m.z; next++) flat(PART.veil, ...veils[next].slice(0, 5), hash2(next, 0, 51), veils[next][5]);
    mass(out, m);
    if (n % 32 === 0) yield;
  }
  land(out, R); // from its foot outward, then what stands on it
  yield;
  for (const [n, m] of outside.entries()) { mass(out, m); if (n % 100 === 0) yield; }
  for (const { x, y, z, seed } of beams) out.add(CORNERS.map(([cx, cy]) => [[x, y, z], [cx, cy * 0.5 + 0.5, C.lights.beam.length, C.lights.beam.spread], [PART.beam, seed, 0, fails(x, z, seed) ? 1 : 0], [0, 0, 0]]));
  for (const { kind, x, y, z, seed, way = [0, 0, 0] } of lights) {
    const K = C.lights.kinds[kind], hue = Object.keys(C.lights.kinds).indexOf(kind);
    const power = K.dark ? 2 : K.keeps || !fails(x, z, 1) ? 0 : 1; // 1: goes out with the power, 2: burns only without it
    out.add(CORNERS.map(([cx, cy]) => [[x, y, z], [cx, cy, K.size * (0.75 + 0.5 * seed), hue], [PART.light, seed, K.code, power], way]));
  }
  yield;
  const geometry = out.geometry(THREE);
  yield;
  return meshOf(THREE, geometry, material, 'capital');
}

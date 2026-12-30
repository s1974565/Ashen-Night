import type * as Three from 'three';
import type { Mass, Ring } from './plan.ts';
// The capital as one mesh: walls, veils of haze between them, lights and beams in a single draw call, back to front (it writes no depth,
// so the order of its triangles is what hides one tower behind another). material.ts draws it.
import { CAPITAL, RENDER } from '../../../config/index.ts';
import { hash2 } from '../../../core/noise.ts';
import { capitalPlan } from './plan.ts';

const capital = RENDER.sky.capital;
/** What a triangle is (material.ts). */
export const PART = { wall: 0, light: 1, beam: 2, veil: 3, glow: 4, land: 5 };
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const CHAMFER = 0.2; // share of a tower's width that turns away at each edge

/** Whether what stands at (x, z) loses its power with the eastern half: block by block along a border that wanders, and here and there a house with a generator of its own keeps its light. */
function fails(posX: number, posZ: number, seed: number) {
  const dark = capital.dark;
  return posX > dark.from + dark.wander * Math.sin(posZ / dark.bay) + dark.ragged * hash2(Math.floor(posZ / dark.block), 0, 57) && hash2(Math.floor(seed * 4096), 0, 59) >= dark.keep;
}

/** Collects quads: four corners, each with its place, two vec4 and a vec3. */
function quads() {
  const pos: number[] = [], start: number[] = [], end: number[] = [], way: number[] = [], index: number[] = [];
  return {
    add(corners: number[][][]) {
      const count = pos.length / 3;
      for (const [point, qa, qb, width] of corners) { pos.push(...point); start.push(...qa); end.push(...qb); way.push(...width); }
      index.push(count, count + 1, count + 2, count, count + 2, count + 3);
    },
    geometry(THREE: typeof Three) {
      const geo = new THREE.BufferGeometry();
      for (const [name, data, size] of [['position', pos, 3], ['cityA', start, 4], ['cityB', end, 4], ['way', way, 3]] as const) geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
      geo.setIndex(index);
      return geo;
    },
  };
}

/** The outline of a ring seen from the north: [x, z] from its left flank to its right one. */
function outline({ x: posX, z: posZ, w: width, d: depth }: Ring) {
  const chamfer = Math.min(width, depth) * CHAMFER, left = posX - width / 2, right = posX + width / 2, count = posZ - depth / 2, south = posZ + depth / 2;
  return [[left, south], [left, count + chamfer], [left + chamfer, count], [right - chamfer, count], [right, count + chamfer], [right, south]];
}

/** The faces of a mass that look north: rings joined from the foot up. `way`: where a face looks (rad), the z of the mass, the height of its top (below 0: a slender
 * one, bare toward its tip). */
function mass(out: ReturnType<typeof quads>, inputMass: Mass) {
  const east = fails(inputMass.x, inputMass.z, inputMass.seed) ? 1 : 0, skip = inputMass.x > 0 ? 4 : 0; // the flank turned away from the middle is never seen
  const { y: top, w: tip } = inputMass.rings[inputMass.rings.length - 1], slim = tip < 0.3 * inputMass.rings[0].w && inputMass.rings[0].w < 0.36 * top;
  for (let index = 1; index < inputMass.rings.length; index++) {
    const lo = inputMass.rings[index - 1], hi = inputMass.rings[index];
    if (hi.y - lo.y < 1) continue;
    const lowOutline = outline(lo), highOutline = outline(hi);
    let localAlong = 0;
    for (let column = 0; column < 5; column++) {
      const [[x0, z0], [x1, z1]] = [lowOutline[column], lowOutline[column + 1]], len = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / (len || 1), nz = -(x1 - x0) / (len || 1);
      const from = localAlong;
      localAlong += len;
      if (column === skip || (inputMass.wall && column !== 2) || (inputMass.low && (column === 1 || column === 3))) continue;
      const bTag = [PART.wall, inputMass.seed, inputMass.lit, east], count = [Math.atan2(nx, nz), inputMass.z, slim ? -top : top], [X0, Z0] = highOutline[column], [X1, Z1] = highOutline[column + 1];
      const corner = (posX: number, posY: number, posZ: number, along: number, across: number) => [
        [posX, posY, posZ],
        inputMass.arm ? [across + column * 10, posY, posX, 3] : [along + column * 777, posY, inputMass.glow, inputMass.outside ? -1 : inputMass.great ? 1 : inputMass.wall ? 2 : 0],
        bTag, count
      ];
      const mid = from + len / 2, half = Math.hypot(X1 - X0, Z1 - Z0) / 2;
      out.add([corner(x0, lo.y, z0, from, 0), corner(x1, lo.y, z1, localAlong, 1), corner(X1, hi.y, Z1, mid + half, 1), corner(X0, hi.y, Z0, mid - half, 0)]);
    }
  }
}

/** The land all around, from `from` (units of the plan) off the middle outward. */
function land(out: ReturnType<typeof quads>, from: number) {
  const { rings, around } = capital.land, corner = (radius: number, offset: number) => { const angle = (offset / around) * Math.PI * 2, distance = from + radius / capital.unit; return [[Math.cos(angle) * distance, 0, Math.sin(angle) * distance], [0, 0, 0, 0], [PART.land, 0, 0, 0], [0, 0, 0]]; };
  for (let index = 1; index < rings.length; index++) for (let column = 0; column < around; column++) out.add([
    corner(rings[index - 1], column), corner(rings[index - 1], column + 1), corner(rings[index], column + 1),
    corner(rings[index], column)
  ]);
}

const meshOf = (THREE: typeof Three, geometry: Three.BufferGeometry, material: Three.ShaderMaterial, name: string) => Object.assign(new THREE.Mesh(geometry, material), { name, frustumCulled: false });

/** Nothing but that land, for maps from which there is no capital to be seen. */
export function landMesh(THREE: typeof Three, material: Three.ShaderMaterial) {
  const out = quads();
  land(out, 0);
  return meshOf(THREE, out.geometry(THREE), material, 'land-below');
}

/** The mesh; material: capitalMaterial. density: share of the lesser towers. A step generator. */
export function* capitalMesh(THREE: typeof Three, material: Three.ShaderMaterial, density: number) {
  const { masses, outside, lights, beams } = capitalPlan(density), out = quads(), radius = CAPITAL.radius / capital.unit;
  yield;
  const flat = (
    part: number, posX: number, posY: number, posZ: number, width: number, height: number, seed: number,
    gain: number
  ) => out.add(CORNERS.map(([cx, cy]) => [[posX + cx * width, posY + cy * height, posZ], [cx, cy, gain, 0], [part, seed, 0, 0], [0, 0, 0]]));
  flat(PART.glow, 0, 3000, radius * 0.4, radius * 1.3, 11000, 0.3, 1);
  const veils = [
    ...capital.veils.map(([posZ, height, gain]) => [0, height * 0.25, posZ * radius, radius * 1.5, height, gain]),
    ...capital.clouds.map(([posX, posY, posZ, width, height, gain]) => [posX, posY * capital.tall, capital.middle + posZ, width, height, gain])
  ]
    .sort((first, second) => second[2] - first[2]);
  let next = 0;
  for (const [count, middle] of masses.entries()) {
    for (; next < veils.length && veils[next][2] >= middle.z; next++) flat(
      PART.veil, veils[next][0], veils[next][1], veils[next][2], veils[next][3], veils[next][4],
      hash2(next, 0, 51), veils[next][5]
    );
    mass(out, middle);
    if (count % 32 === 0) yield;
  }
  land(out, radius); // from its foot outward, then what stands on it
  yield;
  for (const [count, localMaterial] of outside.entries()) { mass(out, localMaterial); if (count % 100 === 0) yield; }
  for (const { x: posX, y: posY, z: posZ, seed } of beams) out.add(CORNERS.map(([cx, cy]) => [
    [posX, posY, posZ], [cx, cy * 0.5 + 0.5, capital.lights.beam.length, capital.lights.beam.spread],
    [PART.beam, seed, 0, fails(posX, posZ, seed) ? 1 : 0], [0, 0, 0]
  ]));
  for (const { kind, x: posX, y: posY, z: posZ, seed, way = [0, 0, 0] } of lights) {
    const kindSettings = capital.lights.kinds[kind], hue = Object.keys(capital.lights.kinds).indexOf(kind);
    const power = 'dark' in kindSettings && kindSettings.dark ? 2 : ('keeps' in kindSettings && kindSettings.keeps) || !fails(posX, posZ, 1) ? 0 : 1; // 1: goes out with the power, 2: burns only without it
    out.add(CORNERS.map(([cx, cy]) => [[posX, posY, posZ], [cx, cy, kindSettings.size * (0.75 + 0.5 * seed), hue], [PART.light, seed, kindSettings.code, power], way]));
  }
  yield;
  const geometry = out.geometry(THREE);
  yield;
  return meshOf(THREE, geometry, material, 'capital');
}

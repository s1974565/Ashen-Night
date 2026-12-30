import type * as Three from 'three';
import type { Kit } from '../../models/kit.ts';
// Hard-edged hulls: a dark core through a row of frames, and large bevelled plates of armour laid on its faces with gaps between them.
import * as THREE from 'three';
import { lerp } from '../../core/math.ts';

export type Frames = [number, number[][]][];
type Quad = [number[][], number[]];
interface ArmourOptions { lift?: number; gap?: number; bevel?: number }
interface Cladding {
  cuts: number[]; faces: (((index: number) => string | null) | null)[]; off?: number;
  ship?: number[]; plate?: ArmourOptions; rake?: (posX: number, posY: number) => number;
}

const vector = (point: readonly number[]) => new THREE.Vector3(...point);

/** Triangles of quads [a, b, c, d], each turned to face away from the point it is given with, as a flat-shaded geometry. */
function facing(quads: Quad[]) {
  const at = [];
  for (const [[angle, second, color, depth], from] of quads) {
    const [array, biome, localColor, halfDepth] = [angle, second, color, depth].map(vector), count = localColor.clone().sub(array).cross(halfDepth.clone().sub(biome)), mid = array.clone().add(localColor).multiplyScalar(0.5);
    const list = count.dot(mid.sub(vector(from))) > 0 ? [array, biome, localColor, array, localColor, halfDepth] : [array, localColor, biome, array, halfDepth, localColor];
    for (const point of list) at.push(point.x, point.y, point.z);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const middle = (points: readonly (readonly number[])[]) => points.reduce<number[]>((material, point) => material.map((across, index) => across + point[index] / points.length), [0, 0, 0]);

/** A closed body through rings of as many points each. */
export const body = (rings: number[][][]) => () => {
  const quads: Quad[] = [], count = rings[0].length, mids = rings.map(middle), all = middle(mids);
  for (let row = 1; row < rings.length; row++) {
    const from = middle([mids[row - 1], mids[row]]);
    for (let index = 0; index < count; index++) quads.push([[rings[row - 1][index], rings[row - 1][(index + 1) % count], rings[row][(index + 1) % count], rings[row][index]], from]);
  }
  for (const entry of [0, rings.length - 1]) for (let index = 0; index < count; index++) quads.push([[mids[entry], rings[entry][index], rings[entry][(index + 1) % count], mids[entry]], all]);
  return facing(quads);
};

/** A plate on the quad a, b, c, d, seen from the side away from `from`: `lift` thick, drawn in by `gap` around, its upper edge by `bevel` more. */
export const armour = (
  cornerA: readonly number[], cornerB: readonly number[], cornerC: readonly number[], cornerD: readonly number[],
  from: readonly number[], { lift = 5, gap = 3, bevel = 5 }: ArmourOptions = {}
) => () => {
  const points = [cornerA, cornerB, cornerC, cornerD].map(vector), count = points[2].clone().sub(points[0]).cross(points[3].clone().sub(points[1])).normalize(), mid = points.reduce((material, point) => material.addScaledVector(point, 0.25), new THREE.Vector3());
  if (count.dot(mid.clone().sub(vector(from))) < 0) count.negate();
  const inward = (by: number) => points.map((point, index) => {
    const next = points[(index + 1) % 4], last = points[(index + 3) % 4], along = next.clone().sub(point), width = last.clone().sub(point), lu = along.length(), lw = width.length();
    return point.clone().addScaledVector(along, Math.min(0.4, by / Math.max(lu, 1e-3))).addScaledVector(width, Math.min(0.4, by / Math.max(lw, 1e-3)));
  });
  const low = inward(gap), top = inward(gap + bevel).map((point) => point.addScaledVector(count, lift)), arr = (point: Three.Vector3) => point.toArray();
  const under = mid.clone().addScaledVector(count, -50).toArray(), quads: Quad[] = [[top.map(arr), under]];
  for (let index = 0; index < 4; index++) quads.push([[low[index], low[(index + 1) % 4], top[(index + 1) % 4], top[index]].map(arr), mid.toArray()]);
  return facing(quads);
};

/** The outline of a hull at x between its frames [[x, [[y, z], ...]], ...] (from bow to stern, points from the top down one side). */
export function frameAt(frames: Frames, posX: number) {
  let index = 1;
  while (index < frames.length - 1 && frames[index][0] > posX) index++;
  const [x0, p0] = frames[index - 1], [x1, p1] = frames[index], progress = (posX - x0) / (x1 - x0);
  return p0.map(([posY, posZ], component) => [lerp(posY, p1[component][0], progress), lerp(posZ, p1[component][1], progress)]);
}

/** Both sides of an outline as points of a ring at x, `off` beside the middle of the ship. */
const ringAt = (posX: number, outline: readonly (readonly number[])[], off = 0) => [
  ...outline.map(([posY, posZ]) => [posX, posY, off + posZ]),
  ...outline.toReversed().map(([posY, posZ]) => [posX, posY, off - posZ])
];

/**
 * A hull through its frames: the core, and armour on its faces. cuts: where the plates end, from bow to stern; faces: for each face (0 between the
 * first two points of the outline) a function (n) => material of the plate n, or null for none. off: how far beside the middle of the ship it is;
 * rake(x, y): where a point of the frame at x stands, for a stem that leans.
 */
export function clad(kit: Kit, frames: Frames, { cuts, faces, off = 0, ship, plate, rake = (posX: number) => posX }: Cladding) {
  kit.body(body(frames.map(([posX, options]) => ringAt(posX, options, off).map(([px, posY, posZ]) => [rake(px, posY), posY, posZ]))), { m: 'dark', ship });
  for (let count = 1; count < cuts.length; count++) {
    const startFrame = frameAt(frames, cuts[count - 1]), endFrame = frameAt(frames, cuts[count]), xa = cuts[count - 1], xb = cuts[count];
    faces.forEach((of, face) => {
      const material = of?.(count - 1);
      if (!material) return;
      const at = (
        posX: number, outline: readonly (readonly number[])[], step: number, side: number
      ) => [rake(posX, outline[step][0]), outline[step][0], off + side * outline[step][1]], from = [(xa + xb) / 2, (startFrame[0][0] + startFrame.at(-1)![0]) / 2, off];
      kit.mirror((side) => kit.body(
        armour(at(xa, startFrame, face, side), at(xb, endFrame, face, side), at(xb, endFrame, face + 1, side), at(xa, startFrame, face + 1, side), from, plate),
        { m: material }
      ));
    });
  }
}

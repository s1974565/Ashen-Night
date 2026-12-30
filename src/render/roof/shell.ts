import type { HeightAt } from '../types.ts';
import type { Rng } from '../../core/rng.ts';
// Growing lists of the vertices of one section of the swarm's roof (render/roof.ts). Everything in it belongs to a piece that falls as one.
import * as THREE from 'three';

type Tint = (share: number, point: number[]) => number[];
interface SkinOptions { flip?: boolean; glow?: number; back?: number; closed?: boolean; normals?: number[][][]; run?: number }

/** The points and triangles of an icosahedron. */
const LUMP = (() => {
  const progress = (1 + Math.sqrt(5)) / 2, offset = 1 / Math.hypot(1, progress);
  return {
    points: [
      [-1, progress, 0], [1, progress, 0], [-1, -progress, 0], [1, -progress, 0], [0, -1, progress],
      [0, 1, progress], [0, -1, -progress], [0, 1, -progress], [progress, 0, -1], [progress, 0, 1],
      [-progress, 0, -1], [-progress, 0, 1]
    ].map((point) => point.map((across) => across * offset)),
    triangles: [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
      [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10],
      [8, 6, 7], [9, 8, 1]
    ],
  };
})();

/** begin() starts a piece; patch(), skin(), tube() and rock() give it surfaces; geometry() makes a mesh of it all. */
export function createShell(rng: Rng, ground: HeightAt, spin: number) {
  const pos: number[] = [], norm: number[] = [], piece: number[] = [], fall: number[] = [], tone: number[] = [], skins: number[] = [], idx: number[] = [];
  let part = [0, 0, 0], how = [0, 0, 0, 0], count = 0;

  /** One vertex: where, its normal, its colour; glow: 0..1, how much it shines, back: 0 on the underside, 1 on the back. */
  function vertex([posX, posY, posZ]: readonly number[], [nx, ny, nz]: readonly number[], [radius, geometry, second]: readonly number[], glow: number, back: number) {
    pos.push(posX, posY, posZ); norm.push(nx, ny, nz); piece.push(...part); fall.push(...how); tone.push(radius, geometry, second); skins.push(glow, back);
    return count++;
  }

  /** Two triangles for each cell of rows x n vertices from `first` on; seen from below where rows run north and points east, or from above with flip; closed: the last of a row joins its first. */
  function weave(first: number, rows: number, inputCount: number, flip: boolean, closed: boolean) {
    for (let row = 0; row + 1 < rows; row++) for (let index = 0; index < (closed ? inputCount : inputCount - 1); index++) {
      const angle = first + row * inputCount + index, second = first + row * inputCount + ((index + 1) % inputCount), color = angle + inputCount, depth = second + inputCount;
      if (flip) idx.push(angle, second, color, second, depth, color);
      else idx.push(angle, color, second, second, color, depth);
    }
  }

  const vector = new THREE.Vector3(), localVector = new THREE.Vector3();
  /** The normals of rows of points, from their neighbours. */
  function normalsOf(rows: number[][][], flip: boolean, closed: boolean) {
    const localCount = rows[0].length, at = (radius: number, index: number) => rows[Math.max(0, Math.min(rows.length - 1, radius))][closed ? (index + localCount) % localCount : Math.max(0, Math.min(localCount - 1, index))];
    return rows.map((row, radius) => row.map((_, index) => {
      const [angle, second, color, depth] = [at(radius, index - 1), at(radius, index + 1), at(radius - 1, index), at(radius + 1, index)];
      vector.set(second[0] - angle[0], second[1] - angle[1], second[2] - angle[2]);
      localVector.set(depth[0] - color[0], depth[1] - color[1], depth[2] - color[2]).cross(vector).normalize().multiplyScalar(flip ? -1 : 1);
      return [localVector.x, localVector.y, localVector.z];
    }));
  }

  const shell = {
    /** What follows is one piece, turning about `at` as it falls, the faster the lighter it is. */
    begin(at: number[], light = 1) {
      part = at;
      how = [rng.next(), rng.range(0, 6.28), rng.range(-1, 1) * spin * light, ground(at[0], at[2])];
    },
    /** Triangles [[a, b, c], ...] over points [x, y, z] by their numbers, seen from the side from which they run counterclockwise, or from the other with flip. */
    patch(points: number[][], normals: number[][], triangles: number[][], color: Tint, { flip = false, glow = 0, back = 0 }: SkinOptions = {}) {
      const first = count;
      points.forEach((point, index) => vertex(point, normals[index], color(0, point), glow, back));
      for (const [angle, second, localColor] of triangles) idx.push(first + angle, first + (flip ? localColor : second), first + (flip ? second : localColor));
    },
    /** Rows of points [[x, y, z], ...] with a skin between them. color(share of the rows): its colour; closed: around a tube. */
    skin(rows: number[][][], color: Tint, { flip = false, closed = false, glow = 0, back = 0, normals = normalsOf(rows, flip, closed) }: SkinOptions = {}) {
      const first = count, last = Math.max(1, rows.length - 1);
      rows.forEach((row, radius) => row.forEach((point, index) => vertex(point, normals[radius][index], color(radius / last, point), glow, back)));
      weave(first, rows.length, rows[0].length, flip, closed);
    },
    /** A round body along `pts`; radius(t, angle) at share t of it. `run`: steps of it that make up a piece, all of it by default. */
    tube(pts: number[][], radius: (progress: number, angle: number) => number, sides: number, color: Tint, { run = pts.length, glow = 0, back = 0 }: SkinOptions = {}) {
      const side = new THREE.Vector3(), over = new THREE.Vector3(), along = new THREE.Vector3(), ways: number[][] = [], last = pts.length - 1;
      const rows = pts.map(([posX, posY, posZ], index) => {
        const angle = pts[Math.max(0, index - 1)], second = pts[Math.min(last, index + 1)];
        along.set(second[0] - angle[0], second[1] - angle[1], second[2] - angle[2]).normalize();
        ways.push(along.toArray());
        side.set(0, 0, 1).cross(along);
        if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
        over.crossVectors(along, side.normalize());
        return Array.from({ length: sides }, (_, step) => {
          const progress = (step / sides) * Math.PI * 2, localRadius = radius(index / last, progress), cosine = Math.cos(progress) * localRadius, entry = Math.sin(progress) * localRadius;
          return [posX + side.x * cosine + over.x * entry, posY + side.y * cosine + over.y * entry, posZ + side.z * cosine + over.z * entry];
        });
      });
      const normals = normalsOf(rows, true, true), look = { closed: true, flip: true, glow, back }; // of all of it, or its pieces would show while it stands
      for (let localSide = 0; localSide < last; localSide += run) {
        const end = Math.min(last, localSide + run);
        if (run < pts.length) {
          shell.begin([...pts[(localSide + end + 1) >> 1]]);
          const cap = (index: number, first: boolean) => { // no hollow pipe, where it breaks
            const middle = rows[index].map(() => pts[index]), way = ways[index].map((across) => (first ? -across : across)), flat = [0, 1].map(() => rows[index].map(() => way));
            shell.skin(first ? [middle, rows[index]] : [rows[index], middle], (_, point) => color(index / last, point), { ...look, normals: flat });
          };
          cap(localSide, true);
          cap(end, false);
        }
        shell.skin(
          rows.slice(localSide, end + 1),
          (progress, point) => color((localSide + progress * (end - localSide)) / last, point),
          { ...look, normals: normals.slice(localSide, end + 1) }
        );
      }
    },
    /** A lump of rock about `r` in radius around [x, y, z]: broken faces, no two alike. */
    rock([posX, posY, posZ]: readonly number[], radius: number, color: Tint, back: number) {
      const stretch = [rng.range(0.7, 1.4), rng.range(0.55, 1), rng.range(0.7, 1.4)], grown = LUMP.points.map(() => rng.range(0.65, 1.2) * radius);
      shell.patch(
        LUMP.points.map((point, index) => [posX + point[0] * grown[index] * stretch[0], posY + point[1] * grown[index] * stretch[1], posZ + point[2] * grown[index] * stretch[2]]),
        LUMP.points, LUMP.triangles, color, { back }
      );
    },
    /** Step generator: all of it as a geometry. */
    * geometry() {
      const geometry = new THREE.BufferGeometry();
      for (const [name, values, size] of [['position', pos, 3], ['normal', norm, 3], ['aPiece', piece, 3], ['aFall', fall, 4], ['color', tone, 3], ['aSkin', skins, 2]] as const) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
        yield;
      }
      geometry.setIndex(idx);
      return geometry;
    },
  };
  return shell;
}

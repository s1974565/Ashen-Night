// Growing lists of the vertices of one section of the swarm's roof (render/roof.js). Everything in it belongs to a piece that falls as one.
import * as THREE from 'three';

/** The points and triangles of an icosahedron. */
const LUMP = (() => {
  const t = (1 + Math.sqrt(5)) / 2, k = 1 / Math.hypot(1, t);
  return {
    points: [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => p.map((v) => v * k)),
    triangles: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]],
  };
})();

/** begin() starts a piece; patch(), skin(), tube() and rock() give it surfaces; geometry() makes a mesh of it all. */
export function createShell(rng, ground, spin) {
  const pos = [], norm = [], piece = [], fall = [], tone = [], skins = [], idx = [];
  let part = [0, 0, 0], how = [0, 0, 0, 0], count = 0;

  /** One vertex: where, its normal, its colour; glow: 0..1, how much it shines, back: 0 on the underside, 1 on the back. */
  function vertex([x, y, z], [nx, ny, nz], [r, g, b], glow, back) {
    pos.push(x, y, z); norm.push(nx, ny, nz); piece.push(...part); fall.push(...how); tone.push(r, g, b); skins.push(glow, back);
    return count++;
  }

  /** Two triangles for each cell of rows x n vertices from `first` on; seen from below where rows run north and points east, or from above with flip; closed: the last of a row joins its first. */
  function weave(first, rows, n, flip, closed) {
    for (let r = 0; r + 1 < rows; r++) for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = first + r * n + i, b = first + r * n + ((i + 1) % n), c = a + n, d = b + n;
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }

  const u = new THREE.Vector3(), v = new THREE.Vector3();
  /** The normals of rows of points, from their neighbours. */
  function normalsOf(rows, flip, closed) {
    const n = rows[0].length, at = (r, i) => rows[Math.max(0, Math.min(rows.length - 1, r))][closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    return rows.map((row, r) => row.map((_, i) => {
      const [a, b, c, d] = [at(r, i - 1), at(r, i + 1), at(r - 1, i), at(r + 1, i)];
      u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      v.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]).cross(u).normalize().multiplyScalar(flip ? -1 : 1);
      return [v.x, v.y, v.z];
    }));
  }

  const shell = {
    /** What follows is one piece, turning about `at` as it falls, the faster the lighter it is. */
    begin(at, light = 1) {
      part = at;
      how = [rng.next(), rng.range(0, 6.28), rng.range(-1, 1) * spin * light, ground(at[0], at[2])];
    },
    /** Triangles [[a, b, c], ...] over points [x, y, z] by their numbers, seen from the side from which they run counterclockwise, or from the other with flip. */
    patch(points, normals, triangles, color, { flip = false, glow = 0, back = 0 } = {}) {
      const first = count;
      points.forEach((p, i) => vertex(p, normals[i], color(0, p), glow, back));
      for (const [a, b, c] of triangles) idx.push(first + a, first + (flip ? c : b), first + (flip ? b : c));
    },
    /** Rows of points [[x, y, z], ...] with a skin between them. color(share of the rows): its colour; closed: around a tube. */
    skin(rows, color, { flip = false, closed = false, glow = 0, back = 0, normals = normalsOf(rows, flip, closed) } = {}) {
      const first = count, last = Math.max(1, rows.length - 1);
      rows.forEach((row, r) => row.forEach((p, i) => vertex(p, normals[r][i], color(r / last, p), glow, back)));
      weave(first, rows.length, rows[0].length, flip, closed);
    },
    /** A round body along `pts`; radius(t, angle) at share t of it. `run`: steps of it that make up a piece, all of it by default. */
    tube(pts, radius, sides, color, { run = pts.length, glow = 0, back = 0 } = {}) {
      const side = new THREE.Vector3(), over = new THREE.Vector3(), along = new THREE.Vector3(), ways = [], last = pts.length - 1;
      const rows = pts.map(([x, y, z], i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(last, i + 1)];
        along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        ways.push(along.toArray());
        side.set(0, 0, 1).cross(along);
        if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
        over.crossVectors(along, side.normalize());
        return Array.from({ length: sides }, (_, j) => {
          const t = (j / sides) * Math.PI * 2, r = radius(i / last, t), c = Math.cos(t) * r, e = Math.sin(t) * r;
          return [x + side.x * c + over.x * e, y + side.y * c + over.y * e, z + side.z * c + over.z * e];
        });
      });
      const normals = normalsOf(rows, true, true), look = { closed: true, flip: true, glow, back }; // of all of it, or its pieces would show while it stands
      for (let s = 0; s < last; s += run) {
        const end = Math.min(last, s + run);
        if (run < pts.length) {
          shell.begin([...pts[(s + end + 1) >> 1]]);
          const cap = (i, first) => { // no hollow pipe, where it breaks
            const middle = rows[i].map(() => pts[i]), way = ways[i].map((v) => (first ? -v : v)), flat = [0, 1].map(() => rows[i].map(() => way));
            shell.skin(first ? [middle, rows[i]] : [rows[i], middle], (_, p) => color(i / last, p), { ...look, normals: flat });
          };
          cap(s, true);
          cap(end, false);
        }
        shell.skin(rows.slice(s, end + 1), (t, p) => color((s + t * (end - s)) / last, p), { ...look, normals: normals.slice(s, end + 1) });
      }
    },
    /** A lump of rock about `r` in radius around [x, y, z]: broken faces, no two alike. */
    rock([x, y, z], r, color, back) {
      const stretch = [rng.range(0.7, 1.4), rng.range(0.55, 1), rng.range(0.7, 1.4)], grown = LUMP.points.map(() => rng.range(0.65, 1.2) * r);
      shell.patch(LUMP.points.map((p, i) => [x + p[0] * grown[i] * stretch[0], y + p[1] * grown[i] * stretch[1], z + p[2] * grown[i] * stretch[2]]), LUMP.points, LUMP.triangles, color, { back });
    },
    /** Step generator: all of it as a geometry. */
    * geometry() {
      const g = new THREE.BufferGeometry();
      for (const [name, values, size] of [['position', pos, 3], ['normal', norm, 3], ['aPiece', piece, 3], ['aFall', fall, 4], ['color', tone, 3], ['aSkin', skins, 2]]) {
        g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
        yield;
      }
      g.setIndex(idx);
      return g;
    },
  };
  return shell;
}

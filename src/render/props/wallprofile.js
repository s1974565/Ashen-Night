// The section of a wall of Reedwater (RAMPART), its colours, and how a piece of it is drawn: what rampart.js and wallscars.js build their walls from.
// Local frame of a wall: X along it, +Z the town, -Z the land outside; y 0 is the ground outside.
import { HALF_PI, range } from './parts.js';

export const BACK = 34, COLD = 0xe6f0ff;
export const CAST = 0x9aa1a4, DEEP = 0x4c545a, PLATE = [0xc3cbcf, 0xccd3d6, 0xb9c2c7], ACCENT = 0x3f6f94, WORN = [0xa8a39a, 0xb8b3aa, 0x9c978e];

/** The outline [z, y] of a wall H high whose foot stands `foot` before its crown, its brow `out` further out than it is there; `grow`: a rib around it, `up` higher. */
export function outline(T, H, foot, grow = 0, up = 0) {
  const top = H + up, brow = Math.min(40, H * 0.26);
  return {
    body: [[BACK, -16], [BACK, H - 9], [-T - 2, top - 9], [-T - 12, top - brow - 14], [-T - foot, -16]],
    brow: [[BACK, H - 7], [-T + 2, H - 7], [-T - 2, top], [-T - 16 - grow, top - 5], [-T - 24 - grow, top - 15], [-T - 21 - grow, top - brow], [-T - 6, top - brow - 5], [BACK, top - brow - 5]],
    glacis: [[-T - 4, top - brow - 17], [-T - 14 - grow, top - brow - 17], [-T - foot * 0.86 - grow, 26], [-T - foot - 6 - grow, 20], [-T - foot - 12 - grow, -16], [-T - 4, -16]],
    sill: top - brow - 11, // the middle of the dark band with the embrasures
  };
}

/** An outline [z, y], `w` wide along X around x. */
export function run(b, surf, points, x, w, o) {
  const T = b.template(points.flat().map((v) => v.toFixed(0)).join(), (THREE) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: 1, bevelEnabled: false });
    return g.translate(0, 0, -0.5).rotateY(HALF_PI);
  }, 'planar');
  b.add(surf, T, x, 0, 0, w, 1, 1, o);
}

/** Bent bars out of a broken edge at (x, y). */
export function bars(b, x, y, w, n) {
  for (let i = 0; i < n; i++) {
    const u = x + range(b, -0.5, 0.5) * w, z = range(b, -24, 4);
    b.beam('rust', u, y - 8, z, u + range(b, -16, 16), y + range(b, 10, 38), z + range(b, -22, 14), 1.7, { cast: false });
  }
}

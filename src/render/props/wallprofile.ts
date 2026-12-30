import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
// The section of a wall of Reedwater (RAMPART), its colours, and how a piece of it is drawn: what rampart.ts and wallscars.ts build their walls from.
// Local frame of a wall: X along it, +Z the town, -Z the land outside; y 0 is the ground outside.
import { HALF_PI, range } from './parts.ts';

export const BACK = 34, COLD = swatch.slate952;
export const CAST = swatch.steel704, DEEP = swatch.steel441, PLATE = [swatch.steel837, swatch.steel862, swatch.steel809], ACCENT = swatch.mist524, WORN = [swatch.stone717, swatch.stone769, swatch.stone678];

/** The outline [z, y] of a wall H high whose foot stands `foot` before its crown, its brow `out` further out than it is there; `grow`: a rib around it, `up` higher. */
export function outline(thickness: number, height: number, foot: number, grow = 0, up = 0) {
  const top = height + up, brow = Math.min(40, height * 0.26);
  return {
    body: [[BACK, -16], [BACK, height - 9], [-thickness - 2, top - 9], [-thickness - 12, top - brow - 14], [-thickness - foot, -16]],
    brow: [
      [BACK, height - 7], [-thickness + 2, height - 7], [-thickness - 2, top], [-thickness - 16 - grow, top - 5],
      [-thickness - 24 - grow, top - 15], [-thickness - 21 - grow, top - brow], [-thickness - 6, top - brow - 5],
      [BACK, top - brow - 5]
    ],
    glacis: [
      [-thickness - 4, top - brow - 17], [-thickness - 14 - grow, top - brow - 17],
      [-thickness - foot * 0.86 - grow, 26], [-thickness - foot - 6 - grow, 20],
      [-thickness - foot - 12 - grow, -16], [-thickness - 4, -16]
    ],
    sill: top - brow - 11, // the middle of the dark band with the embrasures
  };
}

/** An outline [z, y], `w` wide along X around x. */
export function run(builder: Builder, surf: string, points: number[][], posX: number, width: number, options?: PieceOptions) {
  const template = builder.template(points.flat().map((across) => across.toFixed(0)).join(), (THREE) => {
    const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([posZ, posY]) => new THREE.Vector2(-posZ, posY))), { depth: 1, bevelEnabled: false });
    return geometry.translate(0, 0, -0.5).rotateY(HALF_PI);
  }, 'planar');
  builder.add(surf, template, posX, 0, 0, width, 1, 1, options);
}

/** Bent bars out of a broken edge at (x, y). */
export function bars(builder: Builder, posX: number, posY: number, width: number, count: number) {
  for (let index = 0; index < count; index++) {
    const along = posX + range(builder, -0.5, 0.5) * width, posZ = range(builder, -24, 4);
    builder.beam('rust', along, posY - 8, posZ, along + range(builder, -16, 16), posY + range(builder, 10, 38), posZ + range(builder, -22, 14), 1.7, { cast: false });
  }
}

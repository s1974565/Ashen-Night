import type { Builder } from './builder.ts';
// A gate of Reedwater that stands open (ARRIVAL, night 5): two towers in the armour of its outer wall (rampart.ts), each with its half of the beam over the way, its leaf of the door slid
// into the wall behind it, a guardroom behind glass on top and warm lamps under the beam. Seen from far off it is the light one drives toward.
// Local frame: the way lies toward +X, the wall runs along X. A tower looks the same from both sides (its twin is this one turned round), so what has a face is made twice.
import { ARRIVAL, PROPS, RAMPART } from '../../config/index.ts';
import { ACCENT, CAST, DEEP, PLATE, outline, run } from './wallprofile.ts';
import { lattice } from './parts.ts';

const SIDES = [-1, 1], WARM = PROPS.lamp.color, BEAM = 58, SEARCH = [260, 1700, 90]; // BEAM: how high the beam over the way is; SEARCH: where a searchlight ends, aside and up, and its radius there

/** Run fn for both faces of the tower: each time its outside lies toward -Z. s: 1, or -1 where X runs the other way. */
const faces = (builder: Builder, fn: (side: number) => void) => SIDES.forEach((side) => builder.sub(0, 0, 0, side > 0 ? 0 : Math.PI, () => fn(side)));

/** W, D: half the width and the depth of what stands in the way; H: up to its roof. */
export function openGate(builder: Builder, halfWidth: number, halfDepth: number, height: number) {
  const { thick, foot } = RAMPART.outer, { way } = ARRIVAL.gate, top = height - 44; // top: of its armour, on which the guardroom stands
  const { body, brow, glacis, sill } = outline(thick, top, foot, 14), mid = halfWidth + way / 2;
  faces(builder, (side) => {
    run(builder, 'metalDark', body, 0, 2 * halfWidth, { tint: DEEP });
    run(builder, 'armour', glacis, 0, 2 * halfWidth - 6, { tint: CAST });
    run(builder, 'armour', brow, 0, 2 * halfWidth + 4, { tint: PLATE[1] });
    run(builder, 'armour', brow, side * (mid + 1), way - 2, { tint: PLATE[0] });
    builder.box('hazard', side * mid, top - BEAM + 6, -thick - 25, way, 8, 2, { cast: false });
    for (const posX of [-0.62, 0.62]) builder.box('warmGlow', posX * halfWidth, 34, -thick - foot * 0.72, 5, sill - 48, 2, { rx: 0.31, glow: 1.7, cast: false });
    builder.box('warmGlow', 0, sill - 5, -thick - 11, 2 * halfWidth - 16, 9, 3, { glow: 1.6, cast: false });
    builder.halo(0, sill, -thick - 34, 300, WARM, 0.5);
    builder.box('allyGlow', side * mid, top - 11, -thick - 23, way - 10, 3, 2, { cast: false });
  });
  // the beam over the way, and the lamps under it
  builder.box('metalDark', mid, top - BEAM, 0, way, BEAM - 8, 2 * halfDepth - 8, { tint: DEEP, closed: true });
  builder.box('armour', mid - halfWidth / 2, top - 8, 0, way + 3 * halfWidth, 9, 2 * halfDepth - 10, { tint: PLATE[2] });
  for (const posZ of SIDES) {
    builder.box('warmGlow', mid, top - BEAM - 2.4, posZ * halfDepth * 0.6, way - 14, 3, 7, { glow: 2, cast: false, closed: true });
    builder.lamp(mid, top - BEAM - 8, posZ * (halfDepth + 6), 10, { intensity: 2.4, distance: 3, haloScale: 16, haloAlpha: 0.7 });
    builder.coneTo(mid, top - BEAM - 8, posZ * (halfDepth + 6), mid - 20, 0, posZ * (halfDepth + 250), 110);
  }
  // the leaf of the door, its edge still in the way
  builder.box('metal', halfWidth + 5, -8, 0, 12, top - BEAM + 8, 26, { tint: PLATE[0] });
  builder.box('hazard', halfWidth + 11.4, 4, 0, 1, top - BEAM - 12, 20, { cast: false });
  // the guardroom
  builder.box('panel', 0, top - 4, 0, 1.7 * halfWidth, 14, 1.7 * halfDepth, { tint: CAST });
  builder.box('warmGlow', 0, top + 10, 0, 1.6 * halfWidth, 18, 1.6 * halfDepth, { glow: 1.9, cast: false });
  for (let index = -2; index <= 2; index++) for (const posZ of SIDES) builder.box('metalDark', index * 0.4 * halfWidth, top + 9, posZ * halfDepth * 0.81, 4, 20, 3, { tint: DEEP, cast: false });
  builder.box('metalDark', 0, top + 28, 0, 2 * halfWidth, 7, 2 * halfDepth + 14, { tint: DEEP, closed: true });
  builder.box('paint', 0, top + 35, 0, 1.6 * halfWidth, 1.4, 1.5 * halfDepth, { tint: ACCENT, cast: false });
  lattice(builder, 'metalLight', 9, 2, top + 34, height + 70, 5, 1.6);
  builder.blink(0, height + 74, 0, 7);
  for (const offset of [1, 0.55]) builder.coneTo(0, height + 6, 0, -SEARCH[0], height + SEARCH[1], 0, SEARCH[2] * offset); // a searchlight straight up, over woods and hills
  builder.light(mid, 60, -halfDepth - 150, WARM, 2, 2.6);
}

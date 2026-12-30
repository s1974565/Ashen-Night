// A gate of Reedwater that stands open (ARRIVAL, night 5): two towers in the armour of its outer wall (rampart.js), each with its half of the beam over the way, its leaf of the door slid
// into the wall behind it, a guardroom behind glass on top and warm lamps under the beam. Seen from far off it is the light one drives toward.
// Local frame: the way lies toward +X, the wall runs along X. A tower looks the same from both sides (its twin is this one turned round), so what has a face is made twice.
import { ARRIVAL, PROPS, RAMPART } from '../../config/index.js';
import { ACCENT, CAST, DEEP, PLATE, outline, run } from './wallprofile.js';
import { lattice } from './parts.js';

const SIDES = [-1, 1], WARM = PROPS.lamp.color, BEAM = 58, SEARCH = [260, 1700, 90]; // BEAM: how high the beam over the way is; SEARCH: where a searchlight ends, aside and up, and its radius there

/** Run fn for both faces of the tower: each time its outside lies toward -Z. s: 1, or -1 where X runs the other way. */
const faces = (b, fn) => SIDES.forEach((s) => b.sub(0, 0, 0, s > 0 ? 0 : Math.PI, () => fn(s)));

/** W, D: half the width and the depth of what stands in the way; H: up to its roof. */
export function openGate(b, W, D, H) {
  const { thick: T, foot } = RAMPART.outer, { way } = ARRIVAL.gate, top = H - 44; // top: of its armour, on which the guardroom stands
  const { body, brow, glacis, sill } = outline(T, top, foot, 14), mid = W + way / 2;
  faces(b, (s) => {
    run(b, 'metalDark', body, 0, 2 * W, { tint: DEEP });
    run(b, 'armour', glacis, 0, 2 * W - 6, { tint: CAST });
    run(b, 'armour', brow, 0, 2 * W + 4, { tint: PLATE[1] });
    run(b, 'armour', brow, s * (mid + 1), way - 2, { tint: PLATE[0] });
    b.box('hazard', s * mid, top - BEAM + 6, -T - 25, way, 8, 2, { cast: false });
    for (const x of [-0.62, 0.62]) b.box('warmGlow', x * W, 34, -T - foot * 0.72, 5, sill - 48, 2, { rx: 0.31, glow: 1.7, cast: false });
    b.box('warmGlow', 0, sill - 5, -T - 11, 2 * W - 16, 9, 3, { glow: 1.6, cast: false });
    b.halo(0, sill, -T - 34, 300, WARM, 0.5);
    b.box('allyGlow', s * mid, top - 11, -T - 23, way - 10, 3, 2, { cast: false });
  });
  // the beam over the way, and the lamps under it
  b.box('metalDark', mid, top - BEAM, 0, way, BEAM - 8, 2 * D - 8, { tint: DEEP, closed: true });
  b.box('armour', mid - W / 2, top - 8, 0, way + 3 * W, 9, 2 * D - 10, { tint: PLATE[2] });
  for (const z of SIDES) {
    b.box('warmGlow', mid, top - BEAM - 2.4, z * D * 0.6, way - 14, 3, 7, { glow: 2, cast: false, closed: true });
    b.lamp(mid, top - BEAM - 8, z * (D + 6), 10, { intensity: 2.4, distance: 3, haloScale: 16, haloAlpha: 0.7 });
    b.coneTo(mid, top - BEAM - 8, z * (D + 6), mid - 20, 0, z * (D + 250), 110);
  }
  // the leaf of the door, its edge still in the way
  b.box('metal', W + 5, -8, 0, 12, top - BEAM + 8, 26, { tint: PLATE[0] });
  b.box('hazard', W + 11.4, 4, 0, 1, top - BEAM - 12, 20, { cast: false });
  // the guardroom
  b.box('panel', 0, top - 4, 0, 1.7 * W, 14, 1.7 * D, { tint: CAST });
  b.box('warmGlow', 0, top + 10, 0, 1.6 * W, 18, 1.6 * D, { glow: 1.9, cast: false });
  for (let i = -2; i <= 2; i++) for (const z of SIDES) b.box('metalDark', i * 0.4 * W, top + 9, z * D * 0.81, 4, 20, 3, { tint: DEEP, cast: false });
  b.box('metalDark', 0, top + 28, 0, 2 * W, 7, 2 * D + 14, { tint: DEEP, closed: true });
  b.box('paint', 0, top + 35, 0, 1.6 * W, 1.4, 1.5 * D, { tint: ACCENT, cast: false });
  lattice(b, 'metalLight', 9, 2, top + 34, H + 70, 5, 1.6);
  b.blink(0, H + 74, 0, 7);
  for (const k of [1, 0.55]) b.coneTo(0, H + 6, 0, -SEARCH[0], H + SEARCH[1], 0, SEARCH[2] * k); // a searchlight straight up, over woods and hills
  b.light(mid, 60, -D - 150, WARM, 2, 2.6);
}

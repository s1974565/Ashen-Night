import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
// The way up the hills to the bridges over the flood doors (doors.ts; measures: DEFENCE.barrage and PROPS.gate.door.ramp): a ramp of concrete slabs for machines, ribbed across against the ice, between low kerbs whose
// yellow paint has worn off in places; beside it a stair in short flights for people, with a handrail that carries the few lamps; on the hill the paved place from which one steps onto the bridge.
// It lies as the ground under it does (sim/worldgen/damvalley.ts, layRamps), down into the river where that comes up to its foot.
// Frame: +X toward the enemy, x 0 at the line of the door, z 0 at the edge of the opening, y 0 the ground behind it; `side` is the way along Z from the opening into the hill.
import { DEFENCE, PROPS, VALLEY } from '../../config/index.ts';
import { hillRise } from '../../core/world/gate.ts';
import { chance, range } from './parts.ts';

const { over: TOP, hill: HILL, ramp: WAY } = DEFENCE.barrage, sceneRamp = PROPS.gate.door.ramp, SMALL = { cast: false };
const PALE = swatch.steel691, GREYS = [swatch.steel578, swatch.steel547, swatch.gray602], DARK = swatch.slate434, STEEL = swatch.steel676;
const FOOT = HILL.crest + HILL.back, END = FOOT + ((VALLEY.river.drop + VALLEY.river.depth) / TOP) * HILL.back; // where it lies on the bed of the river
const KERB = 5, MID = WAY.from + WAY.wide / 2, EDGE = WAY.from + WAY.wide + WAY.kerb, OUT = EDGE + WAY.stair;
const heightAt = (across: number) => TOP * hillRise(HILL, across) + sceneRamp.over;

/** A piece that lies on the slope from v0 to v1 behind the door, its top `up` over it, `thick` and `wide`, its middle at z. */
const lay = (
  builder: Builder, surface: string, v0: number, v1: number, up: number, thick: number, posZ: number,
  wide: number, options: PieceOptions
) => builder.beam(surface, -v0, heightAt(v0) + up - thick / 2, posZ, -v1, heightAt(v1) + up - thick / 2, posZ, thick, { depth: wide, ...options });

export function ramp(builder: Builder, side: number) {
  const count = Math.round((END - HILL.crest) / sceneRamp.slab), inner = WAY.from - KERB;
  lay(builder, 'panel', HILL.crest, END, -sceneRamp.over, sceneRamp.base, side * (inner + OUT) / 2, OUT - inner, { tint: PALE });
  for (let index = 0; index < count; index++) {
    const at = (share: number) => HILL.crest + ((index + share) / count) * (END - HILL.crest), [v0, v1] = [at(0) + sceneRamp.joint, at(1)];
    lay(builder, 'concrete', v0, v1, 0, 8, side * MID, WAY.wide, { tint: GREYS[Math.floor(builder.rand() * GREYS.length)] });
    for (let column = 0; column < sceneRamp.ribs; column++) {
      const across = at((column + 0.5) / sceneRamp.ribs), posY = heightAt(across);
      builder.beam(
        'concrete', -across, posY, side * (WAY.from + 5), -across, posY, side * (WAY.from + WAY.wide - 5),
        sceneRamp.rib[0], { depth: sceneRamp.rib[1] * 2, tint: swatch.steel498, ...SMALL }
      );
    }
    for (const along of [WAY.from - KERB / 2, WAY.from + WAY.wide + WAY.kerb / 2]) {
      lay(builder, 'concrete', v0, v1, sceneRamp.kerb, sceneRamp.kerb + 8, side * along, KERB, { tint: PALE });
      if (chance(builder, 0.75)) lay(
        builder, 'hazard', v0 + range(builder, 1, 9), v1 - range(builder, 1, 9), sceneRamp.kerb + 0.3, 3,
        side * along, KERB + 0.5, { ...SMALL, tint: swatch.stone768 }
      );
    }
  }
  stair(builder, side);
  place(builder, side);
}

/** Flights down to the foot of the hill: each begins where a landing ends, so that no step lies under the slope. */
function stair(builder: Builder, side: number) {
  const long = HILL.back / sceneRamp.flights, fall = TOP / sceneRamp.flights, posZ = side * (EDGE + WAY.stair / 2), rail = side * (OUT - 1.5), tread = sceneRamp.run / sceneRamp.steps;
  for (let column = 0; column < sceneRamp.flights; column++) {
    const across = HILL.crest + long * column, posY = heightAt(across), end = across + long - sceneRamp.run, post = (at: number, height: number, high = sceneRamp.rail) => builder.box('metalDark', -at, height - 1, rail, 1.4, high + 1, 1.4, SMALL);
    builder.box('concrete', -(across + end) / 2, posY - 14, posZ, end - across, 14, WAY.stair, { tint: GREYS[column % GREYS.length] });
    for (let index = 0; index < sceneRamp.steps; index++) {
      const at = end + tread * (index + 0.5), height = posY - (fall / sceneRamp.steps) * (index + 1);
      builder.box('concrete', -at, height - 12, posZ, tread, 12, WAY.stair, { tint: swatch.gray602 });
      builder.box('hazard', -at - tread / 2 + 0.4, height - 0.2, posZ, 0.8, 0.5, WAY.stair, { ...SMALL, tint: swatch.stone768 });
    }
    for (const at of [across + 1, (across + end) / 2, end]) post(at, posY);
    for (const high of [sceneRamp.rail, sceneRamp.rail * 0.55]) {
      builder.beam('metal', -across, posY + high, rail, -end, posY + high, rail, 1.5, { tint: STEEL, ...SMALL });
      builder.beam('metal', -end, posY + high, rail, -(across + long), posY - fall + high, rail, 1.5, { tint: STEEL, ...SMALL });
    }
    if (!sceneRamp.lamps.includes(column)) continue;
    post(across + 1, posY, 26);
    builder.box('metalDark', -across - 1, posY + 26, rail - side * 3, 4, 1.6, 9, { ...SMALL, tint: DARK });
    builder.lamp(-across - 1, posY + 25, rail - side * 5, 3.4, { color: swatch.sand925, haloScale: 6, intensity: 0.8, distance: 0.9 });
  }
}

const { from: INNER, front: NOSE, cut: CUT } = DEFENCE.barrage.wing, OUTER = HILL.wide, FLOOR = TOP + sceneRamp.over;
const WHITE = swatch.gray966, AMBER = swatch.amber812;
const rim = [
  [-HILL.crest, OUTER], [NOSE - CUT, OUTER], [NOSE, OUTER - CUT],
  [NOSE, INNER + CUT], [NOSE - CUT, INNER], [38, INNER]
];

/** An armoured slab with its two seaward corners cut back. The ramp opens straight onto the landing. */
function place(b: Builder, side: number) {
  const slab = b.template('flood-wing', THREE => {
    const points = [...rim, [-HILL.crest, INNER]].map(([x, u]) => new THREE.Vector2(x, -u));
    return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
  });
  const shift = side > 0 ? 0 : -OUTER - INNER;
  b.add('metalDark', slab, 0, TOP - 19, shift, 1, 12, 1, { tint: STEEL });
  b.add('concrete', slab, 0, TOP - 7, shift, 1, FLOOR - TOP + 7, 1, { tint: swatch.steel809 });
  supports(b, side);
  for (let i = 1; i < rim.length; i++) {
    const [x, u] = rim[i - 1], [dx, du] = [rim[i][0] - x, rim[i][1] - u];
    const length = Math.hypot(dx, du);
    b.sub(x + dx / 2, FLOOR, side * (u + du / 2), -side * Math.atan2(du, dx), () => edge(b, side, length, i));
  }
  markings(b, side);
}

/** Load paths from the projecting steel beams to massive concrete corbels above the river. */
function supports(b: Builder, side: number) {
  const foot = PROPS.gate.door.bed - 32;
  b.box('panel', -55, foot, 118 * side, 196, TOP - 19 - foot, 202, { tint: STEEL });
  for (const u of [46, 118, 190]) {
    const z = side * u;
    b.box('concreteDark', 49, foot, z, 74, 24, 53);
    b.box('panel', 40, foot + 24, z, 57, TOP - foot - 46, 37, { tint: swatch.steel862 });
    b.box('concrete', 53, TOP - 68, z, 58, 43, 42, { tint: PALE });
    b.box('metalDark', 80, TOP - 72, z, 8, 40, 34);
    b.box('hazard', 85, TOP - 68, z, 2.2, 10, 32, SMALL);
    b.box('metal', 103, TOP - 33, z, 126, 15, 22, { closed: true, tint: STEEL });
    for (const off of [-8, 8]) {
      b.beam('metalDark', 62, TOP - 128, z + off, 149, TOP - 33, z + off, 11);
      b.beam('steel', 67, TOP - 129, z + off, 154, TOP - 34, z + off, 3.5, { tint: PALE });
    }
    b.box('metalDark', 71, TOP - 135, z, 11, 24, 35);
    b.box('paint', 77, TOP - 128, z, 1.6, 6, 30, { tint: AMBER, ...SMALL });
    b.box('metalDark', 146, TOP - 44, z, 27, 12, 31, { closed: true });
  }
  for (const u of [82, 154]) {
    b.box('metal', 49, TOP - 50, side * u, 14, 14, 29, { tint: DARK });
    b.box('coolGlow', 56.5, TOP - 46, side * u, 1.2, 5.5, 24, SMALL);
    b.lamp(58, TOP - 44, side * u, 3, { surf: 'coolGlow', color: swatch.slate957, haloScale: 8, intensity: 1.1, distance: 1.4 });
  }
}

/** +X follows the rim, side * Z points out. The firing bays have only a toe plate at the edge. */
function edge(b: Builder, side: number, span: number, section: number) {
  const outer = section === 1, diagonal = section === 2 || section === 4, inner = section === 5;
  const n = Math.max(1, Math.round(span / 39)), pitch = span / n;
  b.box('metalDark', 0, -19, 0, span, 18, 3, { closed: true });
  // Recess the inner nosing for the steep shot down into the narrowest opening.
  b.box('metal', 0, -3, -side * (inner ? 3 : 2), span - 2, inner ? 3.9 : 4.8, inner ? 5 : 7, { tint: PALE });
  b.box('paint', 0, 0.08, -side * 8, span - 6, 0.45, 3.5, { tint: AMBER, ...SMALL });
  b.box('paint', 0, -16, side * 1.8, span - 3, 2, 0.8, { tint: WHITE, ...SMALL });
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * pitch - span / 2;
    b.box('panel', x, -14, side * 1.5, pitch - 1.5, 10, 2, { tint: PALE, ...SMALL });
    b.box('metalDark', x, -13, side * 3, pitch * 0.7, 8, 1.8, SMALL);
    b.box(i % 2 || diagonal ? 'warmGlow' : 'coolGlow', x, -11, side * 4, pitch * 0.55, 3.3, 1.1, SMALL);
    b.box('paint', x, 0.09, -side * 13, pitch * 0.54, 0.35, 1.8, { tint: WHITE, ...SMALL });
    if (outer || diagonal) {
      const h = outer ? 9 : 4;
      b.box('concrete', x, 0, -side * 2, pitch - 4, h, 8, { tint: swatch.steel862 });
      b.box('hazard', x, h, -side * 2, pitch - 5, 0.8, 7.8, SMALL);
    } else {
      b.box('warmGlow', x, inner ? 0.91 : 1.81, -side * 3, 7, 0.5, 2.2, SMALL);
    }
  }
  if (!outer) return;
  for (let i = 0; i <= n; i++) {
    const x = i * pitch - span / 2;
    b.box('metalDark', x, -16, -side * 2, 3.8, 32, 5);
  }
  b.box('metalLight', 0, 15, -side * 2, span, 2, 3);
  for (const x of [-110, 90]) {
    b.box('metalDark', x, 0, -side * 3, 5, 27, 6);
    b.box('steel', x, 26, -side * 6, 12, 4, 13, { tint: PALE });
    b.lamp(x, 25, -side * 11, 4, { color: swatch.amber854, intensity: 1.1, distance: 1.1 });
  }
}

/** Expansion joints, inset drains and traffic paint stop before the firing edge. */
function markings(b: Builder, side: number) {
  function stripe(x: number, u: number, dx: number, du: number, width: number, color: number) {
    b.box('paint', x, FLOOR + 0.06, side * u, Math.hypot(dx, du), 0.32, width,
      { ry: -side * Math.atan2(du, dx), tint: color, ...SMALL });
  }
  for (let x = -140; x < 146; x += 40) {
    b.box('metalDark', x, FLOOR - 0.4, side * 118, 0.8, 0.46, 216, SMALL);
  }
  for (let u = 38; u < OUTER; u += 40) {
    const end = Math.min(NOSE, NOSE - CUT + Math.min(u - INNER, OUTER - u)) - 4;
    b.box('metalDark', (end - HILL.crest) / 2, FLOOR - 0.4, side * u, end + HILL.crest, 0.52, 0.8, SMALL);
  }
  for (const x of [-95, 71]) {
    b.box('metalDark', x, FLOOR - 0.5, side * 118, 8, 0.74, 166, SMALL);
    b.box('grate', x, FLOOR + 0.26, side * 118, 6, 0.36, 162, SMALL);
  }
  for (const u of [WAY.from + 4, WAY.from + WAY.wide - 4]) {
    stripe(-75, u, HILL.crest, 0, 2.5, WHITE);
    stripe(54, u, 70, 0, 2.5, WHITE);
  }
  for (const x of [-148, -118, -42, 6, 40]) {
    for (const dir of [-1, 1]) stripe(x, MID + dir * 10, 14, -dir * 20, 4, AMBER);
  }
  for (const u of [56, 96, 136, 176]) {
    stripe(151, u, 9, 0, 3, WHITE);
    stripe(148, u, 0, 18, 2.6, WHITE);
  }
  for (const x of [65, 99, 133]) stripe(x, 24, 14, 0, 3, WHITE);
  b.box('hazard', -HILL.crest + 3, FLOOR, side * MID, 4, 0.7, WAY.wide, SMALL);
  for (let i = 0; i < 18; i++) {
    const back = i < 6, u = back ? 26 : 214;
    b.add('snow', b.chips[i % b.chips.length], range(b, -155, back ? -35 : 120), FLOOR - 0.3,
      side * (u + range(b, -6, 6)), range(b, 22, 52), range(b, 3, 8), range(b, 12, 25), { ry: range(b, -0.28, 0.28), ...SMALL });
  }
}

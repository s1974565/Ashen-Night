import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
// The way up the hills to the bridges over the flood doors (doors.ts; measures: DEFENCE.barrage and PROPS.gate.door.ramp): a ramp of concrete slabs for machines, ribbed across against the ice, between low kerbs whose
// yellow paint has worn off in places; beside it a stair in short flights for people, with a handrail that carries the few lamps; on the hill the paved place from which one steps onto the bridge.
// It lies as the ground under it does (sim/worldgen/damvalley.ts, layRamps), down into the river where that comes up to its foot.
// Frame: +X toward the enemy, x 0 at the line of the door, z 0 at the edge of the opening, y 0 the ground behind it; `side` is the way along Z from the opening into the hill.
import { DEFENCE, PROPS, VALLEY } from '../../config/index.ts';
import { hillRise } from '../../core/world/gate.ts';
import { chance, range } from './parts.ts';

const { over: TOP, deck: [FRONT], hill: HILL, ramp: WAY } = DEFENCE.barrage, sceneRamp = PROPS.gate.door.ramp, SMALL = { cast: false };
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

/** The paving on the hill, from the bridge to the head of the ramp. */
function place(builder: Builder, side: number) {
  const rows = [FRONT + 4, 38, 72, HILL.crest], cols = [6, 46, 87, OUT];
  for (let index = 1; index < rows.length; index++) for (let column = 1; column < cols.length; column++) {
    const [v0, v1, u0, u1] = [rows[index - 1], rows[index], cols[column - 1], cols[column]];
    builder.box(
      'concrete', -(v0 + v1) / 2, TOP - 8, (side * (u0 + u1)) / 2, v1 - v0 - sceneRamp.joint, 8 + sceneRamp.over,
      u1 - u0 - sceneRamp.joint, { tint: GREYS[(index * 2 + column) % GREYS.length] }
    );
  }
  builder.box('hazard', -HILL.crest + 3, TOP + sceneRamp.over, side * MID, 4, 0.4, WAY.wide, { ...SMALL, tint: swatch.stone768 });
}

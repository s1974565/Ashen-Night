// The way up the hills to the bridges over the flood doors (doors.js; measures: DEFENCE.barrage and PROPS.gate.door.ramp): a ramp of concrete slabs for machines, ribbed across against the ice, between low kerbs whose
// yellow paint has worn off in places; beside it a stair in short flights for people, with a handrail that carries the few lamps; on the hill the paved place from which one steps onto the bridge.
// It lies as the ground under it does (sim/worldgen/damvalley.js, layRamps), down into the river where that comes up to its foot.
// Frame: +X toward the enemy, x 0 at the line of the door, z 0 at the edge of the opening, y 0 the ground behind it; `side` is the way along Z from the opening into the hill.
import { DEFENCE, PROPS, VALLEY } from '../../config/index.js';
import { hillRise } from '../../core/gate.js';
import { chance, range } from './parts.js';

const { over: TOP, deck: [FRONT, DEEP], hill: HILL, ramp: WAY } = DEFENCE.barrage, R = PROPS.gate.door.ramp, SMALL = { cast: false };
const PALE = 0x969da0, GREYS = [0x747b7e, 0x6b7275, 0x7d8280], DARK = 0x4a525a, STEEL = 0x8d99a2;
const FOOT = HILL.crest + HILL.back, END = FOOT + ((VALLEY.river.drop + VALLEY.river.depth) / TOP) * HILL.back; // where it lies on the bed of the river
const KERB = 5, MID = WAY.from + WAY.wide / 2, EDGE = WAY.from + WAY.wide + WAY.kerb, OUT = EDGE + WAY.stair;
const heightAt = (v) => TOP * hillRise(HILL, v) + R.over;

/** A piece that lies on the slope from v0 to v1 behind the door, its top `up` over it, `thick` and `wide`, its middle at z. */
const lay = (b, surface, v0, v1, up, thick, z, wide, o) => b.beam(surface, -v0, heightAt(v0) + up - thick / 2, z, -v1, heightAt(v1) + up - thick / 2, z, thick, { depth: wide, ...o });

export function ramp(b, side) {
  const n = Math.round((END - HILL.crest) / R.slab), inner = WAY.from - KERB;
  lay(b, 'panel', HILL.crest, END, -R.over, R.base, side * (inner + OUT) / 2, OUT - inner, { tint: PALE });
  for (let i = 0; i < n; i++) {
    const at = (share) => HILL.crest + ((i + share) / n) * (END - HILL.crest), [v0, v1] = [at(0) + R.joint, at(1)];
    lay(b, 'concrete', v0, v1, 0, 8, side * MID, WAY.wide, { tint: GREYS[Math.floor(b.rand() * GREYS.length)] });
    for (let k = 0; k < R.ribs; k++) {
      const v = at((k + 0.5) / R.ribs), y = heightAt(v);
      b.beam('concrete', -v, y, side * (WAY.from + 5), -v, y, side * (WAY.from + WAY.wide - 5), R.rib[0], { depth: R.rib[1] * 2, tint: 0x5d6467, ...SMALL });
    }
    for (const u of [WAY.from - KERB / 2, WAY.from + WAY.wide + WAY.kerb / 2]) {
      lay(b, 'concrete', v0, v1, R.kerb, R.kerb + 8, side * u, KERB, { tint: PALE });
      if (chance(b, 0.75)) lay(b, 'hazard', v0 + range(b, 1, 9), v1 - range(b, 1, 9), R.kerb + 0.3, 3, side * u, KERB + 0.5, { ...SMALL, tint: 0xb9b3a4 });
    }
  }
  stair(b, side);
  place(b, side);
}

/** Flights down to the foot of the hill: each begins where a landing ends, so that no step lies under the slope. */
function stair(b, side) {
  const long = HILL.back / R.flights, fall = TOP / R.flights, z = side * (EDGE + WAY.stair / 2), rail = side * (OUT - 1.5), tread = R.run / R.steps;
  for (let k = 0; k < R.flights; k++) {
    const v = HILL.crest + long * k, y = heightAt(v), end = v + long - R.run, post = (at, h, high = R.rail) => b.box('metalDark', -at, h - 1, rail, 1.4, high + 1, 1.4, SMALL);
    b.box('concrete', -(v + end) / 2, y - 14, z, end - v, 14, WAY.stair, { tint: GREYS[k % GREYS.length] });
    for (let i = 0; i < R.steps; i++) {
      const at = end + tread * (i + 0.5), h = y - (fall / R.steps) * (i + 1);
      b.box('concrete', -at, h - 12, z, tread, 12, WAY.stair, { tint: 0x7d8280 });
      b.box('hazard', -at - tread / 2 + 0.4, h - 0.2, z, 0.8, 0.5, WAY.stair, { ...SMALL, tint: 0xb9b3a4 });
    }
    for (const at of [v + 1, (v + end) / 2, end]) post(at, y);
    for (const high of [R.rail, R.rail * 0.55]) {
      b.beam('metal', -v, y + high, rail, -end, y + high, rail, 1.5, { tint: STEEL, ...SMALL });
      b.beam('metal', -end, y + high, rail, -(v + long), y - fall + high, rail, 1.5, { tint: STEEL, ...SMALL });
    }
    if (!R.lamps.includes(k)) continue;
    post(v + 1, y, 26);
    b.box('metalDark', -v - 1, y + 26, rail - side * 3, 4, 1.6, 9, { ...SMALL, tint: DARK });
    b.lamp(-v - 1, y + 25, rail - side * 5, 3.4, { color: 0xffe2b0, haloScale: 6, intensity: 0.8, distance: 0.9 });
  }
}

/** The paving on the hill, from the bridge to the head of the ramp. */
function place(b, side) {
  const rows = [FRONT + 4, 38, 72, HILL.crest], cols = [6, 46, 87, OUT];
  for (let i = 1; i < rows.length; i++) for (let k = 1; k < cols.length; k++) {
    const [v0, v1, u0, u1] = [rows[i - 1], rows[i], cols[k - 1], cols[k]];
    b.box('concrete', -(v0 + v1) / 2, TOP - 8, (side * (u0 + u1)) / 2, v1 - v0 - R.joint, 8 + R.over, u1 - u0 - R.joint, { tint: GREYS[(i * 2 + k) % GREYS.length] });
  }
  b.box('hazard', -HILL.crest + 3, TOP + R.over, side * MID, 4, 0.4, WAY.wide, { ...SMALL, tint: 0xb9b3a4 });
}

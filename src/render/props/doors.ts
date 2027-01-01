import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// The flood doors of the valley (sim/worldgen/doors.ts; measures: DEFENCE.barrage): a barrage as rivers have them. Towers of concrete to both sides of the opening, wing walls from
// them into the rock, abutments that hold the hills behind back from the water; between the towers a steel leaf as long as the opening, let down onto its sill or drawn up under
// the truss that carries its hoists; and behind it the bridge one fires from. Then what stands at the post behind: shelters, lockers, lamps.
// Frames: +X looks toward the enemy, +Z along the door, y 0 is the ground behind it; `to` is the way along Z in which the opening lies.
import { DEFENCE, PROPS } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { numeral } from './numerals.ts';
import { chance, ladder, paneRows, pick, range } from './parts.ts';
import { ramp } from './ramps.ts';

const door = PROPS.gate.door, { over: TOP, deck: [, DEEP] } = DEFENCE.barrage, SIDES = [-1, 1], SMALL = { cast: false };
const WHITE = swatch.gray848, PALE = swatch.steel724, STEEL = swatch.steel608, DARK = swatch.slate434, { bed: BED, tower: TOWER, truss: TRUSS, leaf: LEAF } = door;

/** How high the top of a wall stands over the ground behind its door. */
const topOf = ({ H: height, o: object }: ObstacleShape) => (object.crest === undefined ? height : object.crest - object.base);

/** What stands beside an opening. o.side: on which side of it. */
export function floodgate(builder: Builder, shape: ObstacleShape) {
  if (shape.o.style === 'wing') wing(builder, shape);
  else if (shape.o.style === 'spur') spur(builder, shape);
  else if (shape.o.style === 'head' || shape.o.style === 'back') abutment(builder, shape); // a pier is a leg of the tower that the wing wall carries
}

/** The wing wall into the rock and, at its inner end, the tower: two legs, before the leaf and behind the bridge, with the engine room across them. */
function wing(builder: Builder, shape: ObstacleShape) {
  const { W: halfWidth, D: length, o: object } = shape, to = -(object.side ?? 1), { wide, deep, high, back } = TOWER, posZ = to * (length - wide / 2), room = high - 44, top = topOf(shape);
  builder.box('panel', 0, BED - 20, 0, halfWidth * 2, top - 7 - BED + 20, length * 2, { tint: WHITE });
  builder.box('concrete', 0, top - 7, 0, halfWidth * 2 + 8, 7, length * 2, { tint: PALE });
  builder.box('hazard', halfWidth + 0.8, top - 16, 0, 1.4, 7, length * 2, SMALL);
  builder.box('coolGlow', -halfWidth - 1, top - 12, 0, 1.4, 2, length * 1.8, { ...SMALL, glow: 1.2 });
  for (const side of [-0.55, 0.05, 0.62]) builder.box('concrete', halfWidth + 1, BED - 20, side * length, 6, top + 13 - BED, 26, { tint: PALE }); // ribs as high as the wall itself: nothing to step up on
  for (const posY of [0.26, 0.5, 0.74]) builder.box('concreteDark', halfWidth + 0.5, lerp(BED, top, posY), 0, 3, 5, length * 2, { ...SMALL, tint: PALE });
  for (const posX of [0, -back]) {
    builder.box('panel', posX, BED - 20, posZ, deep, high - BED + 20, wide, { tint: WHITE });
    builder.box('metalDark', posX, top + 40, posZ, deep + 5, 8, wide + 5, { tint: DARK });
    builder.box('hazard', posX, top - 3, posZ, deep + 1.6, 9, wide + 1.6, SMALL);
  }
  // The guide covers both sliding panels and stays clear of the walkway behind the gate.
  builder.box('metalDark', LEAF.x - halfWidth, BED, to * (length - 1.75), DEFENCE.gate.thick + 4, high - BED, 5, { tint: swatch.slate314 });
  builder.box('panel', -back / 2, room, posZ, back + deep + 16, high - room, wide + 14, { tint: PALE });
  builder.box('metal', -back / 2, high, posZ, back + deep + 26, 7, wide + 24, { tint: STEEL });
  builder.sub(-back / 2, room, posZ - to * (wide / 2 + 7), (-to * Math.PI) / 2, () => paneRows(builder, 0.4, back / 2, 1, high - room, { only: [2], sill: 16, h: 12, w: 22, spacing: 30 }));
  builder.box('coolGlow', deep / 2 + 9, room + 5, posZ, 1.4, 3, wide + 10, { ...SMALL, glow: 1.4 });
  ladder(builder, -back - deep / 2 - 3, posZ, 0, room);
  builder.beam('metalDark', -back / 2, high, posZ, -back / 2, high + 62, posZ, 3);
  builder.blink(-back / 2, high + 64, posZ, 5);
  for (const side of SIDES) { // lamps on arms: one on the water before the door, one on the bridge
    const posX = side > 0 ? deep / 2 + 26 : -back / 2;
    builder.beam('metalDark', side > 0 ? deep / 2 : posX, room - 6, posZ, posX, room - 12, posZ + to * 30, 4, SMALL);
    builder.lamp(posX, room - 14, posZ + to * 34, 6, { color: swatch.slate957, haloScale: 8, intensity: side > 0 ? 1.7 : 1.2, distance: side > 0 ? 2.2 : 1.4 });
  }
}

/** From the wing wall back into the rock before it. */
function spur(builder: Builder, shape: ObstacleShape) {
  const { W: halfWidth, D: length } = shape, top = topOf(shape);
  builder.box('panel', 0, BED - 20, 0, halfWidth * 2, top - 7 - BED + 20, length * 2, { tint: WHITE });
  builder.box('concrete', 0, top - 7, 0, halfWidth * 2, 7, length * 2 + 8, { tint: PALE });
}

/** One part of the wall that holds a hill back from the river; at its head is the way up the hill. */
function abutment(builder: Builder, shape: ObstacleShape) {
  const { W: halfWidth, D: length, o: object } = shape, top = topOf(shape);
  builder.box('panel', 0, BED - 20, 0, halfWidth * 2 + 0.5, top - 4 - BED + 20, length * 2, { tint: PALE });
  builder.box('metalDark', 0, top - 4, 0, halfWidth * 2 + 0.5, 4, length * 2 + 6, { tint: DARK });
  for (const side of SIDES) builder.box('coolGlow', 0, 4, side * (length + 0.8), halfWidth * 1.96, 2, 1.2, { ...SMALL, glow: 0.8 });
  if (object.style === 'head') builder.sub(halfWidth + DEEP + 6, 0, -(object.side ?? 1) * length, 0, () => ramp(builder, object.side ?? 1));
}

/** The upper panel carries the number and the countdown. The lower slides up behind it. */
export function leaf(builder: Builder, half: number, count: number) {
  const { split, top: leafTop } = LEAF, length = half * 2 + 8, ribs = Math.round(half / 26), high = leafTop - split;
  const face = DEFENCE.gate.thick, front = face - 5, back = LEAF.x - 1;
  builder.box('metal', (front + back) / 2, split, 0, front - back, high, length, { tint: swatch.slate660, closed: true });
  for (const y of [split, leafTop - 13]) builder.box('metalDark', (back + face) / 2, y, 0, face - back, 7, length, { tint: DARK });
  for (let i = -ribs; i <= ribs; i++) if (Math.abs(i / ribs) > 0.36) {
    builder.box('metal', front + 2, split + 4, (i / ribs) * (half - 6), 4, high - 10, 8, { tint: STEEL });
  }
  builder.box('panel', front + 1.5, split + 8, 0, 3, high - 20, length * 0.32, { tint: door.stripe, ...SMALL });
  numeral(builder, count, front + 3, split + high / 2, 0, door.number, 1);
  numeral(builder, count, back, split + high / 2, 0, door.number * 0.8, -1);
  builder.box('hazard', LEAF.x + 3, leafTop - 6, 0, face - 6, 6, length, SMALL);
}

/** The sliding foot with its barred sluices, drawn in the closed position. */
export function sluices(builder: Builder, half: number) {
  const length = half * 2 + 8, open = Math.round(half / 40), front = LEAF.x - 4;
  builder.box('metal', LEAF.x / 2, BED, 0, LEAF.x - 8, LEAF.split + 6 - BED, length, { tint: STEEL, closed: true });
  for (const y of [BED + door.sluice + 4, LEAF.split - 12]) builder.box('metalDark', (LEAF.x + 1) / 2, y, 0, LEAF.x - 7, 6, length, { tint: DARK });
  for (let i = 0; i < open; i++) {
    const posZ = ((i + 0.5) / open * 2 - 1) * half * 0.94, wide = (half * 0.94) / open * 1.5;
    builder.box('charred', front + 0.4, BED + 3, posZ, 1, door.sluice, wide, { tint: swatch.slate162 });
    for (let column = -3; column <= 3; column++) builder.box('steel', front + 1, BED + 2, posZ + (column / 3.4) * (wide / 2), 1, door.sluice + 3, 3, { tint: swatch.steel758 });
  }
}

/** The bridge behind the leaf, `half` to both sides: a deck of plates on girders, toward the enemy a parapet one fires over. */
export function bridge(builder: Builder, half: number) {
  const length = half * 2 + 12, count = Math.round(half / 27), mid = -DEEP / 2;
  builder.box('metalDark', mid, TOP - 7, 0, DEEP, 6.4, length, { tint: DARK });
  builder.box('grate', mid - 3, TOP - 0.6, 0, DEEP - 16, 0.8, length, SMALL);
  for (const posX of [-10, mid, -DEEP + 10]) builder.box('metalDark', posX, TOP - 24, 0, 10, 18, length, { tint: DARK });
  builder.box('metal', -2, TOP, 0, 5, 9, length, { tint: STEEL });
  builder.box('grate', -2, TOP + 9, 0, 7, 1.6, length, SMALL);
  builder.box('hazard', -7.6, TOP + 0.3, 0, 5, 0.5, length, SMALL);
  builder.box('metalLight', -DEEP + 2, TOP + 13, 0, 1.6, 1.6, length, SMALL);
  for (let index = -count; index <= count; index++) builder.box('metalDark', -DEEP + 2, TOP, (index / count) * (half - 2), 1.6, 13, 1.6, SMALL);
  for (let index = -count; index < count; index++) builder.box('warmGlow', -DEEP + 3.4, TOP + 3, ((index + 0.5) / count) * half, 1, 2.4, 7, { ...SMALL, glow: 1.8 });
}

/** The truss across the top, `half` to both sides, with the drums and cables of the hoist and the board with the clock (doorclock.ts). */
export function truss(builder: Builder, half: number) {
  const { from: posY, high, deep } = TRUSS, length = half * 2 + 20, count = Math.round(half / 30), { at, wide, tall } = door.clock;
  for (const side of SIDES) {
    const posX = LEAF.x + side * deep / 2;
    builder.box('metal', posX, posY, 0, 9, 9, length, { tint: STEEL });
    builder.box('metal', posX, posY + high - 9, 0, 9, 9, length, { tint: STEEL });
    for (let index = -count; index < count; index++) builder.beam(
      'metalDark', posX, posY + 6, ((index % 2 ? index : index + 1) / count) * half, posX, posY + high - 6,
      ((index % 2 ? index + 1 : index) / count) * half, 5, SMALL
    );
    builder.box('hazard', posX + side * 5, posY, 0, 1.2, 8, length, SMALL);
  }
  builder.box('metalDark', LEAF.x, posY + high, 0, deep + 16, 4, length, { tint: DARK });
  for (const side of SIDES) {
    builder.add('metalDark', builder.U.cyl, LEAF.x, posY + high + 17, side * half * 0.55, 26, 58, 26, { rx: Math.PI / 2 });
    builder.box('metal', LEAF.x, posY + high + 4, side * half * 0.8, 38, 26, 36, { tint: swatch.orange591 });
    builder.blink(LEAF.x + deep / 2 + 6, posY + high * 0.5, side * half * 0.86, 5);
  }
  builder.box('metalDark', LEAF.x, at - tall / 2 - 4, 0, 11, tall + 8, wide + 10, { tint: swatch.slate208 });
  for (const side of SIDES) builder.box('metalDark', LEAF.x, posY + high, side * wide * 0.4, 9, at - tall / 2 - posY - high, 9, SMALL);
}

/** What is left of it to the end, at one side of the opening: a stump of the bridge. */
export function stump(builder: Builder, to: number) {
  builder.box('metal', -DEEP / 2, TOP - 7, to * 9, DEEP, 7, 20, { tint: swatch.steel614 });
  for (const posX of [-10, -DEEP / 2, -DEEP + 10]) builder.beam('metalDark', posX, TOP - 15, to * 4, posX, TOP - 38, to * 34, 11, { depth: 9, tint: DARK });
}

/** The hoist on one end of the truss. */
export function hoist(builder: Builder, to: number) {
  const posY = TRUSS.from + TRUSS.high;
  builder.box('metal', LEAF.x, posY, to * 26, 44, 34, 40, { tint: PALE });
  builder.box('coolGlow', LEAF.x + 22.6, posY + 22, to * 26, 1.2, 5, 26, { ...SMALL, glow: 1.6 });
}

// ---------- the post ----------

/** Shelter of an automated post: a low block with armoured shoulders, the relay that feeds the door in its back, an aerial. */
export function shelter(builder: Builder, { W: halfWidth, D: length, H: height }: ObstacleShape) {
  builder.box('concrete', 0, -10, 0, halfWidth * 2 + 8, 16, length * 2 + 8, { tint: swatch.steel636 });
  builder.box('panel', 0, 0, 0, halfWidth * 2 - 8, height, length * 2 - 8, { tint: WHITE });
  builder.box('metal', 0, height, 0, halfWidth * 2, 6, length * 2, { tint: STEEL });
  for (const side of SIDES) {
    builder.beam('metal', side * (halfWidth + 1), 0, 0, side * (halfWidth - 7), height, 0, 7, { depth: length * 1.7, tint: swatch.steel676 });
    builder.box('coolGlow', side * (halfWidth - 3), height * 0.8, 0, 1.4, 2.4, length * 1.2, { ...SMALL, glow: 1.2 });
    builder.cyl('metalDark', side * halfWidth * 0.42, height + 4, 0, 13, 15);
    builder.add('allyGlow', builder.U.cyl, side * halfWidth * 0.42, height + 14, 0, 27.5, 2.4, 27.5, SMALL);
  }
  builder.box('metalDark', 0, 2, length - 3, 24, height * 0.72, 3, { ...SMALL, tint: DARK });
  builder.box('allyGlow', 0, height * 0.78, length - 2, 16, 2, 2, SMALL);
  builder.beam('metalDark', halfWidth * 0.7, height, -length * 0.7, halfWidth * 0.7, height + 60, -length * 0.7, 2);
  builder.add('metalLight', builder.U.dome, -halfWidth * 0.72, height + 12, -length * 0.6, 24, 9, 24, { rz: 0.9 });
  builder.blink(halfWidth * 0.7, height + 61, -length * 0.7, 2.4);
}

/** Supply lockers: steel boxes with a lit seam, set down in a row. */
export function locker(builder: Builder, { W: halfWidth, D: length, H: height }: ObstacleShape) {
  const tint = pick(builder, [swatch.steel804, swatch.steel676, swatch.amber673]);
  builder.box('metal', 0, 0, 0, halfWidth * 1.9, height, length * 1.9, { tint });
  builder.box('metalDark', 0, height * 0.62, 0, halfWidth * 1.94, 1.6, length * 1.94, SMALL);
  builder.box('coolGlow', halfWidth * 0.96, height * 0.4, 0, 0.8, 1.6, length, { ...SMALL, glow: 1.4 });
  if (chance(builder, 0.6)) builder.box(
    'metal', range(builder, -3, 3), height, range(builder, -3, 3), halfWidth * 1.3, height * 0.6, length * 1.4,
    { ry: range(builder, -0.2, 0.2), tint: swatch.steel719 }
  );
}

/** A lamp of the post: a slender mast bent over at the top, cold light; +X the way it leans. */
export const doorlight = {
  name: 'doorlight', lod: 'tree', cast: true, variant: () => 'v0',
  model: (builder: Builder) => {
    builder.box('metalDark', 0, -4, 0, 12, 8, 12);
    builder.beam('metal', 0, 0, 0, 0, 74, 0, 4, { tint: swatch.steel719 });
    builder.beam('metal', 0, 73, 0, 22, 84, 0, 3.4, { tint: swatch.steel719 });
    builder.box('metalDark', 24, 82, 0, 20, 3, 9);
  },
  extras(builder: Builder) {
    builder.box('coolGlow', 24, 81, 0, 17, 1.2, 7, { cast: false, glow: 2.6 });
    builder.halo(24, 80, 0, 46, swatch.denim926, 0.5);
    builder.light(30, 60, 0, swatch.denim926, 1.1, 1.3);
    builder.coneTo(24, 80, 0, 36, 0, 0, 46);
  },
};

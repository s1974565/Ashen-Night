import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// The great dam at the head of the valley (sim/worldgen/valley.ts): a thin arch of concrete that leans over its foot, ribs of light up its face, the crown with its road, lamps and
// guns, gates for the floodwater, and at its foot the turbine hall under its pipes. Its floodlights and its water move (damlight.ts). +X looks down the valley, +Z east; the arch bows away from the viewer.
import { PROPS } from '../../config/index.ts';
import { numeral } from './numerals.ts';
import { lattice, paneRows, pick } from './parts.ts';

const map = PROPS.dam, SIDES = [-1, 1], SMALL = { cast: false };
const PALE = swatch.steel894, WHITE = swatch.gray965, STEEL = swatch.steel563;

/** Runs fn in a frame on the arch `z` east of its middle: +X out of its face, +Z along it, the origin at its foot. */
function onArch(builder: Builder, posZ: number, fn: () => void) {
  builder.sub(map.R - Math.sqrt(map.R * map.R - posZ * posZ), 0, posZ, Math.asin(posZ / map.R), fn);
}

/** The same as a point: `out` of the face and `y` up, `z` east of the middle. */
export function arch(posZ: number, out: number, posY: number) {
  const sine = posZ / map.R, cosine = Math.sqrt(1 - sine * sine);
  return [map.R * (1 - cosine) + out * cosine, posY, posZ - out * sine];
}

/** How far the face stands out at height share t: the foot thick, the middle slender, the crown a little over the valley again. */
export const bulge = (progress: number) => map.foot * (1 - progress) ** 2 + map.lean * progress * progress;

/** One length of the arch. */
function length(builder: Builder, height: number, width: number, index: number) {
  const count = 9, high = height - map.crown;
  for (let column = 0; column < count; column++) {
    const [t0, t1] = [column / count, (column + 1) / count], tint = pick(builder, [PALE, PALE, swatch.steel718, swatch.steel766]);
    builder.beam('panel', bulge(t0) - 40, column ? high * t0 : -160, 0, bulge(t1) - 40, high * t1, 0, 80, { depth: width + 2, tint });
    builder.beam('metalDark', bulge(t1) + 1, high * t1 - 5, 0, bulge(t1) + 1, high * t1 + 3, 0, 5, { depth: width + 2, ...SMALL, tint: swatch.slate486 });
  }
  if (index % 2) return;
  for (let column = 0; column < count; column++) { // a rib
    const [t0, t1] = [column / count, (column + 1) / count], out = 24;
    builder.beam('concrete', bulge(t0) + out / 2 - 4, column ? high * t0 : -160, 0, bulge(t1) + out / 2 - 4, high * t1, 0, out + 14, { depth: 26, tint: WHITE });
    if (index % 4 === 0) builder.beam(
      'coolGlow', bulge(t0) + out + 4, high * t0 + (column ? 0 : 90), 0, bulge(t1) + out + 4,
      high * t1 - (column === count - 1 ? 40 : 0), 0, 2, { depth: 5, ...SMALL, glow: map.glow }
    );
  }
}

/** The walks across the face, for whoever looks after it: a ledge, a rail and a row of lamps no larger than a man. Across a spillway's fall there is none. */
function decks(builder: Builder, height: number, width: number) {
  const { every, lamp } = map.decks, high = height - map.crown, count = Math.round(width / lamp);
  for (let posY = every; posY < high - every * 0.4; posY += every) {
    const posX = bulge(posY / high) + 30;
    builder.box('metalDark', posX, posY, 0, 26, 4, width, { ...SMALL, tint: swatch.slate434 });
    builder.box('metalLight', posX + 12, posY + 13, 0, 1.4, 1.4, width, SMALL);
    for (let column = 0; column < count; column++) builder.box('warmGlow', posX - 6, posY + 15, ((column + 0.5) / count - 0.5) * width, 3, 5, 5, { ...SMALL, glow: 2.4 });
  }
}

/** How high one is, in metres, every hundred of them (10 units to the metre). */
function marks(builder: Builder, height: number, posZ: number) {
  const { high } = map.marks, top = height - map.crown;
  for (let material = 1; material * 1000 < top - high; material++) {
    const posY = material * 1000;
    onArch(builder, posZ, () => {
      [material, 0, 0].forEach((digit, offset) => numeral(builder, digit, bulge(posY / top) + 38, posY + 90, (1 - offset) * high * 0.8, high, 1));
    });
  }
}

/** The road along the top: a slab over the face, its rail, lamps, and here and there a gatehouse or a gun. */
function crown(builder: Builder, height: number, width: number, index: number) {
  const top = height - map.crown, out = map.lean;
  builder.box('concrete', out - 34, top, 0, 118, map.crown, width + 2, { tint: WHITE });
  builder.box('metalDark', out + 28, top + map.crown * 0.35, 0, 3, map.crown * 0.3, width + 2, SMALL);
  builder.box('warmGlow', out + 30, top + map.crown * 0.44, 0, 1.4, 5, width * 0.86, { ...SMALL, glow: 1.1 });
  builder.box('metalLight', out + 20, height, 0, 4, 13, width + 2, { ...SMALL, tint: swatch.steel710 });
  builder.lamp(out - 40, height + 44, 0, 6, { haloScale: 9, light: false });
  builder.beam('metalDark', out - 48, height, 0, out - 48, height + 48, 0, 3, SMALL);
}

/** Twin barrels on a turret, turned down the valley. Nobody has fired them for twelve years. */
function gun(builder: Builder, posX: number, posY: number, offset: number) {
  builder.sub(posX, posY, 0, (builder.rand() - 0.5) * 0.5, () => builder.scaled(offset, () => {
    builder.cyl('metalDark', 0, 0, 0, 34, 16);
    builder.box('metal', -6, 14, 0, 66, 34, 60, { tint: swatch.steel630 });
    builder.box('metalDark', 26, 24, 0, 24, 20, 48);
    for (const side of SIDES) builder.beam('metalDark', 34, 34, side * 14, 150, 62, side * 14, 9, { geo: builder.U.cyl8 });
    builder.box('allyGlow', -39.6, 24, 0, 0.8, 9, 30, SMALL);
  }));
}

/** A tower on the crown over the works of the floodgates. */
function gatehouse(builder: Builder, height: number, width: number) {
  const out = map.lean;
  builder.box('panel', out - 30, height, 0, 130, 120, width * 0.82, { tint: WHITE });
  builder.box('metalDark', out - 30, height + 120, 0, 142, 14, width * 0.9);
  builder.box('window', out + 35.6, height + 62, 0, 1.4, 26, width * 0.64, SMALL);
  builder.box('coolGlow', out + 36, height + 106, 0, 1.4, 5, width * 0.8, { ...SMALL, glow: map.glow });
  lattice(builder, 'metalLight', 16, 6, height + 134, height + 290, 4, 2.4);
  builder.blink(0, height + 296, 0, 8);
}

const lengthOf = (halfDepth: number) => (2 * halfDepth) / map.lengths, middleOf = (halfDepth: number, index: number) => -halfDepth + lengthOf(halfDepth) * (index + 0.5), fromMiddle = (index: number) => Math.abs(index - (map.lengths - 1) / 2);
const isBay = (index: number) => fromMiddle(index) > map.spill.from && fromMiddle(index) < map.spill.to, isOpen = (index: number) => isBay(index) && !map.spill.shut.includes(index);
const mouthOf = (height: number) => height - map.crown - map.spill.height - 26;

/** The bays that let water through, of a dam D to both sides: z their middle, w their width. */
export const openBays = (halfDepth: number) => Array.from({ length: map.lengths }, (_, index) => index).filter(isOpen).map((index) => ({ z: middleOf(halfDepth, index), w: lengthOf(halfDepth) }));
/** Where the water is on its way down, t from 0 to 1: [out of the face, height]. */
export function fallAt(progress: number, height: number) {
  const posY = mouthOf(height);
  return [bulge(posY / (height - map.crown)) + 30 + map.fall.out * Math.sqrt(progress), posY + 14 - (posY + 34) * progress];
}

/** A bay of the spillway: a deep mouth under the crown and its steel gate. */
function spillway(builder: Builder, height: number, width: number, open: boolean) {
  const posY = mouthOf(height), posX = bulge(posY / (height - map.crown));
  builder.box('charred', posX + 2, posY, 0, 6, map.spill.height, width * 0.78, { ...SMALL, tint: swatch.slate200 });
  builder.box('metal', posX + 10, posY + (open ? map.spill.height * 0.4 : 0), 0, 12, map.spill.height * (open ? 0.6 : 1), width * 0.74, { tint: STEEL });
  builder.box('hazard', posX + 17, posY + (open ? map.spill.height * 0.4 : 4), 0, 1.4, 8, width * 0.72, SMALL);
  for (const side of SIDES) builder.box('concrete', posX + 34, posY - 40, side * width * 0.46, 76, map.spill.height + 66, 18, { tint: WHITE });
  if (!open) return;
  const [out] = fallAt(1, height); // spray at its foot
  builder.halo(out, 60, 0, 560, swatch.denim916, 0.26);
  builder.halo(out + 90, 150, 0, 760, swatch.denim857, 0.12);
}

/** The turbine hall: windows lit from end to end, four pipes as thick as a house coming down to it out of the wall, switchgear on its roof. */
function hall(builder: Builder) {
  const { length: localLength, deep, high, x: posX } = map.hall, halfDepth = localLength / 2;
  builder.box('concreteDark', posX, -40, 0, deep + 30, 52, localLength + 40, { tint: swatch.steel609 });
  builder.box('panel', posX, 0, 0, deep, high, localLength, { tint: WHITE });
  builder.box('metalDark', posX, high, 0, deep + 16, 10, localLength + 16);
  builder.sub(posX, 0, 0, 0, () => paneRows(builder, deep / 2, halfDepth, 1, high, { only: [2], sill: high * 0.36, h: high * 0.34, w: 34, spacing: 46 }));
  builder.box('coolGlow', posX + deep / 2 + 9, high + 3, 0, 1, 4, localLength, { ...SMALL, glow: map.glow });
  for (const posZ of [-0.36, -0.12, 0.12, 0.36].map((across) => across * localLength)) {
    const top = 620, from = bulge(top / map.height);
    builder.beam('metalLight', from + 60, top, posZ * 1.05, posX - deep * 0.3, high * 0.6, posZ, 74, { geo: builder.U.cyl, tint: swatch.steel791 });
    builder.box('concrete', from + 60, top - 60, posZ * 1.05, 150, 130, 124, { tint: WHITE });
    for (const progress of [0.25, 0.5, 0.75]) builder.box('metalDark', from + (posX - deep * 0.3 - from) * progress, top + (high * 0.6 - top) * progress - 46, posZ, 84, 18, 92, SMALL);
    builder.box('metal', posX + 10, high + 10, posZ, 70, 26, 90, { tint: STEEL });
  }
  for (const side of SIDES) {
    lattice(builder, 'metalLight', 22, 9, 0, 250, 5, 2.6);
    builder.sub(posX + 30, 0, side * (halfDepth + 90), 0, () => { lattice(builder, 'metalLight', 24, 9, 0, 280, 5, 2.8); builder.blink(0, 286, 0, 6); });
    builder.light(posX + deep, 60, side * localLength * 0.3, swatch.slate938, 1.2, 2);
  }
}

/** W, D, H: of the footprint; the arch runs D to both sides. */
export function dam(builder: Builder, { D: halfDepth, H: height }: ObstacleShape) {
  const width = lengthOf(halfDepth);
  hall(builder);
  for (const [posZ, posY, size, angle] of map.haze) builder.halo(map.R - Math.sqrt(map.R * map.R - posZ * posZ) + 220, posY, posZ, size, swatch.denim806, angle); // spray and dust in the floodlights
  marks(builder, height, map.marks.at);
  for (let index = 0; index < map.lengths; index++) {
    const posZ = middleOf(halfDepth, index), mid = fromMiddle(index);
    onArch(builder, posZ, () => {
      length(builder, height, width * 1.04, index);
      if (!isOpen(index)) decks(builder, height, width * 1.04);
      crown(builder, height, width * 1.04, index);
      if (isBay(index)) spillway(builder, height, width, isOpen(index));
      if (Math.abs(mid - map.spill.from) < 0.6 || Math.abs(mid - map.spill.to) < 0.6) gatehouse(builder, height, width);
      else if (index % 3 === 1 && mid > map.spill.to) gun(builder, map.lean - 26, height + 2, 1.5);
    });
  }
}

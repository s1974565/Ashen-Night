import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape, DecorShape } from './place.ts';
// Newfield Station (STATION, sim/worldgen/station.ts): the hall of the terminus with its two wings, the great roof over the heads of the tracks, platforms and buffers; and what those who wait there
// have made its barricades of: heaps of doors, panels, beams and benches, and the houses they took them from, half apart. Front +X.
import { PROPS as P } from '../../config/index.ts';
import { HALF_PI, chance, pick, range } from './parts.ts';

const SIDES = [-1, 1], COLD = swatch.slate937, WARM = swatch.amber904, ROOF = swatch.mist448, STONE = swatch.sand788, BRICK = swatch.umber676;
const TIMBER = [swatch.umber548, swatch.umber603, swatch.umber484, swatch.umber642], DOORS = [swatch.brick405, swatch.mist394, swatch.umber513, swatch.sage440, swatch.stone759], PANELS = [swatch.sand851, swatch.pine810, swatch.umber722, swatch.sage733];

/** A round arch of light in a wall facing +X: `w` wide, `h` high to the crown, glazing bars before it. */
function archWindow(builder: Builder, posX: number, posY: number, posZ: number, width: number, height: number, glow: number) {
  const radius = width / 2;
  builder.box('warmGlow', posX, posY, posZ, 1, height - radius, width, { glow, cast: false });
  builder.add('warmGlow', builder.U.cyl, posX, posY + height - radius, posZ, width, 1, width, { rz: HALF_PI, glow, cast: false });
  for (const side of [-0.25, 0, 0.25]) builder.box('metalDark', posX + 0.9, posY, posZ + side * width, 1, height - radius + Math.sqrt(0.25 - side * side) * width, 1.6, { cast: false });
  for (let across = 14; across < height - radius; across += 16) builder.box('metalDark', posX + 0.9, posY + across, posZ, 1, 1.6, width, { cast: false });
}

/** The hall: a high gabled nave whose whole front is one arch of glass, a clock over it, a tower beside; people come in under the canopy at the front and out to the tracks at the back. */
export function stationHall(builder: Builder) {
  const halfWidth = 66, halfDepth = 108, height = 172;
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 8, 11, halfDepth * 2 + 6);
  builder.box('brick', 0, 2, 0, halfWidth * 2, height, halfDepth * 2, { tint: STONE });
  const gableFront = halfWidth + 6;
  builder.add('roofMetal', builder.U.gable, 0, height + 25, 0, gableFront * 2, 46, halfDepth * 2 + 12, { tint: ROOF });
  for (const side of SIDES) {
    for (const posZ of [-0.88, 0.88]) builder.box('stone', side * (halfWidth + 2), 0, posZ * halfDepth, 7, height + 6, 13, { tint: swatch.sand849 });
    builder.box('stone', side * (halfWidth + 2), height - 2, 0, 6, 6, halfDepth * 2 + 4, { tint: swatch.sand849 });
    builder.sub(0, 0, 0, side > 0 ? 0 : Math.PI, () => {
      archWindow(builder, halfWidth + 0.8, 38, 0, 132, 118, 1.35);
      for (const posZ of [-62, -31, 0, 31, 62]) {
        builder.box('shopfront', halfWidth + 1, 2, posZ, 1.4, 25, 22, { cast: false });
        builder.box('warmGlow', halfWidth + 1.6, 23, posZ, 1, 3, 20, { glow: 1.6, cast: false });
      }
    });
  }
  const dial = { tint: WARM, glow: 1.5, cast: false };
  const clockY = height + 18, handsX = gableFront + 3.25;
  builder.add('metalDark', builder.U.cyl, gableFront + 0.5, clockY, 0, 34, 2, 34, { rz: HALF_PI, cast: false });
  builder.add('lamp', builder.U.cyl, gableFront + 2, clockY, 0, 30, 2, 30, { ...dial, rz: HALF_PI });
  builder.box('metalDark', handsX, clockY, 0, 1, 12, 1.4, { cast: false });
  builder.box('metalDark', handsX, clockY - 1, 4, 1, 1.4, 9, { cast: false });
  builder.box('roofMetal', halfWidth + 26, 31, 0, 56, 2.6, halfDepth * 2.05, { tint: swatch.mist505 }); // the canopy before its doors
  for (const posZ of [-0.96, -0.34, 0.34, 0.96]) builder.beam('metalLight', halfWidth + 48, 0, posZ * halfDepth, halfWidth + 48, 31, posZ * halfDepth, 3);
  builder.box('coolGlow', halfWidth + 26, 29, 0, 3, 1, halfDepth * 1.9, { glow: 1.3, cast: false });
  builder.box('metalDark', halfWidth + 53, 32, 0, 3, 15, 96);
  builder.box('paint', halfWidth + 55, 37, 8, 1, 5, 64, { tint: swatch.gray966, cast: false });
  for (const size of [[11, 4], [4, 11]]) builder.box('medical', halfWidth + 55, 39.5 - size[0] / 2, -34, 1.6, size[0], size[1], { cast: false });
  builder.halo(halfWidth + 58, 40, -30, 60, P.clinicSign);
  const tz = -halfDepth + 20; // the tower
  builder.box('brick', -halfWidth + 20, 2, tz, 40, height + 104, 40, { tint: BRICK });
  builder.box('stone', -halfWidth + 20, height + 70, tz, 45, 6, 45, { tint: swatch.sand849 });
  builder.add('roofMetal', builder.U.pyramid, -halfWidth + 20, height + 128, tz, 52, 46, 52, { tint: ROOF });
  for (const [posX, posZ] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) builder.add(
    'lamp', builder.U.cyl, -halfWidth + 20 + posX * 20.6, height + 88, tz + posZ * 20.6, 25, 1.4, 25,
    { ...dial, rx: posX ? 0 : HALF_PI, rz: posX ? HALF_PI : 0 }
  );
  builder.blink(-halfWidth + 20, height + 154, tz, 4);
  for (const posZ of [-0.8, 0.8]) builder.lamp(halfWidth + 30, 26, posZ * halfDepth, 6, { color: COLD, intensity: 1.3, distance: 1.7 });
  builder.light(-halfWidth - 40, 40, 0, WARM, 1.3, 1.6);
  builder.light(0, height + 90, tz + 28, WARM, 0.8, 1.2);
  builder.height = height + 96;
}

/** A wing of the hall: two storeys of tall windows between pilasters, an arcade below, chimneys on a long low roof. */
export function stationWing(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const wall = height - 14, bays = Math.max(3, Math.round(halfDepth / 17)), step = (2 * halfDepth) / bays;
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 4, 11, halfDepth * 2 + 2);
  builder.box('brick', 0, 2, 0, halfWidth * 2, wall, halfDepth * 2, { tint: BRICK });
  builder.add('roofMetal', builder.U.gable, 0, wall + 9, 0, halfDepth * 2 + 8, 18, halfWidth * 2 + 10, { ry: HALF_PI, tint: ROOF });
  builder.box('stone', 0, wall - 1, 0, halfWidth * 2 + 4, 4, halfDepth * 2 + 2, { tint: swatch.sand849 });
  for (const posY of [0.32, 0.54, 0.76]) builder.box('stone', 0, wall * posY, 0, halfWidth * 2 + 3, 2.4, halfDepth * 2 + 1, { tint: swatch.sand849, cast: false });
  for (const side of SIDES) builder.sub(0, 0, 0, side > 0 ? 0 : Math.PI, () => {
    for (let index = 0; index <= bays; index++) builder.box('stone', halfWidth + 1, 0, -halfDepth + index * step, 4, wall, 5, { tint: swatch.sand799 });
    for (let index = 0; index < bays; index++) {
      const posZ = -halfDepth + (index + 0.5) * step;
      builder.box('warmGlow', halfWidth + 0.7, 6, posZ, 1, 19, step * 0.56, { glow: chance(builder, 0.85) ? 1.3 : 0.3, cast: false });
      for (const posY of [0.34, 0.56, 0.78]) builder.box('warmGlow', halfWidth + 0.7, wall * posY + 3, posZ, 1, 15, step * 0.42, { glow: chance(builder, 0.6) ? 1 : 0.12, cast: false });
      builder.box('metalDark', halfWidth + 1.4, 6, posZ, 1, wall - 14, 1.4, { cast: false });
    }
    builder.box('roofMetal', halfWidth + 15, 26, 0, 30, 2.2, halfDepth * 1.96, { rz: -0.08, tint: swatch.mist505 });
    for (let index = 0; index <= bays; index += 2) builder.beam('metalLight', halfWidth + 28, 0, -halfDepth + index * step, halfWidth + 28, 26, -halfDepth + index * step, 2.4);
    for (const posZ of [-0.5, 0.5]) builder.lamp(halfWidth + 16, 22, posZ * halfDepth, 5, { color: COLD, intensity: 1.1, distance: 1.4, light: posZ > 0 });
  });
  for (const posZ of [-0.6, 0.2]) builder.box('brick', halfWidth * 0.2, wall + 6, posZ * halfDepth, 9, 24, 13, { tint: swatch.umber552 });
}

/** The roof over the heads of the tracks: one span of steel ribs from wall to wall, glass in its flanks and most of its crown gone, rows of lamps hung under it. `len` along X. */
function shed(builder: Builder, { len: length }: DecorShape) {
  const len = length!;
  const half = 318, foot = 84, rise = 118, ribs = Math.round(len / 72), parts = 14, at = (index: number) => { const angle = Math.PI * (index / parts); return [foot + Math.sin(angle) * rise, -Math.cos(angle) * half]; };
  for (let column = 0; column <= ribs; column++) {
    const posX = -len / 2 + (column * len) / ribs;
    for (let index = 0; index < parts; index++) {
      const [y0, z0] = at(index), [y1, z1] = at(index + 1), end = column === 0 || column === ribs;
      builder.beam('metalLight', posX, y0, z0, posX, y1, z1, end ? 7 : 5, { tint: swatch.steel589 });
      builder.beam('metalDark', posX, y0 - 13, z0 * 0.97, posX, y1 - 13, z1 * 0.97, 2.4, { cast: false });
      builder.beam('metalDark', posX, y0, z0, posX, y1 - 13, z1 * 0.97, 1.6, { cast: false });
    }
    for (const side of SIDES) {
      builder.box('stone', posX, -4, side * half, 13, 26, 13, { tint: swatch.sand748 });
      builder.beam('metalLight', posX, 20, side * half, posX, foot, side * half, 7, { tint: swatch.steel589 });
    }
  }
  for (let index = 0; index <= parts; index++) {
    const [posY, posZ] = at(index);
    builder.beam('metalLight', -len / 2, posY + 2, posZ, len / 2, posY + 2, posZ, 3, { tint: swatch.steel589, cast: index % 2 === 0 });
  }
  for (let index = 0; index < parts; index++) for (let column = 0; column < ribs; column++) {
    const crown = index > 4 && index < 9; // most of the crown has fallen in over the years
    if (chance(builder, crown ? 0.82 : 0.2)) continue;
    const [y0, z0] = at(index), [y1, z1] = at(index + 1), long = Math.hypot(y1 - y0, z1 - z0);
    builder.box('glass', -len / 2 + ((column + 0.5) * len) / ribs, (y0 + y1) / 2 + 2, (z0 + z1) / 2, len / ribs - 4, 0.8, long - 3, { rx: -Math.atan2(y1 - y0, z1 - z0), cast: false });
  }
  for (const posZ of [-248, -124, 0, 124, 248]) for (let column = 0; column < ribs; column += 2) {
    const posX = -len / 2 + ((column + 0.5) * len) / ribs;
    builder.beam('metalDark', posX, 92, posZ, posX, foot + Math.sqrt(1 - (posZ / half) ** 2) * rise - 12, posZ, 0.8, { cast: false });
    builder.box('metalDark', posX, 90, posZ, 9, 4, 9, { cast: false });
    builder.box('coolGlow', posX, 89, posZ, 7, 1, 7, { glow: 2, cast: false });
    builder.halo(posX, 87, posZ, 46, COLD, 0.45);
    builder.coneTo(posX, 88, posZ, posX, 2, posZ, 46);
    if (column % 4 === 0) builder.light(posX + 40, 74, posZ + 46, COLD, 1.2, 1.7);
  }
}

/** The marks of a platform: a white edge and a yellow line on both sides, boards with its number, waste and trolleys. `len` along X. */
function platform(builder: Builder, { len: length }: DecorShape) {
  const len = length!;
  for (const side of SIDES) {
    builder.box('concreteDark', 0, -5, side * 37, len, 6.6, 3, { tint: swatch.stone821, cast: false });
    builder.box('paint', 0, 0.4, side * 30, len, 0.7, 2.2, { tint: swatch.gold825, cast: false });
  }
  for (let posX = -len / 2 + 90; posX < len / 2 - 40; posX += 250) {
    for (const posZ of [-7, 7]) builder.beam('metalLight', posX, 0, posZ, posX, 58, posZ, 1.6);
    builder.box('paint', posX, 56, 0, 3, 12, 34, { tint: swatch.sea499 });
    for (const side of SIDES) {
      builder.box('paint', posX + side * 1.8, 58, 6, 0.6, 8, 14, { tint: swatch.steel664, cast: false });
      builder.box('warmGlow', posX + side * 1.8, 60, -9, 0.6, 3, 11, { glow: 0.5, cast: false });
    }
    const posZ = range(builder, -6, 6);
    builder.box('metal', posX + 60, 2, posZ, 17, 1.6, 9, { tint: swatch.steel568, cast: false });
    for (let index = 0; index < 4; index++) builder.box(
      'canvas', posX + 55 + (index % 2) * 9, 3.6 + (index >> 1) * 5, posZ + range(builder, -2, 2), 8, 5, 7,
      { tint: pick(builder, [swatch.umber406, swatch.denim421, swatch.red430, swatch.sage447]), ry: range(builder, -0.3, 0.3), cast: false }
    );
  }
}

/** Where a track ends: a frame of rails, a red beam with a lamp, sand behind it. Against +X. */
function buffer(builder: Builder) {
  for (const side of SIDES) {
    builder.beam('metalLight', -4, 0, side * 9, 8, 17, side * 9, 3);
    builder.beam('metalLight', -20, 0, side * 9, 6, 17, side * 9, 2.4);
  }
  builder.box('hazard', 9, 12, 0, 4, 7, 32);
  builder.box('tail', 11, 21, 0, 3, 3.4, 5, { glow: 1.8, cast: false });
  builder.halo(13, 23, 0, 20, swatch.red646, 0.5);
}

const lean = (builder: Builder, by: number) => range(builder, -by, by);
/** One thing out of a house, leaning about at x along a heap: doors, wall panels, beams, a bench, a wardrobe, bricks. */
const THINGS = [
  (builder: Builder, posX: number, thickness: number, height: number) => builder.box(
    'wood', posX, -1, lean(builder, thickness * 0.4), range(builder, 12, 15), Math.min(height * 1.05, 26), 1.6,
    { rx: lean(builder, 0.35), rz: lean(builder, 0.3), ry: lean(builder, 0.3), tint: pick(builder, DOORS) }
  ),
  (builder: Builder, posX: number, thickness: number, height: number) => builder.box(
    chance(builder, 0.5) ? 'plaster' : 'siding', posX, -2, lean(builder, thickness * 0.5),
    range(builder, 22, 32), height * range(builder, 0.7, 1), 2.6,
    { rx: lean(builder, 0.4), rz: lean(builder, 0.22), tint: pick(builder, PANELS) }
  ),
  (builder: Builder, posX: number, thickness: number, height: number) => { for (let index = 0; index < 3; index++) builder.beam(
    'timber', posX + range(builder, -22, 6), -1, lean(builder, thickness), posX + range(builder, 0, 26),
    height * range(builder, 0.8, 1.35), lean(builder, thickness), 2.4, { tint: pick(builder, TIMBER) }
  ); },
  (builder: Builder, posX: number, thickness: number, height: number) => { // a bench from the hall on its end or its back
    const posZ = lean(builder, thickness * 0.4), angle = chance(builder, 0.4) ? 1.2 : lean(builder, 0.2);
    builder.box('wood', posX, height * 0.3, posZ, 30, 2, 8, { rz: angle, tint: swatch.amber605 });
    builder.box('wood', posX, height * 0.5, posZ - 4, 30, 9, 1.6, { rz: angle, tint: swatch.amber605 });
  },
  (builder: Builder, posX: number, thickness: number, height: number) => builder.box(
    'wood', posX, -1, lean(builder, thickness * 0.3), 15, Math.min(24, height), 10,
    { rz: lean(builder, 0.16), ry: lean(builder, 0.5), tint: pick(builder, TIMBER) }
  ),
  (builder: Builder, posX: number, thickness: number) => builder.box(
    'canvas', posX, -1, lean(builder, thickness * 0.4), 22, 13, 6,
    { rx: 0.35, ry: lean(builder, 0.4), tint: pick(builder, [swatch.stone810, swatch.steel678, swatch.brick587]) }
  ), // a mattress
];

/** A heap of it, `L` to both sides along X, on bricks and earth, tied with rope and wire. */
export function junk(builder: Builder, length: number, thickness: number, height: number) {
  for (let posX = -length + 5; posX < length; posX += range(builder, 7, 11)) builder.add(
    'rubble', pick(builder, builder.chips), posX, 2, lean(builder, thickness), range(builder, 13, 22),
    range(builder, 8, 15), range(builder, 11, 18),
    { ry: range(builder, 0, 6), tint: pick(builder, [swatch.umber569, swatch.umber589, swatch.umber655]) }
  );
  for (let posX = -length + 8; posX < length - 4; posX += range(builder, 10, 15)) pick(builder, THINGS)(builder, posX, thickness, height);
  for (const posY of [0.4, 0.72]) builder.beam('metalDark', -length, height * posY, thickness * 0.9, length, height * (posY + lean(builder, 0.1)), thickness * 0.9, 0.6, { cast: false });
}

/** A house they are taking apart: walls stripped to the studs on one side, half its roof only rafters, no door or window left in it, a ladder against it. */
export function tornHouse(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const wall = height * 0.56, tint = pick(builder, [swatch.sand851, swatch.umber740, swatch.moss788, swatch.sand794]), width = halfWidth - 3, depth = halfDepth - 3;
  builder.box('concrete', 0, -6, 0, width * 2 + 2, 9, depth * 2 + 2, { tint: swatch.stone726 });
  builder.box('charred', 0, 2.4, 0, width * 2 - 4, 1, depth * 2 - 4, { cast: false });
  for (const [posX, posZ, alongX, whole] of [[0, -depth, true, 0.9], [-width, 0, false, 0.8], [0, depth, true, 0.36], [width, 0, false, 0.14]] as const) {
    const half = alongX ? width : depth, count = Math.max(3, Math.round(half / 8));
    for (let index = 0; index < count; index++) {
      const along = -half + ((index + 0.5) * 2 * half) / count, at = alongX ? [posX + along, posZ] : [posX, posZ + along], long = (2 * half) / count;
      builder.box('timber', at[0], 3, at[1], 2.4, wall - 3, 2.4, { tint: swatch.umber612 }); // the studs
      const gap = index % 3 === 1; // where a window or a door was
      if (!chance(builder, whole)) continue;
      const put = (posY: number, inputHeight: number) => builder.box('siding', at[0], posY, at[1], alongX ? long + 0.3 : 3, inputHeight, alongX ? 3 : long + 0.3, { tint });
      if (gap) { put(3, 11); put(wall - 8, 8); } else put(3, wall - 3 - (chance(builder, 0.2) ? 10 : 0));
    }
    if (alongX) builder.box('timber', posX, wall - 1, posZ, width * 2, 3, 3.4, { tint: swatch.umber543 });
    else builder.box('timber', posX, wall - 1, posZ, 3.4, 3, depth * 2, { tint: swatch.umber543 });
  }
  const rise = height - wall, count = 9;
  for (let index = 0; index <= count; index++) {
    const posX = -width + (index * 2 * width) / count;
    for (const side of SIDES) if (index < 6 || side < 0 || chance(builder, 0.5)) builder.beam('timber', posX, wall, side * (depth + 4), posX, height, 0, 2.6, { tint: swatch.umber592 });
  }
  builder.beam('timber', -width, height, 0, width * 0.7, height, 0, 3, { tint: swatch.umber543 });
  const pitch = Math.atan2(rise, depth + 4), slope = Math.hypot(rise, depth + 4);
  builder.box('shingle', -width * 0.45, wall + rise / 2 + 1, -(depth + 4) / 2, width * 1.15, 2, slope, { rx: -pitch, tint: swatch.clay425 });
  builder.box('shingle', -width * 0.72, wall + rise / 2 + 1, (depth + 4) / 2, width * 0.56, 2, slope, { rx: pitch, tint: swatch.clay425 });
  for (const side of [-1.6, 1.6]) builder.beam('wood', width * 0.2 + side * 3, 0, depth + 22, width * 0.2 + side * 3, wall + 10, depth + 3, 1.4, { tint: swatch.sand702 });
  for (let column = 1; column < 7; column++) builder.beam(
    'wood', width * 0.2 - 4.8, (column * (wall + 10)) / 7, depth + 22 - (column * 19) / 7, width * 0.2 + 4.8,
    (column * (wall + 10)) / 7, depth + 22 - (column * 19) / 7, 1, { tint: swatch.sand702, cast: false }
  );
  builder.lamp(width * 0.6, wall - 4, 0, 5, { color: WARM, intensity: 0.9, distance: 1.1 });
  for (let index = 0; index < 6; index++) builder.add(
    'rubble', pick(builder, builder.chips), range(builder, -0.7, 0.9) * width, 4,
    range(builder, -0.7, 0.8) * depth, 14, 8, 12, { ry: range(builder, 0, 6), tint: swatch.umber643 }
  );
}

/** What waits to be carried to the line: boards and beams in a stack, a door on top, a barrow. */
function boards(builder: Builder) {
  for (let posY = 0; posY < 4; posY++) for (let index = 0; index < 4; index++) builder.box(
    'timber', lean(builder, 3), 1 + posY * 2.6, -9 + index * 6, 46, 2.2, 5,
    { ry: lean(builder, 0.06), tint: pick(builder, TIMBER), cast: posY > 1 }
  );
  builder.box('wood', 4, 11.6, 0, 26, 1.6, 13, { ry: 0.3, tint: pick(builder, DOORS) });
  builder.box('metal', -34, 5, 10, 15, 7, 11, { rz: 0.2, tint: swatch.sage536 });
  builder.add('rubber', builder.U.cyl8, -44, 3.6, 10, 7, 2.6, 7, { rx: HALF_PI });
}

const CLOTH = [swatch.denim513, swatch.umber513, swatch.sage502, swatch.sand722, swatch.sea443, swatch.flame506, swatch.amber705], GEAR = [swatch.umber550, swatch.denim533, swatch.flame528, swatch.sage546, swatch.amber665, swatch.smoke390, swatch.lilac595, swatch.stone733];

/** What somebody sleeps under: a tarpaulin over a line or on poles, a hiking tent, blankets on cardboard; bags around it. Open toward +X. */
function shelter(builder: Builder) {
  const tint = pick(builder, CLOTH), kind = builder.rand();
  if (kind < 0.45) { // a tarpaulin, low at the back
    const width = range(builder, 15, 21), height = range(builder, 20, 25);
    builder.box('canvas', 0, height * 0.62, 0, 30, 0.7, width * 2, { rz: 0.42, tint });
    for (const side of SIDES) {
      builder.beam('wood', 12, 0, side * (width - 1), 13, height, side * (width - 1), 1.2, { tint: swatch.umber601 });
      builder.beam('metalDark', 13, height, side * (width - 1), 25, 0, side * (width + 5), 0.35, { cast: false });
    }
    if (chance(builder, 0.4)) builder.box('canvas', -2, 0, width * (chance(builder, 0.5) ? 1 : -1), 26, height * 0.5, 0.6, { tint: pick(builder, CLOTH) });
  } else if (kind < 0.8) { // a ridge tent
    const length = range(builder, 17, 22), height = range(builder, 15, 19);
    for (const side of SIDES) builder.box('canvas', 0, height * 0.5 - 0.5, side * 6.6, length * 2, 0.7, Math.hypot(height, 13), { rx: side * Math.atan2(height, 13), tint });
    builder.beam('metalLight', -length, height, 0, length, height, 0, 0.8);
    builder.add('canvas', builder.U.box, -length, height * 0.3, 0, 0.6, height * 0.55, 11, { tint });
    if (chance(builder, 0.5)) builder.lamp(length - 6, height - 5, 0, 2, { color: WARM, intensity: 0.5, distance: 0.6, light: false });
  } else { // cardboard and blankets
    for (const posZ of [-7, 6]) builder.box('canvas', 0, 0, posZ, 24, 1.6, 10, { ry: range(builder, -0.15, 0.15), tint: pick(builder, CLOTH), cast: false });
  }
  builder.box('canvas', range(builder, -4, 4), 0.2, range(builder, -5, 5), 22, 1.8, 9, { ry: range(builder, -0.2, 0.2), tint: pick(builder, CLOTH), cast: false });
  for (let index = 0; index < 3; index++) builder.box(
    'canvas', range(builder, -14, 16), 0, range(builder, -16, 16), range(builder, 5, 8), range(builder, 4, 7),
    range(builder, 3, 5), { ry: range(builder, 0, 3), tint: pick(builder, GEAR), cast: false }
  );
}

/** A fire in an oil drum or between stones, a pot on it, crates to sit on, a line of washing now and then. */
function campfire(builder: Builder) {
  if (chance(builder, 0.45)) {
    builder.cyl('rust', 0, 0, 0, 5, 13);
    builder.add('fireGlow', builder.U.cyl8, 0, 13.4, 0, 8, 1.6, 8, { cast: false });
    builder.halo(0, 20, 0, 60, swatch.orange752, 0.7);
  } else {
    for (let index = 0; index < 7; index++) builder.add('stone', builder.U.ball6, Math.cos(index * 0.9) * 8, 1, Math.sin(index * 0.9) * 8, 4.4, 3.4, 4.4);
    for (const angle of [0.2, 1.3, 2.4]) builder.box('charred', 0, 1, 0, 12, 2, 2.4, { ry: angle });
    builder.add('fireGlow', builder.U.cone, 0, 5, 0, 6, 9, 6, { cast: false });
    for (const angle of [0, 2.1, 4.2]) builder.beam('metalDark', Math.cos(angle) * 9, 0, Math.sin(angle) * 9, 0, 21, 0, 0.8);
    builder.add('metalDark', builder.U.cyl8, 0, 12, 0, 8, 6, 8);
    builder.halo(0, 9, 0, 56, swatch.orange752, 0.7);
  }
  builder.light(0, 18, 0, swatch.orange780, 1.5, 1.4);
  for (let index = 0; index < 5; index++) {
    const angle = range(builder, 0, 6.3);
    builder.box('wood', Math.cos(angle) * 24, 0, Math.sin(angle) * 24, 8, 6, 8, { ry: angle, tint: pick(builder, TIMBER), cast: false });
  }
}

/** The aid post: a white tent with the cross on it, stretchers and boxes before it. */
function aid(builder: Builder) {
  builder.box('canvas', 0, 0, 0, 62, 24, 46, { tint: swatch.stone919 });
  builder.add('canvas', builder.U.gable, 0, 31, 0, 66, 15, 50, { tint: swatch.stone948 });
  builder.box('warmGlow', 31.4, 1, 0, 0.8, 20, 17, { glow: 0.9, cast: false });
  for (const side of SIDES) for (const [width, height] of [[14, 4.4], [4.4, 14]]) builder.box('medical', 0, 14 - height / 2, side * 23.6, width, height, 0.8, { cast: false });
  for (const [width, height] of [[11, 3.4], [3.4, 11]]) builder.box('medical', 31.8, 32 - height / 2, 0, 0.8, height, width, { cast: false });
  for (const posZ of [-20, 18, 34]) {
    builder.box('canvas', 48, 6, posZ, 26, 1.6, 9, { tint: swatch.moss864 });
    for (const posX of [38, 58]) builder.box('metalLight', posX, 0, posZ, 1.4, 6, 9, { cast: false });
  }
  for (let index = 0; index < 5; index++) builder.box('paint', 40 + index * 3, 0, -34 + index * 2, 9, 7, 8, { ry: range(builder, 0, 1), tint: swatch.stone921, cast: false });
  builder.lamp(36, 24, 14, 4, { color: COLD, intensity: 1.1, distance: 1.2 });
}

/** A table where names are taken down, a board with lists, a lamp, tape to stand along. */
function desk(builder: Builder) {
  builder.box('wood', 0, 9, 0, 13, 1.4, 44, { tint: swatch.umber601 });
  for (const posZ of [-20, 20]) builder.box('metalDark', 0, 0, posZ, 10, 9, 1.4);
  for (const posZ of [-12, 2, 14]) builder.box('paint', range(builder, -2, 2), 10.4, posZ, 7, 1, 5, { tint: swatch.stone947, ry: range(builder, -0.4, 0.4), cast: false });
  builder.box('wood', -14, 6, 0, 2, 26, 46, { tint: swatch.umber514 });
  for (let index = 0; index < 9; index++) builder.box(
    'paint', -12.6, 10 + (index % 3) * 7, -18 + Math.floor(index / 3) * 15 + range(builder, -2, 2), 0.6, 6, 10,
    { tint: swatch.stone918, rx: range(builder, -0.08, 0.08), cast: false }
  );
  builder.lamp(-10, 36, 0, 4, { color: WARM, intensity: 1.2, distance: 1.2 });
  for (const posZ of [-26, 26]) for (let posX = 14; posX < 110; posX += 24) {
    builder.beam('metalLight', posX, 0, posZ, posX, 13, posZ, 1);
    builder.box('hazard', posX + 12, 11, posZ, 24, 1.6, 0.5, { cast: false });
  }
}

/** A tank of water on a trailer, taps along it, canisters in line. */
function cistern(builder: Builder) {
  builder.add('metal', builder.U.cyl, 0, 17, 0, 19, 46, 19, { rz: HALF_PI, tint: swatch.steel715 });
  builder.box('metalDark', 0, 5, 0, 52, 4, 15);
  for (const posX of [-15, 15]) for (const posZ of SIDES) builder.add('rubber', builder.U.cyl8, posX, 4, posZ * 9, 9, 3.6, 9, { rx: HALF_PI });
  builder.box('paint', 0, 15, 9.8, 26, 7, 0.6, { tint: swatch.blue506, cast: false });
  for (let index = 0; index < 9; index++) builder.box(
    'paint', -24 + index * 6.4, 0, 20 + range(builder, -2, 5), 4, 7, 5,
    { tint: pick(builder, [swatch.blue506, swatch.stone870, swatch.flame481]), ry: range(builder, 0, 1), cast: false }
  );
}

const suitcase = (builder: Builder, posX: number, posZ: number, angle: number, posY = 0) => {
  const width = range(builder, 7, 11), height = range(builder, 6, 8), tint = pick(builder, GEAR);
  builder.box('canvas', posX, posY, posZ, width, height, 3.4, { ry: angle, tint });
  builder.box('metalDark', posX, posY + height, posZ, 3, 1, 0.8, { ry: angle, cast: false });
};
/** What people could not take along, one thing or a few of them. */
const LEFT = [
  (builder: Builder) => suitcase(builder, 0, 0, 0),
  (builder: Builder) => { suitcase(builder, -4, 0, 0.3); suitcase(builder, 5, 3, -0.5); if (chance(builder, 0.5)) suitcase(builder, 1, -5, 1.2); },
  (builder: Builder) => { // one that burst open, its clothes around it
    builder.box('canvas', 0, 0, 0, 12, 1.6, 9, { tint: pick(builder, GEAR), cast: false });
    builder.box('canvas', -6, 3, 0, 1.4, 8, 9, { rz: 0.4, tint: pick(builder, GEAR) });
    for (let index = 0; index < 6; index++) builder.box(
      'canvas', range(builder, -5, 20), 0.2, range(builder, -12, 12), range(builder, 4, 8), 0.8,
      range(builder, 3, 6),
      { ry: range(builder, 0, 3), tint: pick(builder, [...CLOTH, swatch.stone894, swatch.pink636]), cast: false }
    );
  },
  (builder: Builder) => { // a rucksack
    builder.box('canvas', 0, 0, 0, 6, 9, 5, { rz: 0.2, tint: pick(builder, CLOTH) });
    builder.add('canvas', builder.U.cyl8, 0, 10, 0, 3.4, 7, 3.4, { rx: HALF_PI, tint: pick(builder, CLOTH) });
  },
  (builder: Builder) => { for (let index = 0; index < 4; index++) builder.box(
    'wood', range(builder, -7, 7), index > 2 ? 6 : 0, range(builder, -6, 6), range(builder, 7, 10), 6,
    range(builder, 6, 9), { ry: range(builder, 0, 2), tint: swatch.umber658, cast: index < 2 }
  ); },
  (builder: Builder) => { // a pram, its hood up
    for (const posX of [-4, 4]) for (const posZ of SIDES) builder.add('rubber', builder.U.cyl8, posX, 2.4, posZ * 3.4, 4.8, 0.9, 4.8, { rx: HALF_PI });
    builder.box('canvas', 0, 5, 0, 11, 5, 6.4, { tint: swatch.iris354 });
    builder.add('canvas', builder.U.dome, -3, 9, 0, 7, 6, 6.8, { tint: swatch.iris354 });
    builder.beam('metalLight', 5, 9, 0, 10, 13, 0, 0.8);
  },
  (builder: Builder) => { // a bicycle on its side or against nothing
    const down = chance(builder, 0.6) ? HALF_PI * 0.94 : 0.1;
    builder.add('metalDark', builder.U.torus, -6, down > 1 ? 1 : 4.6, 0, 9, 9, 5, { rx: down });
    builder.add('metalDark', builder.U.torus, 7, down > 1 ? 1 : 4.6, 0, 9, 9, 5, { rx: down });
    const posY = down > 1 ? 1.4 : 7, posZ = down > 1 ? 5 : 0, tint = pick(builder, [swatch.flame538, swatch.mist538, swatch.gold749]);
    builder.beam('paint', -6, down > 1 ? 1 : 4.6, 0, 0, posY + 1, posZ, 0.9, { tint });
    builder.beam('paint', 0, posY + 1, posZ, 7, down > 1 ? 1 : 4.6, 0, 0.9, { tint });
    builder.beam('paint', 0, posY + 1, posZ, 5, posY + 2, posZ + 1, 0.9, { tint });
  },
  (builder: Builder) => { // a bear and a ball
    builder.add('canvas', builder.U.ball6, 0, 2.2, 0, 3.6, 4.2, 3.4, { tint: swatch.orange564, cast: false });
    builder.add('canvas', builder.U.ball6, 0, 5, 0.2, 2.8, 2.8, 2.8, { tint: swatch.orange564, cast: false });
    for (const side of SIDES) builder.add('canvas', builder.U.ball6, 1.6, 1, side * 1.6, 3, 1.4, 1.4, { tint: swatch.orange512, cast: false });
    builder.add('paint', builder.U.ball6, 9, 1.8, 4, 3.6, 3.6, 3.6, { tint: swatch.red578, cast: false });
  },
  (builder: Builder) => { builder.box('metalLight', 0, 3, 0, 15, 1.2, 8); builder.beam('metalLight', 7, 3, 0, 11, 15, 0, 1); suitcase(builder, -2, 0, HALF_PI, 4.2); suitcase(builder, 3, 0, HALF_PI, 4.2); }, // a trolley
];
const leftbehind = (builder: Builder) => pick(builder, LEFT)(builder);

/** What stands open and burns on a car nobody came back to. */
function leftcar(builder: Builder, { style }: DecorShape) {
  const side = chance(builder, 0.5) ? 1 : -1;
  if (chance(builder, 0.7)) builder.box('metalDark', 6, 5, side * 14, 11, 8, 1, { ry: side * 0.9, tint: swatch.slate543, cast: false });
  if (chance(builder, 0.35)) { builder.box('metalDark', -20, 14, 0, 10, 1, 16, { rz: 0.9, tint: swatch.slate487, cast: false }); suitcase(builder, -29, 4, 0.6); }
  if (style !== 'lit') return;
  for (const posZ of SIDES) {
    builder.halo(22, 7, posZ * 7, 20, swatch.sand947, 0.55);
    builder.coneTo(22, 7, posZ * 7, 150, 0, posZ * 16, 26);
    builder.halo(-22, 8, posZ * 7, 9, swatch.red646, 0.5);
  }
}

export const NEWFIELD_DECOR = { shed, platform, buffer, boards, shelter, campfire, aid, desk, cistern, leftbehind, leftcar };

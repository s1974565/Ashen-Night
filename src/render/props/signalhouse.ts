import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// The house that the distress signal comes from (SIGNAL, sim/worldgen/setpieces.ts): one side of it has fallen out, and within lies what a family left behind when it had to go. On a suitcase near
// the open side sits who has been calling (echo.ts). Front (the open side) +X.
import { SIGNAL } from '../../config/index.ts';
import { gableRoof } from './parts.ts';

const SIDES = [-1, 1], WALL = swatch.sand838, PAPER = swatch.sand907, WOOD = swatch.umber603;

function suitcase(builder: Builder, posX: number, posY: number, posZ: number, ry: number, size: readonly number[], tint: number) {
  const [length, height, depth] = size;
  builder.sub(posX, posY, posZ, ry, () => {
    builder.box('canvas', 0, 0, 0, depth, height, length, { tint });
    for (const side of SIDES) builder.box('wood', 0, 0, side * length * 0.3, depth + 0.5, height + 0.4, 1.2, { tint: swatch.umber438, cast: false });
    builder.box('steel', depth / 2 + 0.3, height * 0.55, 0, 0.5, 1.2, 1.8, { cast: false });
    builder.beam('rubber', depth / 2 + 0.6, height * 0.8, -2, depth / 2 + 0.6, height * 0.8, 2, 0.7, { cast: false });
  });
}

/** What was left in a hurry: a cot, a shelf half cleared, a chair, luggage that was not taken along, a child's shoes, a bear and a ball. */
function leftBehind(builder: Builder, halfWidth: number, halfDepth: number) {
  builder.sub(-halfWidth + 17, 3, halfDepth - 20, 0, () => { // the cot
    builder.box('wood', 0, 5, 0, 22, 3, 30, { tint: WOOD });
    for (const localSide of SIDES) builder.box('wood', 0, 0, localSide * 15, 23, localSide > 0 ? 18 : 12, 1.6, { tint: WOOD });
    builder.box('plaster', 0, 8, 0, 20, 3, 28, { tint: swatch.stone820 });
    builder.box('canvas', 3, 10.6, -4, 17, 1.4, 20, { tint: swatch.rose524, ry: 0.14, cast: false });
    builder.add('plaster', builder.U.ball6, -1, 12, 10, 13, 4, 8, { tint: PAPER, cast: false });
  });
  builder.sub(-halfWidth + 7, 3, -halfDepth + 24, 0, () => { // the shelf
    for (const localSide of SIDES) builder.box('wood', 0, 0, localSide * 14, 9, 38, 1.4, { tint: WOOD });
    for (const posY of [1, 13, 25, 37]) builder.box('wood', 0, posY, 0, 9, 1.3, 28, { tint: WOOD, cast: false });
    [
      [14.3, -11, swatch.red430], [14.3, -9, swatch.mist449], [14.3, -6.8, swatch.sand581], [26.3, 5, swatch.sage490],
      [26.3, 7.2, swatch.orange534], [2.3, 9, swatch.lilac438]
    ].forEach(([posY, posZ, tint]) => builder.box('paint', 0.5, posY, posZ, 6, 8.5, 1.7, { tint, cast: false }));
    builder.cyl('ceramic', 1, 26.3, -7, 2, 5, { cast: false });
  });
  builder.sub(-4, 3, -halfDepth + 15, 0.6, () => { // a chair on its back
    builder.box('wood', 0, 1, 0, 13, 1.4, 11, { tint: WOOD });
    builder.box('wood', 6, 1, 0, 1.4, 13, 11, { tint: WOOD });
    for (const localSide of SIDES) builder.beam('wood', 5, 13, localSide * 4.6, 17, 11, localSide * 4.6, 1.2, { tint: WOOD });
  });
  const { out, side, up } = SIGNAL.echo;
  suitcase(builder, out - 1, 3, side - 1, 0.15, [21, 6.6, 13], swatch.umber477);
  suitcase(builder, out, 9.6, side, -0.2, [16, up - 9.6, 11], swatch.mist486);
  suitcase(builder, out - 17, 3, side + 24, 0.9, [24, 15, 8], swatch.sage503);
  builder.sub(out + 2, 3, side + 15, 0.5, () => { // shoes, side by side
    for (const localSide of SIDES) {
      builder.box('paint', 0, 0, localSide * 1.3, 4.2, 0.8, 1.7, { tint: swatch.red404, cast: false });
      builder.box('paint', -1.1, 0.7, localSide * 1.3, 2, 1.7, 1.6, { tint: swatch.red505, cast: false });
      builder.add('paint', builder.U.ball6, 1.1, 1, localSide * 1.3, 2.2, 1.6, 1.7, { tint: swatch.red505, cast: false });
    }
  });
  builder.sub(out - 1, 3, side - 15, 0.5, () => { // the bear, fallen against the luggage
    const fur = { tint: swatch.umber579 };
    builder.add('canvas', builder.U.ball, 0, 3, 0, 5, 6, 5, fur);
    builder.add('canvas', builder.U.ball, 0.3, 7.4, 0, 4.2, 4, 4.2, fur);
    for (const localSide of SIDES) {
      builder.add('canvas', builder.U.ball6, 0, 9.2, localSide * 1.7, 1.5, 1.6, 1.5, fur);
      builder.add('canvas', builder.U.ball6, 2.9, 1.2, localSide * 1.8, 4.6, 2, 2, fur);
      builder.add('canvas', builder.U.ball6, 1.4, 4, localSide * 2.8, 3.4, 1.7, 1.7, fur);
      builder.add('rubber', builder.U.ball6, 2.2, 8, localSide * 0.9, 0.6, 0.6, 0.6, { cast: false });
    }
  });
  builder.add('paint', builder.U.ball, out - 12, 6, 24, 6, 6, 6, { tint: swatch.mist559 });
  for (const [posX, posZ, ry] of [[12, 14, 0.4], [20, 3, 1.2], [4, -6, 2.2], [24, 27, 2.8], [-10, 8, 0.9]]) builder.box('plaster', posX, 3.1, posZ, 5.6, 0.12, 4, { tint: PAPER, ry, cast: false });
}

/** W, D: half its depth and width, H: height. */
export function openHouse(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const wall = 54, progress = 3, tint = { tint: WALL };
  builder.box('concrete', 0, -8, 0, halfWidth * 2 + 2, 10, halfDepth * 2 + 2, { tint: swatch.stone726 });
  builder.box('wood', 0, 1.8, 0, halfWidth * 2 - 1, 1.2, halfDepth * 2 - 1, { tint: swatch.umber515 });
  for (const side of SIDES) { // each side wall with a window that has no glass any more
    const posZ = side * (halfDepth - progress / 2);
    for (const [posX, length] of [[-halfWidth + 15, 30], [halfWidth - 27, 54]]) builder.box('siding', posX, 2, posZ, length, wall, progress, tint);
    builder.box('siding', -halfWidth + 36, 2, posZ, 12, 14, progress, tint);
    builder.box('siding', -halfWidth + 36, 34, posZ, 12, wall - 32, progress, tint);
    builder.box('timber', -halfWidth + 36, 15.6, posZ, 14, 1.6, progress + 2, { cast: false });
    builder.box('timber', halfWidth - 3, 2, posZ, 5, wall, 6);
  }
  builder.box('siding', -halfWidth + progress / 2, 2, 0, progress, wall, halfDepth * 2, tint); // the back, a picture on it that hangs askew
  builder.box('timber', -halfWidth + progress + 0.4, 30, 8, 0.8, 12, 15, { rx: 0.12, cast: false });
  builder.box('plaster', -halfWidth + progress + 0.9, 31.4, 8, 0.4, 9, 12, { rx: 0.12, tint: swatch.sand737, cast: false });
  // the front has fallen out: what is left of it at both ends, a beam across, boards that hang from it and lie before it
  for (const side of SIDES) builder.box('siding', halfWidth - progress / 2, 2, side * (halfDepth - 6), progress, wall - (side > 0 ? 0 : 16), 9, tint);
  builder.box('timber', halfWidth - 3, wall - 1, 0, 6, 5, halfDepth * 2);
  for (const [posZ, length, radius] of [[-27, 17, 0.12], [-20, 11, -0.2], [23, 21, 0.1], [29, 13, -0.06]]) builder.box(
    'plank', halfWidth - 1, wall - 1 - length, posZ, 1.6, length, 6, { rx: radius, tint: WALL }
  );
  for (const [posX, posZ, ry, length] of [
    [halfWidth + 10, 26, 0.5, 34], [halfWidth + 19, 33, -0.3, 26], [halfWidth + 9, -33, 1.1, 30],
    [halfWidth + 22, -28, 0.2, 22]
  ]) builder.box('plank', posX, -0.6, posZ, length, 1.8, 7, { ry, rz: 0.05, tint: WALL });
  builder.box('wood', halfWidth + 5, -4, 0, 9, 5, 40, { tint: swatch.umber534 });
  leftBehind(builder, halfWidth, halfDepth);
  gableRoof(builder, 'shingle', halfWidth, halfDepth, wall + 3, height - wall - 3, { tint: swatch.clay481, alongZ: true, fasciaTint: swatch.sand723 });
  for (const side of SIDES) builder.beam('timber', halfWidth - 8, wall + 2, side * 20, -halfWidth + 6, wall + 2, side * 20, 4);
}

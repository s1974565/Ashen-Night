import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
// The stand under a gun that has to fire over a barricade (sim/worldgen/gunstand.ts): four steel legs in a block of concrete, braced crosswise, a deck of grating, a rail around its back and a ladder up to it.
// Along X, its front toward -Z.
import { chance, pick, range } from './parts.ts';

const SIDES = [-1, 1], STEEL = [swatch.steel625, swatch.steel572, swatch.umber551];

export function gunstand(builder: Builder, length: number, thickness: number, height: number) {
  const tint = pick(builder, STEEL), low = 7, deck = height - 3, foot = length - 2.5, top = length - 4.5, at = (offset: number) => foot + (top - foot) * offset, posY = (offset: number) => low + (deck - low) * offset;
  builder.box('concrete', 0, -6, 0, length * 2 + 3, low + 6, thickness * 2 + 3, { tint: swatch.stone758 });
  builder.box('hazard', 0, low - 4, -thickness - 1.7, length * 2 + 3, 3.4, 0.5, { cast: false });
  for (const posX of SIDES) for (const posZ of SIDES) {
    builder.box('metalDark', posX * foot, low, posZ * foot, 6.5, 1.4, 6.5, { cast: false });
    builder.beam('metal', posX * foot, low, posZ * foot, posX * top, deck, posZ * top, 3.6, { tint });
  }
  const mid = at(0.5), spans = [[0, 0.5], [0.5, 1]];
  for (const side of SIDES) {
    builder.beam('metal', -mid, posY(0.5), side * mid, mid, posY(0.5), side * mid, 2.2, { tint });
    builder.beam('metal', side * mid, posY(0.5), -mid, side * mid, posY(0.5), mid, 2.2, { tint });
    for (const [k0, k1] of spans) for (const depth of SIDES) {
      builder.beam('metalLight', -depth * at(k0), posY(k0), side * at(k0), depth * at(k1), posY(k1), side * at(k1), 1.3, { cast: false });
      builder.beam('metalLight', side * at(k0), posY(k0), -depth * at(k0), side * at(k1), posY(k1), depth * at(k1), 1.3, { cast: false });
    }
  }
  builder.box('metal', 0, deck, 0, length * 2, 3, thickness * 2, { tint: swatch.steel591 });
  builder.box('hazard', 0, deck + 0.2, -thickness - 0.3, length * 2, 2.6, 0.6, { cast: false });
  for (const posX of SIDES) { // the rail leaves the front and the ladder free
    for (const posZ of [-0.2, 0.96]) builder.beam('metalLight', posX * (length - 1), height, posZ * thickness, posX * (length - 1), height + 10, posZ * thickness, 0.9, { cast: false });
    for (const localHeight of [5.5, 10]) {
      builder.beam('metalLight', posX * (length - 1), height + localHeight, -0.2 * thickness, posX * (length - 1), height + localHeight, 0.96 * thickness, 0.8, { cast: false });
      builder.beam('metalLight', posX * (length - 1), height + localHeight, 0.96 * thickness, posX * 5, height + localHeight, 0.96 * thickness, 0.8, { cast: false });
    }
    builder.beam('metalLight', posX * 4.4, 0, thickness + 9, posX * 4.4, height + 8, thickness, 1);
  }
  for (let localHeight = 5; localHeight < height; localHeight += 6) builder.beam(
    'metalLight', -4.4, localHeight, thickness + 9 * (1 - localHeight / (height + 8)), 4.4, localHeight,
    thickness + 9 * (1 - localHeight / (height + 8)), 0.8, { cast: false }
  );
  if (chance(builder, 0.6)) for (let index = 0; index < 3; index++) builder.box('sandbag', (index - 1) * 12.4, height, -thickness + 3.5, 12, 5, 7, { ry: range(builder, -0.08, 0.08) });
}

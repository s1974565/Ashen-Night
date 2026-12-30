import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
// The stand under a gun behind the hole that was patched in one day (sim/worldgen/gunstand.ts, style 'scrapstand'): as high as the steel one (gunstand.ts), but thrown together out of whatever lay about. Four legs of
// which none is like the next, crooked, spliced or propped up on something, a few braces where somebody thought of them, chains and rope, sheet iron and boards nailed on, a deck of planks.
// Along X, its front toward -Z.
import { HALF_PI, chance, pick, range } from './parts.ts';

const SIDES = [-1, 1], TIMBER = [swatch.umber736, swatch.umber612, swatch.sand829, swatch.umber555], RUSTY = [swatch.orange631, swatch.umber553, swatch.orange685, swatch.umber685], SHEETS = [swatch.flame615, swatch.jade682, swatch.gold797, swatch.denim656, swatch.sand777], ROPE = swatch.sand841;
const lean = (builder: Builder, by: number) => range(builder, -by, by);

/** What a leg stands on, at (x, z): [how high that is, what it looks like]. */
const FEET = [
  (builder: Builder, posX: number, posZ: number) => { for (let index = 0; index < 3; index++) for (const side of SIDES) builder.box(
    'sandbag', posX + side * 5.5 + lean(builder, 1), index * 4.4, posZ + lean(builder, 2), 12, 4.8, 13,
    { ry: lean(builder, 0.25) }
  ); return 12; },
  (builder: Builder, posX: number, posZ: number) => { for (let index = 0; index < 3; index++) builder.box(
    'timber', posX + lean(builder, 1.5), index * 4, posZ + lean(builder, 1.5), index % 2 ? 8 : 19, 4,
    index % 2 ? 19 : 8, { ry: lean(builder, 0.15), tint: pick(builder, TIMBER) }
  ); return 11.5; },
  (builder: Builder, posX: number, posZ: number) => { builder.add(
    'rubble', pick(builder, builder.chips), posX, 4, posZ, 24, 14, 22,
    { ry: range(builder, 0, 6), tint: swatch.stone688 }
  ); return 8; },
  (builder: Builder, posX: number, posZ: number) => { builder.add('rust', builder.U.cyl8, posX, 9, posZ, 15, 20, 15, { tint: pick(builder, SHEETS) }); return 19; }, // a drum
  (builder: Builder, posX: number, posZ: number) => { builder.box('metalDark', posX, -1, posZ, 15, 2.4, 15, { ry: lean(builder, 0.6) }); return 1; },
];

/** A leg from its foot up under the deck: one piece, or two that somebody has lashed together where they meet. */
function leg(builder: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const beam = chance(builder, 0.5), surf = beam ? 'timber' : 'rust', progress = beam ? range(builder, 5, 6.6) : range(builder, 3.6, 5), tint = pick(builder, beam ? TIMBER : RUSTY);
  if (chance(builder, 0.3)) return void builder.beam(surf, x0, y0, z0, x1, y1, z1, progress, { tint });
  const offset = range(builder, 0.4, 0.62), posX = x0 + (x1 - x0) * offset + lean(builder, 4.6), posY = y0 + (y1 - y0) * offset, posZ = z0 + (z1 - z0) * offset + lean(builder, 4.6), over = 7;
  builder.beam(surf, x0, y0, z0, posX, posY + over, posZ, progress, { tint });
  builder.beam(beam ? 'rust' : 'timber', posX + progress * 0.7, posY - over, posZ, x1, y1, z1, progress * 0.85, { tint: pick(builder, beam ? RUSTY : TIMBER) });
  for (const depth of [-0.6, 0.6]) builder.box('canvas', posX + progress * 0.3, posY + depth * over - 1.2, posZ, progress * 2.3, 2.6, progress * 1.7, { tint: ROPE, cast: false });
}

/** A line that hangs a little between two points: rope, or a chain of links. */
function slack(builder: Builder, [ax, ay, az]: readonly number[], [bx, by, bz]: readonly number[], chain: boolean) {
  const count = 5, at = (offset: number): [number, number, number] => [ax + (bx - ax) * offset, ay + (by - ay) * offset - 5 * 4 * offset * (1 - offset), az + (bz - az) * offset];
  for (let index = 0; index < count; index++) builder.beam(
    chain ? 'metalDark' : 'canvas', ...at(index / count), ...at((index + 1) / count), chain ? 1.5 : 1.1,
    { tint: chain ? undefined : ROPE, cast: false }
  );
}

export function scrapstand(builder: Builder, length: number, thickness: number, height: number) {
  const deck = height - 4, legs: ((share: number) => [number, number, number])[] = [];
  for (const posZ of SIDES) for (const posX of SIDES) {
    const fx = posX * (length + 1.5 + lean(builder, 5)), fz = posZ * (thickness + 1.5 + lean(builder, 5)), y0 = pick(builder, FEET)(builder, fx, fz), tx = posX * (length - 5 + lean(builder, 2)), tz = posZ * (thickness - 5 + lean(builder, 2));
    leg(builder, fx, y0 - 1, fz, tx, deck, tz);
    legs.push((offset) => [fx + (tx - fx) * offset, y0 + (deck - y0) * offset, fz + (tz - fz) * offset]);
  }
  for (const [index, step] of [[0, 1], [1, 3], [3, 2], [2, 0]]) { // one side after the other: boards, a pipe or only a chain
    const kind = builder.rand(), low = range(builder, 0.06, 0.3), high = range(builder, 0.65, 0.95);
    if (kind < 0.25) slack(builder, legs[index](high), legs[step](low), chance(builder, 0.5));
    else builder.beam(kind < 0.7 ? 'timber' : 'rust', ...legs[index](low), ...legs[step](high), range(builder, 2.4, 3.8), { tint: pick(builder, kind < 0.7 ? TIMBER : RUSTY) });
    if (chance(builder, 0.6)) builder.beam('timber', ...legs[index](high - 0.1), ...legs[step](high - 0.1 + lean(builder, 0.14)), range(builder, 2.2, 3.4), { tint: pick(builder, TIMBER) });
  }
  for (let index = 0; index < 3; index++) { // sheet iron and a board or two that were nailed on, at an angle
    const [side, across] = pick(
      builder, [[-thickness, true], [-thickness, true], [-length, false], [length, false]]
    ), posY = range(builder, 0.3, 0.72) * height, width = range(builder, 14, 26), localHeight = range(builder, 12, 22), at = lean(builder, 7), sheet = chance(builder, 0.7);
    builder.box(
      sheet ? 'corrugated' : 'wood', across ? at : side * 0.92, posY - localHeight / 2,
      across ? side * 0.92 : at, width, localHeight, 1.2,
      { ry: across ? 0 : HALF_PI, rz: lean(builder, 0.3), tint: pick(builder, sheet ? SHEETS : TIMBER) }
    );
  }
  for (const side of SIDES) builder.box('timber', 0, deck - 3.4, side * (thickness - 6), length * 2 + range(builder, 2, 9), 4, 4.4, { ry: lean(builder, 0.04), tint: pick(builder, TIMBER) });
  for (let posX = -length + 3; posX < length; posX += 6.2) { // planks of all lengths, one of them missing or of iron
    const long = thickness * 2 + range(builder, 1, 13);
    builder.box(chance(builder, 0.16) ? 'corrugated' : 'timber', posX, deck + 0.4, lean(builder, 3), 5.6, 3.4, long, { ry: lean(builder, 0.05), tint: pick(builder, TIMBER), cast: false });
  }
  for (let index = 0, count = 2 + (chance(builder, 0.5) ? 1 : 0); index < count; index++) builder.box(
    'sandbag', (index - (count - 1) / 2) * 12.6 + lean(builder, 1.5), height, -thickness + 2.5, 12.4, 5, 7.4,
    { ry: lean(builder, 0.2) }
  );
  const posX = lean(builder, 5), out = range(builder, 11, 17), tilt = lean(builder, 5); // a ladder of two poles and what was left for rungs
  for (const side of SIDES) builder.beam(
    'timber', posX + tilt + side * 4.6, 0, thickness + out, posX + side * 4, height + range(builder, 3, 10),
    thickness + 1, 1.5, { tint: pick(builder, TIMBER) }
  );
  for (let localHeight = 6; localHeight < height; localHeight += range(builder, 6, 9)) { const offset = localHeight / height; builder.beam(
    'timber', posX + tilt * (1 - offset) - 5.4, localHeight + lean(builder, 1),
    thickness + 1 + out * (1 - offset), posX + tilt * (1 - offset) + 5.4, localHeight + lean(builder, 1),
    thickness + 1 + out * (1 - offset), 1.2, { tint: pick(builder, TIMBER), cast: false }
  ); }
  if (chance(builder, 0.5)) slack(builder, [length - 2, height, thickness - 2], [length + range(builder, 14, 26), 0, thickness + range(builder, 8, 20)], false); // a guy rope
}

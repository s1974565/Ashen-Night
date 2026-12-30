import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
// The power complex on the second night (WORKS, sim/worldgen/works.ts): the wall its people put together in a day out of what lay about, a different stretch of it every few steps: shells of old
// turbines, lengths of pipe, tanks of transformers, rotors, and plate from the repair store over every gap, welded to girders and propped from behind. And what they are still building behind it:
// the finished steel of the inner line, banks of earth, the machines that do it (worksite.ts). A piece of wall is modelled along X, its outer face toward -Z.
import { HALF_PI, chance, pick, range, truss } from './parts.ts';

const SIDES = [-1, 1], TAU = Math.PI * 2;
const PLATE = [swatch.steel671, swatch.steel625, swatch.flame536, swatch.moss646, swatch.stone689, swatch.steel572], SHELL = [swatch.jade627, swatch.steel654, swatch.sand739, swatch.mist582], PIPE = [swatch.stone764, swatch.steel663, swatch.orange592, swatch.jade662];

/** A seam welded in a hurry: a dark, scaly line in a band the heat has coloured; the last ones still glow. */
function seam(builder: Builder, posX: number, y0: number, posZ: number, height: number, options: PieceOptions = {}) {
  builder.box('rust', posX, y0, posZ, 4.2, height, 0.5, { cast: false, ...options });
  builder.box('charred', posX, y0, posZ, 1.3, height, 1.4, { cast: false, ...options });
  if (chance(builder, 0.16)) builder.box(
    'fireGlow', posX, y0 + height * range(builder, 0.1, 0.5), posZ + Math.sign(posZ) * 0.4, 1, height * 0.3, 1.2,
    { glow: 0.7, cast: false, ...options }
  );
}

/** Plates of all sizes set side by side from x0 to x1 so that nothing shows between them, each welded to the next. */
function plates(builder: Builder, x0: number, x1: number, height: number, posZ = 0) {
  for (let posX = x0; posX < x1 - 2;) {
    const width = Math.min(x1 - posX, range(builder, 20, 38)), localHeight = height * range(builder, 0.86, 1.1), off = posZ + range(builder, -1.4, 1.4), tint = pick(builder, PLATE);
    builder.box(chance(builder, 0.28) ? 'corrugated' : 'metal', posX + width / 2, -3, off, width + 3, localHeight + 3, 2, { tint, rz: range(builder, -0.025, 0.025) });
    if (chance(builder, 0.4)) builder.box(
      'metal', posX + width * range(builder, 0.35, 0.65), localHeight * range(builder, 0.1, 0.45), off + 1.6,
      width * range(builder, 0.4, 0.62), localHeight * range(builder, 0.3, 0.45), 1,
      { tint: pick(builder, PLATE), rz: range(builder, -0.1, 0.1), cast: false }
    ); // a patch on it
    if (chance(builder, 0.3)) builder.box('hazard', posX + width / 2, localHeight * 0.8, off + 1.3, width * 0.8, 3, 0.4, { cast: false });
    posX += width;
    if (posX < x1 - 2) for (const side of SIDES) seam(builder, posX, 0, off + side * 1.3, localHeight * 0.92);
  }
}

/** The outer half and the inner half of a steam turbine's casing, bolted back together and lying in the line: ribs, flanges with their bolts, stubs where the steam went in. */
function casings(builder: Builder, length: number, height: number) {
  let posX = -length + 4;
  while (posX < length - 16) {
    const len = Math.min(length - 3 - posX, range(builder, 44, 62)), depth = range(builder, 0.94, 1.08) * height, posY = depth * 0.46, mid = posX + len / 2, tint = pick(builder, SHELL);
    builder.add('metal', builder.U.cyl, mid, posY, 0, depth, len - 4, depth, { rz: HALF_PI, tint });
    builder.box('metal', mid, posY - 1.8, 0, len - 6, 3.6, depth + 9, { tint });
    for (let along = posX + 6; along < posX + len - 5; along += 7) for (const side of SIDES) builder.cyl('metalDark', along, posY + 1.8, side * (depth / 2 + 2.4), 1.1, 2.4, { cast: false });
    for (const along of [posX + 3, posX + len * 0.36, posX + len * 0.68, posX + len - 3]) builder.add('metal', builder.U.cyl, along, posY, 0, depth + 4, 3, depth + 4, { rz: HALF_PI, tint: swatch.pine512 });
    builder.add('charred', builder.U.cyl, mid, posY, 0, depth * 0.72, len - 1, depth * 0.72, { rz: HALF_PI, cast: false });
    const along = posX + len * range(builder, 0.42, 0.6);
    builder.cyl('metal', along, posY + depth * 0.36, depth * 0.2, 5, depth * 0.24, { tint });
    builder.cyl('metalDark', along, posY + depth * 0.58, depth * 0.2, 7, 2);
    for (const side of [-0.3, 0.3]) builder.box('timber', mid + side * len, 0, depth * 0.44, 7, 6, 9, { cast: false }); // chocks
    posX += len;
  }
  plates(builder, -length, length, height * 0.5, -height * 0.46);
}

/** Lengths of the cooling mains, two and one on top, chained to stakes. */
function pipes(builder: Builder, length: number, height: number) {
  const depth = height * 0.56;
  for (const [posY, posZ] of [[depth / 2, depth * 0.52], [depth / 2, -depth * 0.52], [depth * 1.36, 0]]) {
    const cut = range(builder, -0.4, 0.4) * length, tint = pick(builder, PIPE);
    for (const [x0, x1] of [[-length + 1, cut - 1.5], [cut + 1.5, length - 1]]) {
      builder.add('metal', builder.U.cyl, (x0 + x1) / 2, posY, posZ, depth, x1 - x0, depth, { rz: HALF_PI, tint });
      for (const posX of [x0 + 2, x1 - 2]) builder.add('metalDark', builder.U.cyl, posX, posY, posZ, depth + 4, 3, depth + 4, { rz: HALF_PI, tint: swatch.stone622 });
      builder.add('charred', builder.U.cyl, (x0 + x1) / 2, posY, posZ, depth * 0.8, x1 - x0 + 0.8, depth * 0.8, { rz: HALF_PI, cast: false });
    }
  }
  for (const posX of [-0.62, 0, 0.62]) {
    for (const side of SIDES) {
      builder.beam('metalLight', posX * length, -4, side * (depth * 1.12), posX * length, height * 0.92, side * depth * 0.86, 2.4);
      builder.beam('metalDark', posX * length + 3, depth * 1.7, 0, posX * length + 3, depth * 0.6, side * (depth * 1.06), 0.9, { cast: false });
    }
  }
}

/** Emptied tanks of old transformers side by side, their cooling ribs still on, plate over the gaps. */
function housings(builder: Builder, length: number, height: number) {
  plates(builder, -length, length, height * 0.96);
  for (let posX = -length + 5; posX < length - 26;) {
    const width = Math.min(length - 4 - posX, range(builder, 34, 46)), localHeight = height * range(builder, 0.86, 1), tint = pick(builder, [swatch.steel586, swatch.pine627, swatch.steel546]), mid = posX + width / 2;
    builder.box('metal', mid, 0, 0, width - 5, localHeight, 20, { tint });
    builder.box('metalDark', mid, localHeight, 0, width - 2, 2, 23, { tint: swatch.steel607 });
    for (let along = posX + 6; along < posX + width - 5; along += 5.5) for (const side of SIDES) builder.box('metal', along, localHeight * 0.12, side * 13, 1.4, localHeight * 0.7, 6, { tint });
    for (const along of [0.28, 0.5, 0.72]) if (chance(builder, 0.6)) builder.cyl(
      'ceramic', posX + width * along, localHeight + 2, range(builder, -4, 4), 1.8, range(builder, 3, 9),
      { tint: swatch.brick516 }
    );
    posX += width;
  }
}

/** Rotors out of the store, taller than a man, stood up against the plate and welded to it. */
function rotors(builder: Builder, length: number, height: number) {
  plates(builder, -length, length, height);
  for (let posX = -length + 22; posX < length - 14; posX += range(builder, 40, 46)) {
    const radius = range(builder, 0.44, 0.52) * height, posY = radius + 1, posZ = 7;
    builder.add('steel', builder.U.cyl, posX, posY, posZ, radius * 1.3, 3.4, radius * 1.3, { rx: HALF_PI, tint: swatch.gray785 });
    builder.add('metalDark', builder.U.cyl, posX, posY, posZ, radius * 0.62, 8, radius * 0.62, { rx: HALF_PI });
    for (let index = 0; index < 22; index++) {
      const angle = (index / 22) * TAU;
      builder.box(
        'steel', posX + Math.cos(angle) * radius * 0.82, posY + Math.sin(angle) * radius * 0.82 - 0.9, posZ,
        radius * 0.36, 1.8, 3, { rz: angle, rx: 0.5, tint: swatch.steel759, cast: false }
      );
    }
    builder.add('metal', builder.U.torus, posX, posY, posZ, radius * 2.2, radius * 2.2, 5, { tint: swatch.steel655 });
    builder.box('metalDark', posX, 0, posZ + 3, radius * 1.1, 3, 6);
    seam(builder, posX - radius * 0.9, 2, posZ + 1.5, height * 0.3);
    seam(builder, posX + radius * 0.9, 2, posZ + 1.5, height * 0.3);
  }
}

/** A piece of the outer wall: one of the above between two girders, gantry beams propping it, here and there a work light. */
function plant(builder: Builder, length: number, thickness: number, height: number, damage?: number) {
  const make = pick(builder, [casings, pipes, housings, rotors, plateRun, casings, plateRun]);
  make(builder, length, height);
  for (const side of SIDES) {
    builder.box('metal', side * length, -4, 0, 2, height + range(builder, 7, 11), 11, { tint: swatch.umber499 });
    for (const posZ of [-5.6, 5.6]) builder.box('metal', side * length, -4, posZ, 9, height + 8, 1.6, { tint: swatch.umber499 });
  }
  for (const along of make === plateRun ? [-0.6, 0.05, 0.62] : [-0.45, 0.5]) {
    const posX = (along + range(builder, -0.1, 0.1)) * length, out = range(builder, 26, 34);
    truss(builder, 'metal', posX, height * range(builder, 0.78, 0.95), thickness, posX + range(builder, -7, 7), 1, thickness + out, 6, 5, 1.2);
    builder.box('hazard', posX, 0, thickness + out, 14, 3, 8, { ry: range(builder, -0.3, 0.3), cast: false });
  }
  if (chance(builder, 0.42)) { // a light on a stand, turned to the seams
    const posX = range(builder, -0.4, 0.4) * length, posZ = thickness + 46;
    for (const angle of [0, 2.1, 4.2]) builder.beam('metalDark', posX, 26, posZ, posX + Math.cos(angle) * 9, 0, posZ + Math.sin(angle) * 9, 1);
    builder.box('hazard', posX, 26, posZ, 9, 5, 3);
    builder.lamp(posX, 29, posZ - 2.4, 3.4, { color: swatch.sand958, intensity: 1.3, distance: 1.1 });
    builder.coneTo(posX, 29, posZ - 3, posX, 8, thickness, 24);
  }
  if (chance(builder, 0.25)) for (let index = 0; index < 3; index++) builder.box(
    'metal', range(builder, -0.3, 0.3) * length, index * 2, thickness + 22, 26, 2, 14,
    { ry: range(builder, -0.5, 0.5), tint: pick(builder, PLATE), cast: index === 2 }
  ); // what was left over
}

/** Nothing but plate, two layers of it. */
function plateRun(builder: Builder, length: number, height: number) {
  plates(builder, -length, length, height * 0.98, -2);
  for (let posX = -length + 14; posX < length; posX += range(builder, 30, 46)) plates(builder, posX, Math.min(length, posX + range(builder, 14, 24)), height * range(builder, 0.5, 0.8), 1.6);
  for (const posY of [0.34, 0.74]) builder.box('metal', 0, height * posY, 3.4, length * 2, 4.5, 3.4, { tint: swatch.umber499 });
}

/** The road's gate: two sheets as high as the wall, welded shut tonight, girders across, sandbags at the foot. */
function plantgate(builder: Builder, length: number, thickness: number, height: number) {
  for (const side of SIDES) {
    builder.box('corrugated', side * length * 0.49, 0, 0, length * 0.96, height + 6, 4, { tint: swatch.flame527 });
    builder.box('hazard', side * length * 0.49, height * 0.5, 2.6, length * 0.9, 5, 0.8, { cast: false });
    builder.box('metalDark', side * length, -4, 0, 9, height + 18, 14);
    builder.lamp(side * length, height + 16, 6, 3.2, { color: swatch.amber904, intensity: 1 });
    builder.beam('metal', side * length * 0.9, 2, thickness, -side * length * 0.1, height, thickness, 5, { tint: swatch.umber499 });
  }
  seam(builder, 0, 0, 2.4, height + 4);
  for (const posY of [0.25, 0.8]) builder.box('metal', 0, height * posY, thickness - 3, length * 2, 6, 5, { tint: swatch.umber499 });
  for (let posX = -length + 8; posX < length; posX += 13) builder.box('sandbag', posX, 0, thickness + 8, 13.5, 7, 12, { ry: range(builder, -0.1, 0.1) });
}

/** The inner line as it is meant to be: ribbed plate in a frame, primed, all of one height. */
function inner(builder: Builder, length: number, thickness: number, height: number) {
  builder.box('metal', 0, -3, -2, length * 2, height + 3, 3, { tint: swatch.brick582 });
  for (let posX = -length + 7; posX < length; posX += 14) builder.box('metal', posX, 0, 1.2, 2.4, height - 2, 4, { tint: swatch.brick541 });
  for (const posY of [0, height * 0.5, height - 3]) builder.box('metal', 0, posY, 1, length * 2, 3, 5, { tint: swatch.brick516 });
  builder.box('hazard', 0, height, -1, length * 2, 2, 5, { cast: false });
  for (const side of SIDES) {
    builder.box('metalDark', side * (length - 1), -4, 0, 5, height + 8, 9);
    builder.beam('metalDark', side * (length - 8), height * 0.82, 3, side * (length - 8), 0, thickness + 20, 3);
    builder.box('concreteDark', side * (length - 8), 0, thickness + 20, 9, 4, 9);
  }
}

/** Earth pushed up and beaten flat, planks to hold its back. */
function bank(builder: Builder, length: number, halfDepth: number, height: number) {
  for (let index = 0; index < 4; index++) builder.add(
    'soil', pick(builder, builder.rocks), (index - 1.5) * length * 0.55, height * 0.32, range(builder, -4, 4),
    length * 1.05, height * range(builder, 1.3, 1.6), halfDepth * 2.1,
    { ry: range(builder, 0, 6), tint: pick(builder, [swatch.umber730, swatch.umber652, swatch.sand767]) }
  );
  for (let posX = -length + 5; posX < length; posX += 10) builder.box(
    'plank', posX, -2, halfDepth * 0.86, 10.4, height * range(builder, 0.5, 0.66), 2,
    { rx: -0.14, tint: pick(builder, [swatch.white, swatch.sand840]) }
  );
  for (const along of [-0.6, 0.1, 0.7]) builder.beam('timber', along * length, 0, halfDepth * 1.15, along * length, height * 0.7, halfDepth * 0.8, 3);
}

/** The carrier of a mobile crane, on its outriggers; its boom belongs to the site (worksite.ts). */
function rigcrane(builder: Builder, length: number, thickness: number) {
  builder.box('metalDark', 0, 6, 0, length * 1.96, 5, thickness * 1.5);
  builder.box('paint', -length * 0.1, 11, 0, length * 1.5, 6, thickness * 1.7, { tint: swatch.amber752 });
  builder.box('paint', length * 0.8, 7, 0, length * 0.36, 17, thickness * 1.7, { tint: swatch.amber752 });
  builder.box('glass', length * 0.86, 15, 0, length * 0.26, 6, thickness * 1.74, { cast: false });
  builder.box('paint', -length * 0.3, 17, 0, length * 0.8, 13, thickness * 1.2, { tint: swatch.amber711 });
  builder.box('metalDark', -length * 0.78, 17, 0, length * 0.26, 12, thickness * 1.5);
  builder.box('hazard', -length * 0.78, 12, 0, length * 0.3, 3, thickness * 1.76, { cast: false });
  for (const posX of [-0.7, -0.35, 0.3, 0.68]) for (const side of SIDES) builder.add('rubber', builder.U.cyl, posX * length, 6, side * thickness * 0.8, 12, 5, 12, { rx: HALF_PI });
  for (const posX of [-0.95, 0.42]) for (const side of SIDES) {
    builder.beam('paint', posX * length, 9, 0, posX * length, 9, side * thickness * 2, 3.4, { tint: swatch.amber752 });
    builder.beam('metalLight', posX * length, 9, side * thickness * 2, posX * length, 1, side * thickness * 2, 2.4);
    builder.box('metalDark', posX * length, 0, side * thickness * 2, 8, 1.6, 8);
  }
  for (const side of SIDES) builder.lamp(length + 0.5, 10, side * thickness * 0.6, 2, { color: swatch.sand960, intensity: 0.5, light: side > 0 });
  builder.halo(-length * 0.3, 33, 0, 16, swatch.orange785, 0.8);
}

/** By the style of the wall: fn(b, half length, half thickness, height). */
export const WORKS_WALL = { plant, plantgate, inner, bank, rigcrane, solid() {} };

/** What is left of a piece: its plates bent down over what it was made of. */
export function plantRubble(builder: Builder, halfWidth: number) {
  for (let posX = -halfWidth; posX < halfWidth; posX += range(builder, 12, 20)) {
    const width = range(builder, 18, 34);
    builder.box(
      chance(builder, 0.3) ? 'corrugated' : 'metal', posX, range(builder, 0, 5), range(builder, -10, 14), width,
      2, range(builder, 14, 26),
      { rx: range(builder, -0.5, 0.5), rz: range(builder, -0.4, 0.4), ry: range(builder, -0.8, 0.8), tint: pick(builder, PLATE) }
    );
    if (chance(builder, 0.4)) builder.beam('rust', posX, 0, range(builder, -8, 8), posX + range(builder, -14, 14), range(builder, 8, 24), range(builder, -6, 16), 3);
  }
  builder.add('metal', builder.U.cyl, range(builder, -0.4, 0.4) * halfWidth, 6, 6, 20, halfWidth * 0.7, 20, { rz: HALF_PI, ry: range(builder, -0.4, 0.4), tint: pick(builder, SHELL) });
  builder.add('charred', builder.U.cyl, 0, 0.2, 0, halfWidth * 2, 0.6, 46, { cast: false });
}

/** The generator set: a steam turbine in its three casings and the generator on one shaft, on a block of concrete, pipes as thick as a man bending into it, lit from its own rails. */
export function generatorSet(builder: Builder, radius: number) {
  const length = radius * 0.94, green = swatch.jade665, halfDepth = radius * 0.44;
  builder.box('concrete', 0, -6, 0, length * 2.1, 18, halfDepth * 2.5, { tint: swatch.stone770 });
  for (const side of SIDES) builder.box('hazard', 0, 11.5, side * halfDepth * 1.26, length * 2.1, 1.4, 2, { cast: false });
  let posX = -length;
  for (const [len, depth] of [[0.3, 0.74], [0.4, 0.98], [0.46, 1.24], [0.16, 0.5], [0.62, 0.9]]) {
    const width = len * length, dia = depth * halfDepth * 1.24, gen = len === 0.62;
    builder.add(gen ? 'paint' : 'metal', builder.U.cyl, posX + width / 2, 14 + dia * 0.42, 0, dia, width - 2, dia, { rz: HALF_PI, tint: gen ? swatch.mist746 : green });
    if (len > 0.2) {
      builder.box('metal', posX + width / 2, 12, 0, width - 4, dia * 0.44, dia + 5, { tint: gen ? swatch.mist662 : swatch.jade584 });
      for (const along of [0.1, 0.5, 0.9]) builder.add('metalDark', builder.U.cyl, posX + width * along, 14 + dia * 0.42, 0, dia + 2.6, 2.4, dia + 2.6, { rz: HALF_PI, cast: false });
    }
    posX += width;
  }
  for (const [along, posZ] of [[-0.78, 1], [-0.42, -1], [-0.1, 1]]) { // the steam
    builder.add('metal', builder.U.cyl8, along * length, 46, 0, 9, 34, 9, { tint: swatch.stone802 });
    builder.beam('metal', along * length, 60, 0, along * length, 60, posZ * halfDepth * 1.7, 9, { geo: builder.U.cyl8, tint: swatch.stone802 });
    builder.beam('metal', along * length, 60, posZ * halfDepth * 1.7, along * length, 0, posZ * halfDepth * 1.7, 9, { geo: builder.U.cyl8, tint: swatch.stone802 });
    builder.add('metal', builder.U.torus, along * length, 50, 0, 18, 18, 6, { rx: HALF_PI, tint: swatch.flame539 });
  }
  for (const side of SIDES) {
    builder.lamp(side * length, 60, halfDepth * 1.3, 4, { color: swatch.sand925, intensity: 1.3, distance: 1.4 });
    builder.beam('metalDark', side * length, 0, halfDepth * 1.3, side * length, 60, halfDepth * 1.3, 2.2);
    builder.box('allyGlow', length * 0.62, 24, side * halfDepth * 0.62, length * 0.4, 2.5, 1, { cast: false });
  }
  builder.height = 74;
}

/** The transformers that carry the power out: three tanks in a row, radiators, bushings as high as a house, bus bars across. */
export function transformers(builder: Builder, radius: number) {
  builder.box('concrete', 0, -6, 0, radius * 1.9, 12, radius * 1.5, { tint: swatch.stone746 });
  for (const posZ of [-0.5, 0, 0.5]) {
    const width = radius * 0.94, depth = radius * 0.36, height = radius * 0.62;
    builder.sub(0, 6, posZ * radius, 0, () => {
      builder.box('metal', 0, 0, 0, width, height, depth, { tint: swatch.steel651 });
      for (let index = 0; index < 7; index++) for (const side of SIDES) builder.box(
        'metal', side * (width / 2 + 5), 3, -depth * 0.42 + (index * depth * 0.84) / 6, 9, height * 0.8, 1.6,
        { tint: swatch.steel583, cast: index % 3 === 0 }
      );
      builder.add('metal', builder.U.cyl8, -width * 0.1, height + 9, depth * 0.2, 11, width * 0.7, 11, { rz: HALF_PI, tint: swatch.steel703 });
      for (const posX of [-0.32, 0, 0.32]) {
        for (let index = 0; index < 4; index++) builder.cyl('ceramic', posX * width, height + index * 7, -depth * 0.18, 5 - index * 0.7, 5, { tint: swatch.brick557 });
        builder.cyl('metalLight', posX * width, height + 28, -depth * 0.18, 1.6, 9);
      }
      builder.box('allyGlow', width * 0.5 + 0.8, height * 0.5, 0, 1, 5, 5, { cast: false });
    });
  }
  for (const posX of [-0.32, 0, 0.32]) builder.beam('steel', posX * radius * 0.94, 6 + radius * 0.62 + 37, -radius * 0.7, posX * radius * 0.94, 6 + radius * 0.62 + 37, radius * 0.6, 2.2);
  builder.spark(0, radius * 0.62 + 44, -radius * 0.06);
  for (const side of SIDES) {
    builder.beam('metalDark', radius * 0.88, 0, side * radius * 0.7, radius * 0.88, 58, side * radius * 0.7, 2.4);
    builder.lamp(radius * 0.88, 58, side * radius * 0.7, 4, { color: swatch.slate937, intensity: 1.3, distance: 1.4 });
  }
  builder.height = 76;
}

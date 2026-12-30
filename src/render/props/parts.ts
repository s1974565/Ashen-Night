import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
// Shared modelling parts used by the kind modules: wall faces, windows, doors, roofs, lattices, roof clutter.
// All take the builder `b` in its current local frame (origin on the ground, +X = front).
import { lerp } from '../../core/math.ts';
import { ashOnFlat, ashOnSlope } from './drifts.ts';

interface PaneOptions {
  surf?: string; paneTint?: number; glow?: number; frame?: string; frameTint?: number; lintel?: string;
  shutters?: string; shutterTint?: number; box?: boolean; spacing?: number; w?: number; h?: number;
  sill?: number; y0?: number; only?: number[]; door?: boolean; doorGap?: number;
}

export const HALF_PI = Math.PI / 2;

/** The four walls of a W x D (half sizes) footprint: [centre x, centre z, half length, yaw for a +Z-facing plane, normal x, normal z]. */
export function walls(halfWidth: number, halfDepth: number) {
  return [[halfWidth, 0, halfDepth, HALF_PI, 1, 0], [-halfWidth, 0, halfDepth, -HALF_PI, -1, 0], [0, halfDepth, halfWidth, 0, 0, 1], [0, -halfDepth, halfWidth, Math.PI, 0, -1]];
}

/** Pick from a list with the builder's deterministic random. */
export const pick = <T>(builder: Builder, list: readonly T[]) => list[Math.floor(builder.rand() * list.length) % list.length];
export const range = (builder: Builder, minimum: number, maximum: number) => minimum + (maximum - minimum) * builder.rand();
export const chance = (builder: Builder, probability: number) => builder.rand() < probability;

/** Muted tint for natural stone. */
export function stoneTint(builder: Builder, warm = 0) {
  const brightness = range(builder, 0.78, 1), warmth = warm + range(builder, -0.05, 0.05);
  const ch = (offset: number) => Math.round(Math.max(0, Math.min(1, offset)) * 255);
  return (ch(brightness + warmth) << 16) | (ch(brightness) << 8) | ch(brightness - warmth);
}

/**
 * One window pane (lit-able glass drawn by the shader) with a sill, set into a wall facing (nx, nz) at (x, z).
 * o {shutters: surface name, tint, frame: surface, box: flower box}.
 */
export function pane(builder: Builder, posX: number, posY: number, posZ: number, width: number, height: number, ry: number, nx: number, nz: number, options: PaneOptions = {}) {
  builder.add(
    options.surf ?? 'window', builder.U.plane, posX + nx * 0.6, posY + height / 2, posZ + nz * 0.6, width,
    height, 1, { ry, cast: false, tint: options.paneTint, glow: options.glow }
  );
  const ax = Math.abs(nz), az = Math.abs(nx);
  builder.box(options.frame ?? 'paint', posX + nx * 0.9, posY - 1.4, posZ + nz * 0.9, ax * (width + 2.4) + az * 1.6, 1.4, az * (width + 2.4) + ax * 1.6,
    { tint: options.frameTint ?? swatch.stone865, cast: false });
  if (options.lintel) builder.box(options.lintel, posX + nx * 0.8, posY + height, posZ + nz * 0.8, ax * (width + 4) + az * 1.6, 2.2, az * (width + 4) + ax * 1.6, { cast: false });
  if (options.shutters) {
    for (const side of [-1, 1]) {
      const off = side * (width / 2 + 3);
      builder.box(options.shutters, posX + nx * 0.9 + ax * off, posY - 0.5, posZ + nz * 0.9 + az * off, ax * 5 + az * 0.8, height + 1,
        az * 5 + ax * 0.8, { tint: options.shutterTint, cast: false });
    }
  }
  if (options.box) builder.box('wood', posX + nx * 2.5, posY - 5, posZ + nz * 2.5, ax * width + az * 4, 3.5, az * width + ax * 4, { tint: swatch.umber567, cast: false });
}

/** Rows of panes on every wall of a footprint between floors; skips a door gap on the +X wall when o.door. */
export function paneRows(builder: Builder, halfWidth: number, halfDepth: number, floors: number, floorH: number, options: PaneOptions = {}) {
  const sp = options.spacing ?? 26, width = options.w ?? 11, height = options.h ?? 14, sill = options.sill ?? 9, y0 = options.y0 ?? 0;
  for (const [cx, cz, half, ry, nx, nz] of walls(halfWidth, halfDepth)) {
    if (options.only && !options.only.includes(nx * 2 + nz)) continue;
    const count = Math.max(1, Math.floor((half * 2 - 8) / sp));
    for (let floor = 0; floor < floors; floor++) for (let column = 0; column < count; column++) {
      const progress = ((column + 0.5) / count) * 2 - 1, off = progress * (half - 4) * (count > 1 ? 1 : 0);
      if (options.door && nx > 0 && floor === 0 && Math.abs(off) < (options.doorGap ?? 14)) continue;
      pane(builder, cx + Math.abs(nz) * off, y0 + floor * floorH + sill, cz + Math.abs(nx) * off, width, height, ry, nx, nz, options);
    }
  }
}

/** Door on a wall facing (nx, nz), with a small lamp above. */
export function door(
  builder: Builder, posX: number, posZ: number, ry: number, nx: number, nz: number,
  options: { w?: number; h?: number; y?: number; surf?: string; tint?: number; lamp?: boolean } = {}
) {
  const width = options.w ?? 10, height = options.h ?? 21;
  builder.add(
    options.surf ?? 'plank', builder.U.plane, posX + nx * 0.7, (options.y ?? 0) + height / 2, posZ + nz * 0.7,
    width, height, 1, { ry, tint: options.tint ?? swatch.umber476, cast: false }
  );
  const ax = Math.abs(nz), az = Math.abs(nx);
  builder.box('paint', posX + nx * 1, (options.y ?? 0) + height, posZ + nz * 1, ax * (width + 3) + az * 2, 2, az * (width + 3) + ax * 2, { tint: swatch.stone835, cast: false });
  if (options.lamp !== false) {
    builder.lamp(posX + nx * 3.5 + ax * (width / 2 + 3), (options.y ?? 0) + height + 3, posZ + nz * 3.5 + az * (width / 2 + 3), 2.2, { intensity: 0.55, distance: 0.6, haloScale: 6 });
  }
}

/** Gable roof over W x D from y0 rising `rise`; ridge along X unless alongZ. Overhang pads the eaves. */
export function gableRoof(
  builder: Builder, surf: string, halfWidth: number, halfDepth: number, y0: number, rise: number,
  options: { overhang?: number; alongZ?: boolean; hip?: boolean; tint?: number; fascia?: boolean; fasciaTint?: number } = {}
) {
  const ov = options.overhang ?? 4, along = options.alongZ ? { ry: HALF_PI } : {};
  const sx = (options.alongZ ? halfDepth : halfWidth) * 2 + ov * 2, sz = (options.alongZ ? halfWidth : halfDepth) * 2 + ov * 2;
  builder.add(surf, options.hip ? builder.U.hip : builder.U.gable, 0, y0 + rise / 2, 0, sx, rise, sz, { tint: options.tint, ...along });
  if (!options.hip) {
    const slopes = () => { for (const side of [-1, 1]) ashOnSlope(builder, sx, [y0 + rise, 0], [y0, (side * sz) / 2]); };
    if (options.alongZ) builder.sub(0, 0, 0, HALF_PI, slopes);
    else slopes();
  }
  // fascia boards under the eaves
  if (options.fascia !== false) {
    const fw = (options.alongZ ? halfWidth : halfDepth) + ov, fl = (options.alongZ ? halfDepth : halfWidth) + ov;
    for (const side of [-1, 1]) {
      if (options.alongZ) builder.box('paint', side * fw, y0 - 1.5, 0, 1.5, 2.5, fl * 2, { tint: options.fasciaTint ?? swatch.stone859, cast: false });
      else builder.box('paint', 0, y0 - 1.5, side * fw, fl * 2, 2.5, 1.5, { tint: options.fasciaTint ?? swatch.stone859, cast: false });
    }
  }
}

/** Brick chimney stack with a cap, standing on the roof at local (x, z) from y0 to y1. */
export function chimneyStack(builder: Builder, posX: number, posZ: number, y0: number, y1: number, options: { size?: number; surf?: string; tint?: number; pots?: boolean } = {}) {
  const scale = options.size ?? 7;
  builder.box(options.surf ?? 'brick', posX, y0, posZ, scale, y1 - y0, scale, { tint: options.tint });
  builder.box('concreteDark', posX, y1, posZ, scale + 2, 1.6, scale + 2);
  if (options.pots !== false) builder.cyl('rust', posX, y1 + 1.6, posZ, 1.4, 3.5, { tint: swatch.umber568 });
}

/** Flat-roof clutter: parapet, AC units, vents, water tank, antenna. */
export function flatRoof(
  builder: Builder, halfWidth: number, halfDepth: number, posY: number,
  options: { parapet?: number; surf?: string; tint?: number; units?: number; tank?: boolean; antenna?: number } = {}
) {
  const probability = options.parapet ?? 4;
  ashOnFlat(builder, halfWidth - 1.5, halfDepth - 1.5, posY);
  if (probability > 0) {
    for (const side of [-1, 1]) {
      builder.box(options.surf ?? 'concreteDark', 0, posY, side * (halfDepth - 1), halfWidth * 2 + 1, probability, 2.5, { tint: options.tint, cast: false });
      builder.box(options.surf ?? 'concreteDark', side * (halfWidth - 1), posY, 0, 2.5, probability, halfDepth * 2 + 1, { tint: options.tint, cast: false });
    }
  }
  const units = options.units ?? Math.min(6, Math.max(1, Math.round((halfWidth * halfDepth) / 1800)));
  for (let index = 0; index < units; index++) {
    const posX = range(builder, -0.65, 0.65) * halfWidth, posZ = range(builder, -0.65, 0.65) * halfDepth;
    if (chance(builder, 0.6)) {
      builder.box('metalLight', posX, posY, posZ, range(builder, 9, 16), range(builder, 5, 8), range(builder, 8, 13), { cast: false });
      builder.cyl('metalDark', posX, posY + 6, posZ, 2.6, 1.2, { cast: false });
    } else builder.cyl('metal', posX, posY, posZ, range(builder, 1.5, 3), range(builder, 5, 10), { cast: false });
  }
  if (options.tank) {
    const posX = -halfWidth * 0.5, posZ = halfDepth * 0.4;
    for (const [lx, lz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) builder.beam('metalDark', posX + lx, posY, posZ + lz, posX + lx * 0.8, posY + 10, posZ + lz * 0.8, 1.2);
    builder.cyl('wood', posX, posY + 10, posZ, 7, 12, { tint: swatch.umber549 });
    builder.add('roofMetal', builder.U.cone6, posX, posY + 24, posZ, 15, 4, 15);
  }
  if (options.antenna) antenna(builder, halfWidth * 0.55, posY, -halfDepth * 0.5, options.antenna);
}

/** Mast with cross bars and a blinking light on top. */
export function antenna(builder: Builder, posX: number, posY: number, posZ: number, height: number) {
  builder.beam('metalDark', posX, posY, posZ, posX, posY + height, posZ, 1.3);
  for (let thickness = 0.3; thickness < 0.95; thickness += 0.22) builder.beam('metalDark', posX - 4, posY + height * thickness, posZ, posX + 4, posY + height * thickness, posZ, 0.7);
  builder.blink(posX, posY + height + 1.5, posZ, 2.2);
}

/** Four-legged tapered lattice from half-width a0 at y0 to a1 at y1. */
export function lattice(
  builder: Builder, surf: string, a0: number, a1: number, y0: number, y1: number, sections: number,
  thickness: number, options: PieceOptions & { single?: boolean } = {}
) {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let side = 0; side < sections; side++) {
    const ya = lerp(y0, y1, side / sections), yb = lerp(y0, y1, (side + 1) / sections);
    const aa = lerp(a0, a1, side / sections), ab = lerp(a0, a1, (side + 1) / sections);
    for (let column = 0; column < 4; column++) {
      const [px, pz] = corners[column], [qx, qz] = corners[(column + 1) % 4];
      builder.beam(surf, px * aa, ya, pz * aa, px * ab, yb, pz * ab, thickness * 1.6, options);
      builder.beam(surf, px * aa, ya, pz * aa, qx * ab, yb, qz * ab, thickness, options);
      if (!options.single) builder.beam(surf, qx * aa, ya, qz * aa, px * ab, yb, pz * ab, thickness, options);
      builder.beam(surf, px * ab, yb, pz * ab, qx * ab, yb, qz * ab, thickness, options);
    }
  }
}

/** Flat lattice girder between two points (top and bottom chords with diagonals), depth `h` downward. */
export function truss(builder: Builder, surf: string, ax: number, ay: number, az: number, bx: number, by: number, bz: number, height: number, count: number, thickness: number) {
  builder.beam(surf, ax, ay, az, bx, by, bz, thickness * 1.5);
  builder.beam(surf, ax, ay - height, az, bx, by - height, bz, thickness * 1.5);
  for (let index = 0; index < count; index++) {
    const t0 = index / count, t1 = (index + 1) / count;
    const x0 = lerp(ax, bx, t0), y0 = lerp(ay, by, t0), z0 = lerp(az, bz, t0), x1 = lerp(ax, bx, t1), y1 = lerp(ay, by, t1), z1 = lerp(az, bz, t1);
    builder.beam(surf, x0, y0, z0, x1, y1 - height, z1, thickness);
    builder.beam(surf, x1, y1, z1, x1, y1 - height, z1, thickness);
  }
}

/** Ladder of two rails and rungs between local heights, against a wall (along X at offset z). */
export function ladder(builder: Builder, posX: number, posZ: number, y0: number, y1: number, options: { w?: number } = {}) {
  const width = options.w ?? 5;
  for (const side of [-1, 1]) builder.beam('metalDark', posX, y0, posZ + side * width / 2, posX, y1, posZ + side * width / 2, 0.8);
  for (let posY = y0 + 4; posY < y1; posY += 5) builder.beam('metalDark', posX, posY, posZ - width / 2, posX, posY, posZ + width / 2, 0.6);
}

/** Striped canvas awning over a wall facing (nx, nz): wedge sloping down and out. */
export function awning(builder: Builder, posX: number, posY: number, posZ: number, len: number, depth: number, nx: number, nz: number, tint: number) {
  builder.add('canvas', builder.U.wedge, posX + nx * depth / 2, posY, posZ + nz * depth / 2, len, 6, depth, { ry: Math.atan2(nx, nz), tint, cast: false });
}

/** Neon glyph board: dark backing, glowing strokes, halo and light. Board faces +X locally at (x, y, z) with width w (along Z). */
export function neonBoard(builder: Builder, posX: number, posY: number, posZ: number, width: number, height: number, color: number, options: { halo?: number; light?: boolean } = {}) {
  builder.box('metalDark', posX, posY, posZ, 2.5, height, width, { cast: false });
  const glyphs = Math.max(2, Math.round(width / (height * 0.8)));
  const cell = width / glyphs;
  for (let geometry = 0; geometry < glyphs; geometry++) {
    const cz = posZ - width / 2 + (geometry + 0.5) * cell;
    const count = 2 + Math.floor(builder.rand() * 3);
    for (let index = 0; index < count; index++) {
      const horiz = builder.rand() < 0.5, off = range(builder, -0.3, 0.3) * height, len = range(builder, 0.35, 0.7) * Math.min(cell, height);
      builder.add('neon', builder.U.box, posX + 1.6, posY + height / 2 + (horiz ? off : 0), cz + (horiz ? 0 : off * 0.6), 0.8, horiz ? 1.1 : len,
        horiz ? len : 1.1, { tint: color, cast: false });
    }
  }
  builder.box('neon', posX + 1.4, posY + 0.6, posZ, 0.6, 0.9, width - 2, { tint: color, cast: false });
  builder.halo(posX + 5, posY + height / 2, posZ, Math.max(width, height) * (options.halo ?? 1), color, 0.32);
  if (options.light !== false) builder.light(posX + 8, posY + height / 2, posZ, color, 0.55, 0.8);
}
